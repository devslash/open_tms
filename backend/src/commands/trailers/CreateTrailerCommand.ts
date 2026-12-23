import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface CreateTrailerPayload {
  plate: string;
  type?: string;
  carrierId?: string | null;
  capacityKg?: number | null;
}

export const CREATE_TRAILER = 'trailer.create';

export class CreateTrailerCommandHandler extends BaseCommandHandler<CreateTrailerPayload, { id: string; plate: string }> {
  readonly commandType = CREATE_TRAILER;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<CreateTrailerPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string; plate: string }> {
    const p = command.payload;
    const created = await tx.trailer.create({
      data: {
        orgId: command.orgId,
        plate: p.plate,
        type: p.type ?? 'semi',
        carrierId: p.carrierId ?? null,
        capacityKg: p.capacityKg ?? null,
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.TRAILER_CREATED,
      entityType: 'trailer',
      entityId: created.id,
      payload: { plate: created.plate, type: created.type },
    }));

    return { id: created.id, plate: created.plate };
  }
}
