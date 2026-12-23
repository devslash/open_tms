import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface DeleteOilChangePayload {
  id: string;
}

export const DELETE_OIL_CHANGE = 'oil_change.delete';

export class DeleteOilChangeCommandHandler extends BaseCommandHandler<DeleteOilChangePayload, { id: string }> {
  readonly commandType = DELETE_OIL_CHANGE;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<DeleteOilChangePayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const existing = await tx.oilChange.findFirst({ where: { id: command.payload.id, orgId: command.orgId } });
    if (!existing) throw new Error('Vidange introuvable');

    await tx.oilChange.delete({ where: { id: existing.id, orgId: command.orgId } });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.OIL_CHANGE_DELETED,
      entityType: 'oil_change',
      entityId: existing.id,
      payload: { vehicleId: existing.vehicleId },
    }));

    return { id: existing.id };
  }
}
