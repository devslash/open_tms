import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface ArchiveTrailerPayload {
  id: string;
}

export const ARCHIVE_TRAILER = 'trailer.archive';

export class ArchiveTrailerCommandHandler extends BaseCommandHandler<ArchiveTrailerPayload, { id: string }> {
  readonly commandType = ARCHIVE_TRAILER;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<ArchiveTrailerPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const existing = await tx.trailer.findFirst({ where: { id: command.payload.id, orgId: command.orgId } });
    if (!existing) throw new Error('Trailer not found');

    const updated = await tx.trailer.update({
      where: { id: command.payload.id, orgId: command.orgId },
      data: { archived: true },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.TRAILER_ARCHIVED,
      entityType: 'trailer',
      entityId: updated.id,
      payload: { plate: updated.plate },
    }));

    return { id: updated.id };
  }
}
