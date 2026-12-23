import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface DeleteTankMovementPayload {
  id: string;
}

export const DELETE_TANK_MOVEMENT = 'tank_movement.delete';

export class DeleteTankMovementCommandHandler extends BaseCommandHandler<DeleteTankMovementPayload, { id: string }> {
  readonly commandType = DELETE_TANK_MOVEMENT;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<DeleteTankMovementPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const existing = await tx.tankMovement.findFirst({ where: { id: command.payload.id, orgId: command.orgId } });
    if (!existing) throw new Error('Mouvement de cuve introuvable');

    await tx.tankMovement.delete({ where: { id: existing.id, orgId: command.orgId } });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.TANK_MOVEMENT_DELETED,
      entityType: 'tank_movement',
      entityId: existing.id,
      payload: { product: existing.product },
    }));

    return { id: existing.id };
  }
}
