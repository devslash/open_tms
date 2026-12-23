import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface CreateFuelRecordPayload {
  vehicleId: string;
  driverId?: string | null;
  shipmentId?: string | null;
  departureDate: string;
  kmStart: number;
  kmEnd: number;
  dieselLitres: number;
  adBlueLitres?: number;
  notes?: string | null;
}

export const CREATE_FUEL_RECORD = 'fuel_record.create';

export class CreateFuelRecordCommandHandler extends BaseCommandHandler<CreateFuelRecordPayload, { id: string }> {
  readonly commandType = CREATE_FUEL_RECORD;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<CreateFuelRecordPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const p = command.payload;
    if (p.kmEnd <= p.kmStart) throw new Error('Le kilométrage de retour doit dépasser le kilométrage de départ');

    const vehicle = await tx.vehicle.findFirst({ where: { id: p.vehicleId, orgId: command.orgId }, select: { id: true } });
    if (!vehicle) throw new Error('Camion introuvable');

    const created = await tx.fuelRecord.create({
      data: {
        orgId: command.orgId,
        vehicleId: p.vehicleId,
        driverId: p.driverId ?? null,
        shipmentId: p.shipmentId ?? null,
        departureDate: new Date(p.departureDate),
        kmStart: p.kmStart,
        kmEnd: p.kmEnd,
        dieselLitres: p.dieselLitres,
        adBlueLitres: p.adBlueLitres ?? 0,
        notes: p.notes ?? null,
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.FUEL_RECORD_CREATED,
      entityType: 'fuel_record',
      entityId: created.id,
      payload: { vehicleId: created.vehicleId, kmStart: created.kmStart, kmEnd: created.kmEnd },
    }));

    return { id: created.id };
  }
}
