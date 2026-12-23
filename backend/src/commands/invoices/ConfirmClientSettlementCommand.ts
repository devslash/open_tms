import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';
import { computeRas } from '@open-tms/shared';

export interface ConfirmClientSettlementPayload {
  invoiceId: string;
  /** Cash actually received from the client. */
  amountCents: number;
  paymentMethod?: string;
  referenceNumber?: string;
  receivedDate?: string;
  notes?: string;
}

export const CONFIRM_CLIENT_SETTLEMENT = 'invoice.confirm_settlement';

export class ConfirmClientSettlementCommandHandler extends BaseCommandHandler<
  ConfirmClientSettlementPayload,
  { id: string; invoiceStatus: string }
> {
  readonly commandType = CONFIRM_CLIENT_SETTLEMENT;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(command: Command<ConfirmClientSettlementPayload>, tx: TransactionClient, emit: EmitFn) {
    const { payload } = command;

    const invoice = await tx.invoice.findFirst({
      where: { id: payload.invoiceId, orgId: command.orgId },
      include: { customer: true },
    });
    if (!invoice) throw new Error('Invoice not found');
    if (['void', 'paid'].includes(invoice.status)) {
      throw new Error(`Cannot confirm settlement on invoice in status "${invoice.status}"`);
    }
    if (payload.amountCents < 0) throw new Error('Settlement amount cannot be negative');

    const settlementDate = payload.receivedDate ? new Date(payload.receivedDate) : new Date();

    // The withholding rate depends on the certificate being valid on the
    // settlement date, so it is recomputed here rather than trusted from
    // invoice creation.
    const ras = computeRas({
      customerType: invoice.customerType ?? invoice.customer.customerType,
      withholdsVat: invoice.customer.withholdsVat,
      certificateValidUntil: invoice.customer.taxCertificateValidUntil,
      settlementDate,
      subtotalCents: invoice.subtotalCents,
      taxCents: invoice.taxCents,
      serviceNature: invoice.serviceNature,
    });

    const settledCents = payload.amountCents + ras.rasVatCents + ras.rasIsCents;
    if (settledCents > invoice.balanceCents) {
      throw new Error(
        `Settlement (${settledCents}) exceeds invoice balance (${invoice.balanceCents})`,
      );
    }

    const payment = await tx.payment.create({
      data: {
        orgId: command.orgId,
        invoiceId: invoice.id,
        amountCents: payload.amountCents,
        currency: invoice.currency,
        paymentMethod: payload.paymentMethod,
        referenceNumber: payload.referenceNumber,
        receivedDate: settlementDate,
        recordedBy: command.actorId,
        notes: payload.notes,
        rasVatCents: ras.rasVatCents,
        rasIsCents: ras.rasIsCents,
        settlementType: 'withholding',
      },
    });

    const newPaidCents = invoice.paidCents + payload.amountCents;
    const newBalanceCents = Math.max(0, invoice.balanceCents - settledCents);
    const fullySettled = newBalanceCents <= 0;

    await tx.invoice.update({
      where: { id: invoice.id, orgId: command.orgId },
      data: {
        paidCents: newPaidCents,
        balanceCents: newBalanceCents,
        status: fullySettled ? 'paid' : 'partial_paid',
        rasVatRate: ras.rasVatRate,
        rasVatCents: ras.rasVatCents,
        rasIsRate: ras.rasIsRate,
        rasIsCents: ras.rasIsCents,
        withholdingCents: ras.rasVatCents + ras.rasIsCents,
        netToPayCents: ras.netToPayCents,
        vatCapturedCents: invoice.taxCents - ras.rasVatCents,
        vatDeferredCents: 0,
        paymentConfirmedAt: settlementDate,
        paymentConfirmedBy: command.actorId,
        ...(fullySettled && { paidAt: settlementDate }),
      },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.INVOICE_SETTLEMENT_CONFIRMED,
      entityType: 'invoice',
      entityId: invoice.id,
      payload: {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        paymentId: payment.id,
        receivedCents: payload.amountCents,
        rasVatCents: ras.rasVatCents,
        rasIsCents: ras.rasIsCents,
        rasVatRate: ras.rasVatRate,
        currency: invoice.currency,
        newBalanceCents,
      },
    }));

    if (fullySettled) {
      emit(this.createEvent(command, {
        type: EVENT_TYPES.INVOICE_PAID,
        entityType: 'invoice',
        entityId: invoice.id,
        payload: {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          totalCents: invoice.totalCents,
          currency: invoice.currency,
        },
      }));
    }

    return { id: payment.id, invoiceStatus: fullySettled ? 'paid' : 'partial_paid' };
  }
}
