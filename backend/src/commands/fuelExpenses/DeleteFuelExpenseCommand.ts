import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';

export interface DeleteFuelExpensePayload {
  id: string;
}

export const DELETE_FUEL_EXPENSE = 'fuel_expense.delete';

export class DeleteFuelExpenseCommandHandler extends BaseCommandHandler<DeleteFuelExpensePayload, { id: string }> {
  readonly commandType = DELETE_FUEL_EXPENSE;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<DeleteFuelExpensePayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const existing = await tx.fuelExpense.findFirst({ where: { id: command.payload.id, orgId: command.orgId } });
    if (!existing) throw new Error('Dépense carburant introuvable');

    await tx.fuelExpense.delete({ where: { id: existing.id, orgId: command.orgId } });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.FUEL_EXPENSE_DELETED,
      entityType: 'fuel_expense',
      entityId: existing.id,
      payload: { vehicleId: existing.vehicleId },
    }));

    return { id: existing.id };
  }
}
