import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface UpdateTrailerPayload {
  id: string;
  plate?: string;
  type?: string;
  carrierId?: string | null;
  capacityKg?: number | null;
}

export const UPDATE_TRAILER = 'trailer.update';

export class UpdateTrailerCommandHandler extends BaseCommandHandler<UpdateTrailerPayload, { id: string }> {
  readonly commandType = UPDATE_TRAILER;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<UpdateTrailerPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const p = command.payload;
    const existing = await tx.trailer.findFirst({ where: { id: p.id, orgId: command.orgId } });
    if (!existing) throw new Error('Trailer not found');

    const updated = await tx.trailer.update({
      where: { id: p.id, orgId: command.orgId },
      data: {
        plate: p.plate,
        type: p.type,
        carrierId: p.carrierId,
        capacityKg: p.capacityKg,
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.TRAILER_UPDATED,
      entityType: 'trailer',
      entityId: updated.id,
      payload: { plate: updated.plate },
    }));

    return { id: updated.id };
  }
}
