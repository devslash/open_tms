import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface DeleteFuelRecordPayload {
  id: string;
}

export const DELETE_FUEL_RECORD = 'fuel_record.delete';

export class DeleteFuelRecordCommandHandler extends BaseCommandHandler<DeleteFuelRecordPayload, { id: string }> {
  readonly commandType = DELETE_FUEL_RECORD;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<DeleteFuelRecordPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const existing = await tx.fuelRecord.findFirst({ where: { id: command.payload.id, orgId: command.orgId } });
    if (!existing) throw new Error('Relevé carburant introuvable');

    await tx.fuelRecord.delete({ where: { id: existing.id, orgId: command.orgId } });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.FUEL_RECORD_DELETED,
      entityType: 'fuel_record',
      entityId: existing.id,
      payload: { vehicleId: existing.vehicleId },
    }));

    return { id: existing.id };
  }
}
