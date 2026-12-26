import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';
import { clampPaymentTermsDays } from '../../services/customerPaymentTerms.js';

export const UPDATE_CUSTOMER = 'customer.update';

export interface UpdateCustomerData {
  name?: string;
  referenceCode?: string | null;
  zone?: string | null;
  industry?: string | null;
  contactName?: string | null;
  phone?: string | null;
  defaultMode?: string;
  notes?: string | null;
  contactEmail?: string;
  billingEmail?: string;
  currency?: string;
  paymentTermsDays?: number;
  creditLimitCents?: number | null;
  invoiceConsolidation?: string;
  autoInvoice?: boolean;
  taxId?: string | null;
  customerType?: string;
  withholdsVat?: boolean;
  annualRevenueMad?: number | null;
  taxCertificateValidUntil?: string | null;
}

export interface UpdateCustomerPayload {
  id: string;
  data: UpdateCustomerData;
}

export class UpdateCustomerCommandHandler extends BaseCommandHandler<UpdateCustomerPayload, { id: string }> {
  readonly commandType = UPDATE_CUSTOMER;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<UpdateCustomerPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string }> {
    const { id, data } = command.payload;
    const { taxCertificateValidUntil, paymentTermsDays, contactEmail, billingEmail, ...rest } = data;
    const updated = await tx.customer.update({
      where: { id, orgId: command.orgId },
      data: {
        ...rest,
        ...(contactEmail !== undefined && { contactEmail: contactEmail || null }),
        ...(billingEmail !== undefined && { billingEmail: billingEmail || null }),
        ...(paymentTermsDays !== undefined && {
          paymentTermsDays: clampPaymentTermsDays(paymentTermsDays),
        }),
        ...(taxCertificateValidUntil !== undefined && {
          taxCertificateValidUntil: taxCertificateValidUntil ? new Date(taxCertificateValidUntil) : null,
        }),
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.CUSTOMER_UPDATED,
      entityType: 'customer',
      entityId: id,
      payload: { name: updated.name, changes: Object.keys(data) },
    }));

    return { id };
  }
}
