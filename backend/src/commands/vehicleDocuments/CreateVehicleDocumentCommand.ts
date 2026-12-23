import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface CreateVehicleDocumentPayload {
  type: string;
  expiresAt: string;
  vehicleId?: string | null;
  trailerId?: string | null;
  fileUrl?: string | null;
  notes?: string | null;
}

export const CREATE_VEHICLE_DOCUMENT = 'vehicle_document.create';

export class CreateVehicleDocumentCommandHandler extends BaseCommandHandler<CreateVehicleDocumentPayload, { id: string }> {
  readonly commandType = CREATE_VEHICLE_DOCUMENT;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<CreateVehicleDocumentPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const p = command.payload;
    if (!p.vehicleId && !p.trailerId) {
      throw new Error('A vehicle or a trailer is required');
    }

    const created = await tx.vehicleDocument.create({
      data: {
        orgId: command.orgId,
        type: p.type,
        expiresAt: new Date(p.expiresAt),
        vehicleId: p.vehicleId ?? null,
        trailerId: p.trailerId ?? null,
        fileUrl: p.fileUrl ?? null,
        notes: p.notes ?? null,
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.VEHICLE_DOCUMENT_CREATED,
      entityType: 'vehicle_document',
      entityId: created.id,
      payload: { type: created.type, expiresAt: created.expiresAt.toISOString() },
    }));

    return { id: created.id };
  }
}
