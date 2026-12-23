import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface DeleteVehicleDocumentPayload {
  id: string;
}

export const DELETE_VEHICLE_DOCUMENT = 'vehicle_document.delete';

export class DeleteVehicleDocumentCommandHandler extends BaseCommandHandler<DeleteVehicleDocumentPayload, { id: string }> {
  readonly commandType = DELETE_VEHICLE_DOCUMENT;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<DeleteVehicleDocumentPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const existing = await tx.vehicleDocument.findFirst({ where: { id: command.payload.id, orgId: command.orgId } });
    if (!existing) throw new Error('Vehicle document not found');

    await tx.vehicleDocument.delete({ where: { id: command.payload.id, orgId: command.orgId } });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.VEHICLE_DOCUMENT_DELETED,
      entityType: 'vehicle_document',
      entityId: existing.id,
      payload: { type: existing.type },
    }));

    return { id: existing.id };
  }
}
