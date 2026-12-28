import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';
import { reconcileShipmentDevices } from './reconcileShipmentDevices.js';
import { syncShipmentStops, WaypointInput } from './syncShipmentStops.js';

export interface UpdateShipmentPayload {
  id: string;
  data: {
    reference?: string;
    status?: string;
    pickupDate?: Date | string;
    deliveryDate?: Date | string;
    pickupWindowStart?: Date | string;
    pickupWindowEnd?: Date | string;
    deliveryWindowStart?: Date | string;
    deliveryWindowEnd?: Date | string;
    shipmentTypeId?: string | null;
    serviceLevel?: string | null;
    customerId?: string;
    /** null moves the shipment off its lane onto a custom route. */
    laneId?: string | null;
    carrierId?: string | null;
    proNumber?: string | null;
    cmrNumber?: string | null;
    currency?: string | null;
    travelExpensesCents?: number;
    // Truck, trailer and driver assignment (stored on the shipment's Load).
    vehicleId?: string | null;
    trailerId?: string | null;
    driverId?: string | null;
    originId?: string;
    destinationId?: string;
    items?: Array<{ sku: string; description?: string; quantity: number; weightKg?: number; volumeM3?: number }>;
    devices?: Array<{ name: string; externalId: string }>;
    tempControlled?: boolean;
    tempMinC?: number | null;
    tempMaxC?: number | null;
    humidityControlled?: boolean;
    humidityMinPct?: number | null;
    humidityMaxPct?: number | null;
    hazmat?: boolean;
    unNumber?: string | null;
    hazmatClass?: string | null;
    packingGroup?: string | null;
    properShippingName?: string | null;
    requiredEquipmentType?: string | null;
    waypoints?: WaypointInput[];
    /** Further pickups after the origin, in order (#329). */
    pickupWaypoints?: WaypointInput[];
    /** Actual odometer km for the legs ending at these stops. */
    stopDistances?: Array<{ stopId: string; distanceKmFromPrevious: number | null }>;
  };
}

export const UPDATE_SHIPMENT = 'shipment.update';

export class UpdateShipmentCommandHandler extends BaseCommandHandler<UpdateShipmentPayload, { id: string }> {
  readonly commandType = UPDATE_SHIPMENT;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<UpdateShipmentPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const { id, data } = command.payload;

    const previous = await tx.shipment.findFirstOrThrow({ where: { id, orgId: command.orgId, archived: false } });

    // Resolve lane origin/destination if laneId provided
    const updateData: any = { ...data };
    // `devices` and `waypoints` are not Shipment columns — they are reconciled
    // separately below.
    delete updateData.devices;
    delete updateData.waypoints;
    delete updateData.pickupWaypoints;
    delete updateData.stopDistances;
    // Assignment is stored on Load, not on Shipment.
    const { vehicleId, trailerId, driverId } = data;
    delete updateData.vehicleId;
    delete updateData.trailerId;
    delete updateData.driverId;
    if (data.laneId) {
      const lane = await tx.lane.findFirstOrThrow({ where: { id: data.laneId, orgId: command.orgId, archived: false } });
      updateData.originId = lane.originId;
      updateData.destinationId = lane.destinationId;
    }

    if (data.shipmentTypeId) {
      await tx.shipmentType.findFirstOrThrow({ where: { id: data.shipmentTypeId, orgId: command.orgId }, select: { id: true } });
    }

    const updated = Object.keys(updateData).length > 0
      ? await tx.shipment.update({ where: { id, orgId: command.orgId }, data: updateData })
      : data.stopDistances?.length
        ? await tx.shipment.update({ where: { id, orgId: command.orgId }, data: { updatedAt: new Date() } })
        : previous;

    // One Load per shipment for the truck/trailer/driver assignment: update the
    // existing row instead of creating a duplicate.
    if (vehicleId !== undefined || trailerId !== undefined || driverId !== undefined) {
      const existingLoad = await tx.load.findFirst({
        where: { shipmentId: id, shipment: { orgId: command.orgId } },
        orderBy: { createdAt: 'asc' },
      });
      const assignment = { vehicleId: vehicleId ?? null, trailerId: trailerId ?? null, driverId: driverId ?? null };
      if (existingLoad) {
        await tx.load.updateMany({
          where: { id: existingLoad.id, shipment: { orgId: command.orgId } },
          data: assignment,
        });
      } else if (assignment.vehicleId || assignment.trailerId || assignment.driverId) {
        await tx.load.create({ data: { shipmentId: id, ...assignment, assignedAt: new Date() } });
      }
    }

