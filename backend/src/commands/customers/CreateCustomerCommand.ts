import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';
import { clampPaymentTermsDays } from '../../services/customerPaymentTerms.js';

export const CREATE_CUSTOMER = 'customer.create';

export interface CreateCustomerPayload {
  name: string;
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
  // Multi-tenancy: route handlers thread req.user.organizationId in here so
  // the row lands scoped on first write. Optional in the type for parity
  // with legacy callers (seed scripts, tests) that don't have a JWT.
  orgId?: string | null;
}

export class CreateCustomerCommandHandler extends BaseCommandHandler<CreateCustomerPayload, { id: string; name: string }> {
  readonly commandType = CREATE_CUSTOMER;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<CreateCustomerPayload>,
    tx: TransactionClient,
    emit: EmitFn
  ): Promise<{ id: string; name: string }> {
    const { name, contactEmail, orgId, ...extra } = command.payload;
    const normalizedEmail = contactEmail || undefined;
    // Prefer the explicit payload value over command.orgId so callers can
    // override (e.g. system actor creating on behalf of a tenant); fall
    // through to command.orgId for the standard JWT path. Customer.orgId
    // is NOT NULL post phase-2 tightening, so we throw rather than write
    // a half-built row when neither source supplies one.
    const resolvedOrgId = orgId || command.orgId;
    if (!resolvedOrgId) {
      throw new Error('orgId is required to create a Customer (multi-tenancy)');
    }
    const customer = await tx.customer.create({
      data: {
        name,
        referenceCode: extra.referenceCode ?? null,
        zone: extra.zone ?? null,
        industry: extra.industry ?? null,
        contactName: extra.contactName ?? null,
        phone: extra.phone ?? null,
        defaultMode: extra.defaultMode ?? 'FTL',
        notes: extra.notes ?? null,
        contactEmail: normalizedEmail,
        orgId: resolvedOrgId,
        billingEmail: extra.billingEmail || undefined,
        currency: extra.currency,
        paymentTermsDays: extra.paymentTermsDays !== undefined
          ? clampPaymentTermsDays(extra.paymentTermsDays)
          : undefined,
        creditLimitCents: extra.creditLimitCents ?? undefined,
        invoiceConsolidation: extra.invoiceConsolidation,
        autoInvoice: extra.autoInvoice,
        taxId: extra.taxId ?? undefined,
        customerType: extra.customerType ?? 'company',
        withholdsVat: extra.withholdsVat ?? false,
        annualRevenueMad: extra.annualRevenueMad ?? undefined,
        taxCertificateValidUntil: extra.taxCertificateValidUntil
          ? new Date(extra.taxCertificateValidUntil)
          : undefined,
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.CUSTOMER_CREATED,
      entityType: 'customer',
      entityId: customer.id,
      payload: { name: customer.name, contactEmail: customer.contactEmail },
    }));

    return { id: customer.id, name: customer.name };
  }
}
