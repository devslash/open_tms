import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface CreateOilChangePayload {
  vehicleId: string;
  date: string;
  kmAtChange: number;
  oilKm?: number | null;
  elements?: Record<string, boolean> | null;
  nextDueKm?: number | null;
  nextDueDate?: string | null;
  note?: string | null;
}

export const CREATE_OIL_CHANGE = 'oil_change.create';

export class CreateOilChangeCommandHandler extends BaseCommandHandler<CreateOilChangePayload, { id: string }> {
  readonly commandType = CREATE_OIL_CHANGE;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<CreateOilChangePayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const p = command.payload;
    const vehicle = await tx.vehicle.findFirst({ where: { id: p.vehicleId, orgId: command.orgId }, select: { id: true } });
    if (!vehicle) throw new Error('Camion introuvable');

    const created = await tx.oilChange.create({
      data: {
        orgId: command.orgId,
        vehicleId: p.vehicleId,
        date: new Date(p.date),
        kmAtChange: p.kmAtChange,
        oilKm: p.oilKm ?? null,
        elements: p.elements ?? undefined,
        nextDueKm: p.nextDueKm ?? null,
        nextDueDate: p.nextDueDate ? new Date(p.nextDueDate) : null,
        note: p.note ?? null,
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.OIL_CHANGE_CREATED,
      entityType: 'oil_change',
      entityId: created.id,
      payload: { vehicleId: created.vehicleId, kmAtChange: created.kmAtChange },
    }));

    return { id: created.id };
  }
}