    // Rebuild the stop list from the route, but ONLY while the shipment is a
    // draft — in-flight shipments carry stop-level progress we must not wipe.
    if ((data.waypoints !== undefined || data.pickupWaypoints !== undefined) && updated.status === 'draft') {
      await syncShipmentStops(tx, {
        orgId: command.orgId,
        shipmentId: id,
        originId: updated.originId,
        pickupWaypoints: data.pickupWaypoints,
      waypoints: data.waypoints,
        destinationId: updated.destinationId,
      });
    }

    if (data.stopDistances?.length) {
      const uniqueStopIds = [...new Set(data.stopDistances.map((entry) => entry.stopId))];
      if (uniqueStopIds.length !== data.stopDistances.length) {
        throw new Error('A route stop may only appear once in the mileage update');
      }

      const stops = await tx.shipmentStop.findMany({
        where: {
          id: { in: uniqueStopIds },
          shipmentId: id,
          shipment: { orgId: command.orgId },
        },
        select: { id: true, sequenceNumber: true },
      });
      if (stops.length !== uniqueStopIds.length) {
        throw new Error('One or more route stops were not found');
      }

      const stopById = new Map(stops.map((stop) => [stop.id, stop]));
      for (const entry of data.stopDistances) {
        const stop = stopById.get(entry.stopId)!;
        if (entry.distanceKmFromPrevious != null) {
          if (!Number.isSafeInteger(entry.distanceKmFromPrevious) || entry.distanceKmFromPrevious < 0) {
            throw new Error('Actual route distance must be a non-negative whole number of kilometres');
          }
          if (stop.sequenceNumber === 1) {
            throw new Error('The first route stop has no previous leg distance');
          }
        }
        await tx.shipmentStop.updateMany({
          where: { id: entry.stopId, shipmentId: id, shipment: { orgId: command.orgId } },
          data: { distanceKmFromPrevious: entry.distanceKmFromPrevious },
        });
      }
    }

    emit(this.createEvent(command, {
      type: EVENT_TYPES.SHIPMENT_UPDATED,
      entityType: 'shipment',
      entityId: id,
      payload: {
        shipmentReference: updated.reference,
        stopDistancesUpdated: data.stopDistances?.length ?? 0,
      },
    }));

    if (data.status && data.status !== previous.status) {
      emit(this.createEvent(command, {
        type: EVENT_TYPES.SHIPMENT_STATUS_CHANGED,
        entityType: 'shipment',
        entityId: id,
        payload: {
          previousStatus: previous.status,
          newStatus: data.status,
          shipmentReference: updated.reference,
        },
      }));
    }

    if (data.carrierId && data.carrierId !== previous.carrierId) {
      emit(this.createEvent(command, {
        type: EVENT_TYPES.SHIPMENT_CARRIER_ASSIGNED,
        entityType: 'shipment',
        entityId: id,
        payload: { carrierId: data.carrierId, shipmentReference: updated.reference },
      }));
    }

    // Reconcile IoT device assignments (no-op when `devices` is omitted).
    await reconcileShipmentDevices(tx, {
      orgId: command.orgId,
      shipmentId: id,
      devices: data.devices,
      emitAssigned: (deviceId, assignmentId) => emit(this.createEvent(command, {
        type: EVENT_TYPES.DEVICE_ASSIGNED,
        entityType: 'device',
        entityId: deviceId,
        payload: { assignmentId, shipmentId: id },
      })),
      emitUnassigned: (deviceId, assignmentId) => emit(this.createEvent(command, {
        type: EVENT_TYPES.DEVICE_UNASSIGNED,
        entityType: 'device',
        entityId: deviceId,
        payload: { assignmentId, shipmentId: id },
      })),
    });

    return { id };
  }
}
