import { Prisma, PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { EVENT_TYPES } from '../../events/eventTypes.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';
import { computeRas } from '@open-tms/shared';
import { clampPaymentTermsDays, computeInvoiceDueDate } from '../../services/customerPaymentTerms.js';
import {
  calculatePercentCents,
  convertAmountCents,
  normalizeCurrencyCode,
} from '../../core/moneyConversion.js';

export interface CreateInvoicePayload {
  customerId: string;
  shipmentIds: string[];
  notes?: string;
  internalNotes?: string;
  /** VAT rate in percent, e.g. 20. Configurable per invoice. */
  taxRate?: number;
  /** Currency the invoice is issued in. Defaults to the charges' currency. */
  currency?: string;
  /** Exchange rate from the charges' currency to the invoice currency. */
  exchangeRate?: number;
  /** Withholding rate in percent, applied to the VAT amount (legacy, unused). */
  withholdingRate?: number;
  /** transport | honoraires | commission | intellectuel | technique | autre. */
  serviceNature?: string;
}

export const CREATE_INVOICE = 'invoice.create';

export class CreateInvoiceCommandHandler extends BaseCommandHandler<CreateInvoicePayload, { id: string; invoiceNumber: string }> {
  readonly commandType = CREATE_INVOICE;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(command: Command<CreateInvoicePayload>, tx: TransactionClient, emit: EmitFn) {
    const { payload } = command;

    if (payload.shipmentIds.length === 0) {
      throw new Error('At least one shipment is required');
    }

    // Get customer
    const customer = await tx.customer.findFirst({
      where: { id: payload.customerId, orgId: command.orgId },
      select: {
        id: true, name: true, paymentTermsDays: true, currency: true,
        customerType: true, withholdsVat: true, taxCertificateValidUntil: true,
      },
    });
    if (!customer) throw new Error('Customer not found');

    // Collect approved revenue charges
    const charges = await tx.charge.findMany({
      where: {
        orgId: command.orgId,
        shipmentId: { in: payload.shipmentIds },
        chargeCategory: 'revenue',
        status: 'approved',
      },
    });

    if (charges.length === 0) {
      throw new Error('No approved revenue charges found for the selected shipments');
    }

    const shipmentIds = [...new Set(payload.shipmentIds)];
    const chargedShipmentIds = new Set(charges.map((charge: any) => charge.shipmentId).filter(Boolean));
    const shipmentsWithoutCharges = shipmentIds.filter((shipmentId) => !chargedShipmentIds.has(shipmentId));
    if (shipmentsWithoutCharges.length > 0) {
      throw new Error('Every selected shipment must have at least one approved revenue charge');
    }

    // One invoice has one source currency and one target currency. Never add EUR and
    // MAD amounts together just because they belong to the same customer.
    const sourceCurrencies = [...new Set(charges.map(charge => normalizeCurrencyCode(charge.currency)))];
    if (sourceCurrencies.length !== 1) {
      throw new Error(
        `Les frais sélectionnés utilisent plusieurs devises (${sourceCurrencies.join(', ')}). ` +
        'Créez une facture distincte par devise source.',
      );
    }

    // The trip is priced in its own currency (EUR from Europe, MAD from Morocco);
    // the invoice may be issued in another currency at the rate supplied by the user.
    const sourceCurrency = sourceCurrencies[0];
    const currency = normalizeCurrencyCode(payload.currency ?? sourceCurrency);
    const exchangeRate = currency === sourceCurrency ? null : payload.exchangeRate ?? null;
    if (currency !== sourceCurrency && !exchangeRate) {
      throw new Error(`Exchange rate is required to invoice ${sourceCurrency} in ${currency}`);
    }
    if (exchangeRate != null && (!Number.isFinite(exchangeRate) || exchangeRate <= 0)) {
      throw new Error('Exchange rate must be a positive finite number');
    }
    const taxRate = payload.taxRate ?? 0;
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      throw new Error('Tax rate must be between 0 and 100');
    }
    const convert = (cents: number) => (
      exchangeRate == null ? cents : convertAmountCents(cents, exchangeRate)
    );

    const sourceSubtotalCents = charges.reduce((sum: number, charge: any) => sum + charge.amountCents, 0);
    const subtotalCents = convert(sourceSubtotalCents);
    const taxCents = calculatePercentCents(subtotalCents, taxRate);
    const totalCents = subtotalCents + taxCents;
    if (subtotalCents <= 0 || totalCents <= 0) {
      throw new Error('Une facture doit comporter un montant HT et un total TTC positifs');
    }
    // RAS TVA / RAS IS: computed from the client's profile and the invoice
    // date. Provisional here (issue date); recomputed at settlement.
    const ras = computeRas({
      customerType: customer.customerType,
      withholdsVat: customer.withholdsVat,
      certificateValidUntil: customer.taxCertificateValidUntil,
      subtotalCents,
      taxCents,
      serviceNature: payload.serviceNature,
    });
    const withholdingCents = ras.rasVatCents + ras.rasIsCents;

    // Invoice number: YYYY + 4-digit sequence (e.g. 20260001).
    const today = new Date();
    const prefix = `${today.getFullYear()}`;
    const latest = await tx.invoice.findFirst({
      where: { orgId: command.orgId, invoiceNumber: { startsWith: prefix } },
      orderBy: { invoiceNumber: 'desc' },
      select: { invoiceNumber: true },
    });
    const seq = latest && latest.invoiceNumber.length === prefix.length + 4
      ? parseInt(latest.invoiceNumber.slice(prefix.length), 10) + 1
      : 1;
    const invoiceNumber = `${prefix}${String(seq).padStart(4, '0')}`;

    const issueDate = new Date();
    const paymentTermsDays = clampPaymentTermsDays(customer.paymentTermsDays);
    const dueDate = computeInvoiceDueDate(issueDate, paymentTermsDays);

    const shipmentRows = await tx.shipment.findMany({
      where: { id: { in: shipmentIds }, orgId: command.orgId, customerId: payload.customerId },
      include: {
        origin: true,
        destination: true,
        stops: { include: { location: true }, orderBy: { sequenceNumber: 'asc' } },
        loads: { include: { vehicle: true, trailer: true } },
      },
    });
    if (shipmentRows.length !== shipmentIds.length) {
      throw new Error('One or more selected shipments do not belong to this customer and organization');
    }

    const placeLabel = (place: any) =>
      place ? [place.name, place.city, place.state, place.country].filter(Boolean).join(', ') : '';
    const transportSnapshot = shipmentRows.map((shipment: any) => {
      let stops = [...shipment.stops].sort((a: any, b: any) => a.sequenceNumber - b.sequenceNumber);
      if (stops.length === 0) {
        stops = [
          ...(shipment.origin ? [{ locationId: shipment.originId, location: shipment.origin }] : []),
          ...(shipment.destination ? [{ locationId: shipment.destinationId, location: shipment.destination }] : []),
        ];
      } else {
        if (shipment.origin && stops[0]?.locationId !== shipment.originId) {
          stops.unshift({ locationId: shipment.originId, location: shipment.origin });
        }
        if (shipment.destination && stops[stops.length - 1]?.locationId !== shipment.destinationId) {
          stops.push({ locationId: shipment.destinationId, location: shipment.destination });
        }
      }

      const segments = stops.slice(1).map((stop: any, index: number) => {
        const segmentDate = stop.actualArrival
          || stop.estimatedArrival
          || (index === stops.length - 2 ? shipment.deliveryDate : null);
        return {
          date: segmentDate ? new Date(segmentDate).toISOString() : null,
          from: placeLabel(stops[index].location),
          to: placeLabel(stop.location),
          distanceKm: stop.distanceKmFromPrevious ?? null,
        };
      });
      const load = shipment.loads?.[0];
      return {
        shipmentReference: shipment.reference,
        proNumber: shipment.proNumber ?? null,
        tractorPlate: load?.vehicle?.plate ?? null,
        trailerPlate: load?.trailer?.plate ?? null,
        segments,
      };
    });

    // Create invoice
    const invoice = await tx.invoice.create({
      data: {
        orgId: command.orgId,
        invoiceNumber,
        customerId: payload.customerId,
        status: 'draft',
        subtotalCents,
        sourceSubtotalCents,
        sourceCurrency,
        transportSnapshot: transportSnapshot as Prisma.InputJsonValue,
        taxCents,
        taxRate: payload.taxRate ?? null,
        exchangeRate,
        withholdingCents,
        customerType: customer.customerType,
        serviceNature: payload.serviceNature ?? null,
        rasVatRate: ras.rasVatRate,
        rasVatCents: ras.rasVatCents,
        rasIsRate: ras.rasIsRate,
        rasIsCents: ras.rasIsCents,
        netToPayCents: ras.netToPayCents,
        vatDeferredCents: ras.rasVatRate > 0 ? taxCents : 0,
        vatCapturedCents: 0,
        totalCents,
        paidCents: 0,
        balanceCents: totalCents,
        currency,
        paymentTermsDays,
        issueDate,
        dueDate,
        notes: payload.notes,
        internalNotes: payload.internalNotes,
        createdBy: command.actorId,
        lineItems: {
          create: charges.map((charge: any) => ({
            shipmentId: charge.shipmentId,
            orderId: charge.orderId,
            chargeId: charge.id,
            chargeType: charge.chargeType,
            description: charge.description,
            quantity: 1,
            unitPriceCents: convert(charge.amountCents),
            totalCents: convert(charge.amountCents),
            currency,
            sourceAmountCents: charge.amountCents,
            freightClass: charge.freightClass,
          })),
        },
      },
    });

    // Mark charges as invoiced
    await tx.charge.updateMany({
      where: { id: { in: charges.map((c: any) => c.id) } },
      data: { status: 'invoiced' },
    });

    // Link every billed trip to its invoice (Voyage -> Facture).
    await tx.shipment.updateMany({
      where: { id: { in: payload.shipmentIds }, orgId: command.orgId },
      data: { invoiceId: invoice.id },
    });

    // Update shipment billing status
    await tx.shipmentFinancialSummary.updateMany({
      where: { shipmentId: { in: shipmentIds }, orgId: command.orgId },
      data: { billingStatus: 'invoiced' },
    });

    emit(this.createEvent(command, {
      type: EVENT_TYPES.INVOICE_CREATED,
      entityType: 'invoice',
      entityId: invoice.id,
      payload: {
        invoiceId: invoice.id,
        invoiceNumber,
        customerId: payload.customerId,
        customerName: customer.name,
        totalCents,
        taxCents,
        withholdingCents,
        currency,
        shipmentCount: shipmentIds.length,
        lineItemCount: charges.length,
      },
    }));

    return { id: invoice.id, invoiceNumber };
  }
}
