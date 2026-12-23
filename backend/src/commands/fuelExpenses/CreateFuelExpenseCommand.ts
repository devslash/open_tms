import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface CreateFuelExpensePayload {
  vehicleId: string;
  date: string;
  amountCents: number;
  currency?: string;
  notes?: string | null;
}

export const CREATE_FUEL_EXPENSE = 'fuel_expense.create';

export class CreateFuelExpenseCommandHandler extends BaseCommandHandler<CreateFuelExpensePayload, { id: string }> {
  readonly commandType = CREATE_FUEL_EXPENSE;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<CreateFuelExpensePayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const p = command.payload;
    if (p.amountCents <= 0) throw new Error('Le montant doit être positif');

    const vehicle = await tx.vehicle.findFirst({ where: { id: p.vehicleId, orgId: command.orgId }, select: { id: true } });
    if (!vehicle) throw new Error('Camion introuvable');

    const created = await tx.fuelExpense.create({
      data: {
        orgId: command.orgId,
        vehicleId: p.vehicleId,
        date: new Date(p.date),
        amountCents: p.amountCents,
        currency: p.currency ?? 'MAD',
        notes: p.notes ?? null,
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.FUEL_EXPENSE_CREATED,
      entityType: 'fuel_expense',
      entityId: created.id,
      payload: { vehicleId: created.vehicleId, amountCents: created.amountCents },
    }));

    return { id: created.id };
  }
}
