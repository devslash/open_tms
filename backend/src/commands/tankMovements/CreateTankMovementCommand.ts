import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface CreateTankMovementPayload {
  date: string;
  vehicleId?: string | null;
  product: string;
  direction: string;
  litres: number;
  notes?: string | null;
}

export const CREATE_TANK_MOVEMENT = 'tank_movement.create';

export class CreateTankMovementCommandHandler extends BaseCommandHandler<CreateTankMovementPayload, { id: string }> {
  readonly commandType = CREATE_TANK_MOVEMENT;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<CreateTankMovementPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const p = command.payload;
    if (!['diesel', 'adblue'].includes(p.product)) throw new Error('Produit invalide');
    if (!['in', 'out'].includes(p.direction)) throw new Error('Sens invalide (entrée ou sortie)');
    if (p.litres <= 0) throw new Error('Les litres doivent être positifs');

    if (p.vehicleId) {
      const vehicle = await tx.vehicle.findFirst({ where: { id: p.vehicleId, orgId: command.orgId }, select: { id: true } });
      if (!vehicle) throw new Error('Camion introuvable');
    }

    const created = await tx.tankMovement.create({
      data: {
        orgId: command.orgId,
        date: new Date(p.date),
        vehicleId: p.vehicleId ?? null,
        product: p.product,
        direction: p.direction,
        litres: p.litres,
        notes: p.notes ?? null,
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.TANK_MOVEMENT_CREATED,
      entityType: 'tank_movement',
      entityId: created.id,
      payload: { product: created.product, direction: created.direction, litres: created.litres },
    }));

    return { id: created.id };
  }
}
