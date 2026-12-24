/**
 * Backfill script — populates read models from existing data in the write model tables.
 *
 * A projection only fills a read model from events that happen after it deploys, so a newly
 * added read model arrives empty and its features fail silently. Run this after deploying one,
 * and the projections keep it in sync from there.
 *
 * Every row is written with its own source record's orgId. Never resolve a single org for the
 * whole run: the queries are deliberately org-wide, and stamping one org's id across them would
 * hand one tenant another tenant's rows through the read model. See the security rule.
 *
 * `buildBackfillSteps`/`runBackfillSteps` are exported so another entry point that already holds
 * a `PrismaClient` (e.g. the dev seed route, #253) can reuse this exact logic instead of a second
 * copy of the mapping — see `routes/seed.ts`.
 *
 * Usage:
 *   npx tsx backend/src/scripts/backfill-read-models.ts
 *   npx tsx backend/src/scripts/backfill-read-models.ts --only=issues
 *   npx tsx backend/src/scripts/backfill-read-models.ts --only=orders,shipments
 */

import { PrismaClient } from '@prisma/client';
import { pathToFileURL } from 'url';
import { selectSteps, type BackfillStep } from './backfillSteps.js';
import { refreshConsolidationReadModel } from '../events/projections/ConsolidationProjection.js';

async function backfillOrders(prisma: PrismaClient): Promise<number> {
  const orders = await prisma.order.findMany({
    where: { archived: false },
    include: {
      customer: { select: { id: true, name: true } },
      origin: { select: { name: true, city: true, state: true } },
      destination: { select: { name: true, city: true, state: true } },
      trackableUnits: { select: { id: true, weight: true } },
      lineItems: { select: { id: true, weight: true, quantity: true } },
      orderShipments: {
        include: { shipment: { select: { id: true, reference: true } } },
        take: 1,
      },
    },
  });

  let count = 0;
  for (const order of orders) {
    // Match OrderProjection.calculateTotalWeight: prefer per-unit overrides
    // when any unit has weight set; otherwise sum line weight × quantity.
    // Line `weight` is per-piece (consistent with cartonization).
    const unitOverrideTotal = order.trackableUnits.reduce((s, u) => s + (u.weight ?? 0), 0);
    const hasUnitOverride = order.trackableUnits.some(u => u.weight != null && u.weight > 0);
    const lineTotal = order.lineItems.reduce((s, li) => s + ((li.weight ?? 0) * (li.quantity ?? 1)), 0);
    const totalWeightRaw = hasUnitOverride ? unitOverrideTotal : lineTotal;
    const totalWeight = totalWeightRaw > 0 ? totalWeightRaw : null;
    const shipment = order.orderShipments[0]?.shipment;

    await prisma.orderReadModel.upsert({
      where: { id: order.id },
      create: {
        id: order.id,
        orgId: order.orgId,
        orderNumber: order.orderNumber,
        poNumber: order.poNumber,
        status: order.status,
        deliveryStatus: order.deliveryStatus,
        customerName: order.customer.name,
        customerId: order.customerId,
        originName: order.origin?.name ?? null,
        originCity: order.origin?.city ?? null,
        originState: order.origin?.state ?? null,
        destinationName: order.destination?.name ?? null,
        destinationCity: order.destination?.city ?? null,
        destinationState: order.destination?.state ?? null,
        shipmentId: shipment?.id ?? null,
        shipmentReference: shipment?.reference ?? null,
        serviceLevel: order.serviceLevel,
        temperatureRequired: order.temperatureControl !== 'ambient',
        hazmat: order.requiresHazmat || false,
        trackableUnitCount: order.trackableUnits.length,
        lineItemCount: order.lineItems.length,
        totalWeight,
        requestedDeliveryDate: order.requestedDeliveryDate,
        deliveredAt: order.deliveredAt,
        exceptionType: order.exceptionType,
        importSource: order.importSource,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      },
      update: {
        status: order.status,
        deliveryStatus: order.deliveryStatus,
        customerName: order.customer.name,
        shipmentId: shipment?.id ?? null,
        shipmentReference: shipment?.reference ?? null,
        deliveredAt: order.deliveredAt,
        exceptionType: order.exceptionType,
        updatedAt: order.updatedAt,
      },
    });
    count++;
  }

  // Archived orders stay in the read model with status 'archived'; the loop above only
  // covers active rows, so reconcile direct database archives that bypassed OrderProjection.
  const archivedOrders = await prisma.order.findMany({ where: { archived: true }, select: { id: true } });
  if (archivedOrders.length > 0) {
    await prisma.orderReadModel.updateMany({
      where: { id: { in: archivedOrders.map((o) => o.id) }, status: { not: 'archived' } },
      data: { status: 'archived' },
    });
  }
  return count;
}

async function backfillShipments(prisma: PrismaClient): Promise<number> {
  const shipments = await prisma.shipment.findMany({
    where: { archived: false },
    include: {
      customer: { select: { id: true, name: true } },
      origin: { select: { name: true, city: true, state: true } },
      destination: { select: { name: true, city: true, state: true } },
      carrier: { select: { id: true, name: true } },
      lane: { select: { id: true, name: true } },
      stops: { select: { id: true } },
      orderShipments: { select: { id: true } },
    },
  });

  let count = 0;
  for (const shipment of shipments) {
    await prisma.shipmentReadModel.upsert({
      where: { id: shipment.id },
      create: {
        id: shipment.id,
        orgId: shipment.orgId,
        reference: shipment.reference,
        status: shipment.status,
        customerName: shipment.customer.name,
        customerId: shipment.customerId,
        originName: shipment.origin?.name ?? null,
        originCity: shipment.origin?.city ?? null,
        originState: shipment.origin?.state ?? null,
        destinationName: shipment.destination?.name ?? null,
        destinationCity: shipment.destination?.city ?? null,
        destinationState: shipment.destination?.state ?? null,
        carrierName: shipment.carrier?.name ?? null,
        carrierId: shipment.carrierId,
        laneName: shipment.lane?.name ?? null,
        laneId: shipment.laneId,
        proNumber: shipment.proNumber,
        pickupDate: shipment.pickupDate,
        deliveryDate: shipment.deliveryDate,
        orderCount: shipment.orderShipments.length,
        stopCount: shipment.stops.length,
        createdAt: shipment.createdAt,
        updatedAt: shipment.updatedAt,
      },
      update: {
        status: shipment.status,
        customerName: shipment.customer.name,
        carrierName: shipment.carrier?.name ?? null,
        carrierId: shipment.carrierId,
        proNumber: shipment.proNumber,
        orderCount: shipment.orderShipments.length,
        stopCount: shipment.stops.length,
        updatedAt: shipment.updatedAt,
      },
    });
    count++;
  }

  // Archived shipments stay in the read model with status 'archived' and soft-deleted
  // ones disappear (mirrors ShipmentProjection.onShipmentArchived / onShipmentDeleted).
  // The loop above only upserts active rows; a mass archive done directly in the
  // database bypasses the projection, so reconcile those here.
  const archivedShipments = await prisma.shipment.findMany({
    where: { archived: true, deletedAt: null },
    select: { id: true },
  });
  if (archivedShipments.length > 0) {
    await prisma.shipmentReadModel.updateMany({
      where: { id: { in: archivedShipments.map((s) => s.id) }, status: { not: 'archived' } },
      data: { status: 'archived' },
    });
  }
  const deletedShipments = await prisma.shipment.findMany({
    where: { deletedAt: { not: null } },
    select: { id: true },
  });
  if (deletedShipments.length > 0) {
    await prisma.shipmentReadModel.deleteMany({
      where: { id: { in: deletedShipments.map((s) => s.id) } },
    });
  }
  return count;
}

const ACTUAL_CHARGE_STATUSES = new Set(['approved', 'invoiced']);

async function backfillShipmentFinancialSummaries(prisma: PrismaClient): Promise<number> {
  const [shipments, invoiceLinks] = await Promise.all([
    prisma.shipment.findMany({
      where: { archived: false },
      select: {
        id: true,
        orgId: true,
        status: true,
        currency: true,
        invoice: { select: { status: true } },
        shipmentFinancialSummary: { select: { id: true } },
        charges: {
          where: { status: { not: 'written_off' } },
          select: {
            chargeCategory: true,
            amountCents: true,
            status: true,
            currency: true,
          },
        },
      },
    }),
    prisma.invoiceLineItem.findMany({
      where: { shipmentId: { not: null }, invoice: { status: { not: 'void' } } },
      select: { shipmentId: true, invoice: { select: { status: true } } },
    }),
  ]);

  const invoiceStatusesByShipment = new Map<string, string[]>();
  for (const link of invoiceLinks) {
    if (!link.shipmentId) continue;
    const statuses = invoiceStatusesByShipment.get(link.shipmentId) ?? [];
    statuses.push(link.invoice.status);
    invoiceStatusesByShipment.set(link.shipmentId, statuses);
  }

  let count = 0;
  for (const shipment of shipments) {
    // A shipment without charges and without a summary has nothing to report yet.
    if (shipment.charges.length === 0 && !shipment.shipmentFinancialSummary) continue;

    const revenueCharges = shipment.charges.filter((c) => c.chargeCategory === 'revenue');
    const costCharges = shipment.charges.filter((c) => c.chargeCategory === 'cost');
    const expectedRevenueCents = revenueCharges.reduce((sum, c) => sum + c.amountCents, 0);
    const expectedCostCents = costCharges.reduce((sum, c) => sum + c.amountCents, 0);
    const actualRevenueCents = revenueCharges
      .filter((c) => ACTUAL_CHARGE_STATUSES.has(c.status))
      .reduce((sum, c) => sum + c.amountCents, 0);
    const actualCostCents = costCharges
      .filter((c) => ACTUAL_CHARGE_STATUSES.has(c.status))
      .reduce((sum, c) => sum + c.amountCents, 0);
    const currency = shipment.charges[0]?.currency ?? shipment.currency ?? 'USD';

    const linkedStatuses = [...(invoiceStatusesByShipment.get(shipment.id) ?? [])];
    if (shipment.invoice && shipment.invoice.status !== 'void') {
      linkedStatuses.push(shipment.invoice.status);
    }

    let billingStatus = 'not_ready';
    if (linkedStatuses.length > 0) {
      billingStatus = linkedStatuses.every((status) => status === 'paid') ? 'paid' : 'invoiced';
    } else if (shipment.status === 'complete' && revenueCharges.length > 0) {
      billingStatus = 'ready_to_invoice';
    }

    const amounts = {
      expectedRevenueCents,
      expectedCostCents,
      expectedMarginCents: expectedRevenueCents - expectedCostCents,
      actualRevenueCents,
      actualCostCents,
      actualMarginCents: actualRevenueCents - actualCostCents,
      currency,
      billingStatus,
      podReceived: shipment.status === 'complete' || linkedStatuses.length > 0,
    };

    await prisma.shipmentFinancialSummary.upsert({
      where: { shipmentId: shipment.id, orgId: shipment.orgId },
      create: {
        shipmentId: shipment.id,
        orgId: shipment.orgId,
        ...amounts,
      },
      update: amounts,
    });
    count++;
  }
  return count;
}

async function backfillInvoiceReadModels(prisma: PrismaClient): Promise<number> {
  const invoices = await prisma.invoice.findMany({
    select: {
      id: true,
      orgId: true,
      invoiceNumber: true,
      customerId: true,
      customer: { select: { name: true } },
      status: true,
      totalCents: true,
      paidCents: true,
      balanceCents: true,
      currency: true,
      issueDate: true,
      dueDate: true,
      createdAt: true,
      updatedAt: true,
      lineItems: { select: { shipmentId: true } },
      shipments: { select: { id: true } },
    },
  });

  const now = new Date();
  let count = 0;
  for (const invoice of invoices) {
    const shipmentIds = new Set<string>();
    for (const lineItem of invoice.lineItems) {
      if (lineItem.shipmentId) shipmentIds.add(lineItem.shipmentId);
    }
    for (const shipment of invoice.shipments) {
      shipmentIds.add(shipment.id);
    }

    const daysPastDue = invoice.dueDate < now && !['paid', 'void'].includes(invoice.status)
      ? Math.floor((now.getTime() - invoice.dueDate.getTime()) / (1000 * 60 * 60 * 24))
      : 0;

    const fields = {
      invoiceNumber: invoice.invoiceNumber,
      customerId: invoice.customerId,
      customerName: invoice.customer.name,
      status: invoice.status,
      totalCents: invoice.totalCents,
      paidCents: invoice.paidCents,
      balanceCents: invoice.balanceCents,
      currency: invoice.currency,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      daysPastDue,
      shipmentCount: shipmentIds.size,
      lineItemCount: invoice.lineItems.length,
      updatedAt: invoice.updatedAt,
    };

    await prisma.invoiceReadModel.upsert({
      where: { id: invoice.id },
      create: {
        id: invoice.id,
        orgId: invoice.orgId,
        ...fields,
        createdAt: invoice.createdAt,
      },
      update: fields,
    });
    count++;
  }
  return count;
}

async function backfillCarriers(prisma: PrismaClient): Promise<number> {
  const carriers = await prisma.carrier.findMany({
    where: { archived: false },
    include: {
      vehicles: { select: { id: true } },
      drivers: { select: { id: true } },
      laneCarriers: { where: { assigned: true }, select: { id: true } },
    },
  });

  let count = 0;
  for (const carrier of carriers) {
    await prisma.carrierReadModel.upsert({
      where: { id: carrier.id },
      create: {
        id: carrier.id,
        orgId: carrier.orgId,
        name: carrier.name,
        mcNumber: carrier.mcNumber,
        dotNumber: carrier.dotNumber,
        contactEmail: carrier.contactEmail,
        status: 'active',
        validationTier: carrier.validationTier,
        vehicleCount: carrier.vehicles.length,
        driverCount: carrier.drivers.length,
        activeLaneCount: carrier.laneCarriers.length,
        createdAt: carrier.createdAt,
        updatedAt: carrier.updatedAt,
      },
      update: {
        name: carrier.name,
        validationTier: carrier.validationTier,
        vehicleCount: carrier.vehicles.length,
        driverCount: carrier.drivers.length,
        activeLaneCount: carrier.laneCarriers.length,
        updatedAt: carrier.updatedAt,
      },
    });
    count++;
  }

  // Mirror CarrierProjection: archived carriers stay with status 'archived' and
  // soft-deleted ones are dropped from the read model.
  const archivedCarriers = await prisma.carrier.findMany({
    where: { archived: true, deletedAt: null },
    select: { id: true },
  });
  if (archivedCarriers.length > 0) {
    await prisma.carrierReadModel.updateMany({
      where: { id: { in: archivedCarriers.map((c) => c.id) }, status: { not: 'archived' } },
      data: { status: 'archived' },
    });
  }
  const deletedCarriers = await prisma.carrier.findMany({
    where: { deletedAt: { not: null } },
    select: { id: true },
  });
  if (deletedCarriers.length > 0) {
    await prisma.carrierReadModel.deleteMany({
      where: { id: { in: deletedCarriers.map((c) => c.id) } },
    });
  }
  return count;
}

async function backfillCustomers(prisma: PrismaClient): Promise<number> {
  const customers = await prisma.customer.findMany({
    where: { archived: false },
    include: {
      orders: { where: { archived: false }, select: { id: true, status: true } },
    },
  });

  let count = 0;
  for (const customer of customers) {
    const activeOrders = customer.orders.filter(
      (o) => !['archived', 'cancelled'].includes(o.status)
    ).length;

    await prisma.customerReadModel.upsert({
      where: { id: customer.id },
      create: {
        id: customer.id,
        orgId: customer.orgId,
        name: customer.name,
        contactEmail: customer.contactEmail,
        activeOrderCount: activeOrders,
        totalOrderCount: customer.orders.length,
        createdAt: customer.createdAt,
        updatedAt: customer.updatedAt,
      },
      update: {
        name: customer.name,
        contactEmail: customer.contactEmail,
        activeOrderCount: activeOrders,
        totalOrderCount: customer.orders.length,
        updatedAt: customer.updatedAt,
      },
    });
    count++;
  }

  // CustomerProjection deletes the read model on archive, so mirror that for
  // archived customers the active-only loop above leaves behind.
  const archivedCustomers = await prisma.customer.findMany({
    where: { archived: true },
    select: { id: true },
  });
  if (archivedCustomers.length > 0) {
    await prisma.customerReadModel.deleteMany({
      where: { id: { in: archivedCustomers.map((c) => c.id) } },
    });
  }
  return count;
}

async function backfillConsolidations(prisma: PrismaClient): Promise<number> {
  // Each row is rebuilt under its own orgId, read from the consolidation itself.
  const consolidations = await prisma.consolidation.findMany({ select: { id: true, orgId: true } });
  let count = 0;
  for (const c of consolidations) {
    if (await refreshConsolidationReadModel(prisma, c.orgId, c.id)) count++;
  }
  return count;
}

async function backfillLanes(prisma: PrismaClient): Promise<number> {
  const lanes = await prisma.lane.findMany({
    where: { archived: false },
    include: {
      origin: { select: { name: true, city: true } },
      destination: { select: { name: true, city: true } },
      laneCarriers: { select: { id: true } },
      shipments: { where: { archived: false }, select: { id: true } },
    },
  });

  let count = 0;
  for (const lane of lanes) {
    await prisma.laneReadModel.upsert({
      where: { id: lane.id },
      create: {
        id: lane.id,
        orgId: lane.orgId,
        name: lane.name,
        originName: lane.origin.name,
        originCity: lane.origin.city,
        destinationName: lane.destination.name,
        destinationCity: lane.destination.city,
        serviceLevel: lane.serviceLevel,
        distance: lane.distance,
        carrierCount: lane.laneCarriers.length,
        activeShipmentCount: lane.shipments.length,
        status: lane.status,
        createdAt: lane.createdAt,
        updatedAt: lane.updatedAt,
      },
      update: {
        name: lane.name,
        originName: lane.origin.name,
        originCity: lane.origin.city,
        destinationName: lane.destination.name,
        destinationCity: lane.destination.city,
        carrierCount: lane.laneCarriers.length,
        activeShipmentCount: lane.shipments.length,
        status: lane.status,
        updatedAt: lane.updatedAt,
      },
    });
    count++;
  }

  // Mirror LaneProjection.onLaneArchived for lanes archived directly in the database.
  const archivedLanes = await prisma.lane.findMany({
    where: { archived: true },
    select: { id: true },
  });
  if (archivedLanes.length > 0) {
    await prisma.laneReadModel.updateMany({
      where: { id: { in: archivedLanes.map((l) => l.id) }, status: { not: 'archived' } },
      data: { status: 'archived' },
    });
  }
  return count;
}

/**
 * Rebuild IssueReadModel from Issue.
 *
 * Every column the read model carries must be written here, not just the ones
 * the projection happens to touch on create — the triage board, dashboard and
 * reports filter and sort on the read model alone, so a column the backfill
 * skips is a column that silently reads as its schema default after a rebuild.
 *
 * Labels and commentCount are derived rather than copied: they live in
 * IssueLabelAssignment and Comment, and the projection maintains them
 * incrementally, so a rebuild has to recompute them from source.
 */
async function backfillIssues(prisma: PrismaClient): Promise<number> {
  const issues = await prisma.issue.findMany({
    include: { labelAssignments: { include: { label: true } } },
  });

  // One grouped count rather than a per-issue query.
  const commentCounts = await prisma.comment.groupBy({
    by: ['entityId'],
    where: { entityType: 'issue', deletedAt: null },
    _count: { _all: true },
  });
  const countByIssueId = new Map(commentCounts.map(c => [c.entityId, c._count._all]));

  let count = 0;
  for (const issue of issues) {
    const labels = issue.labelAssignments.map(a => ({
      id: a.label.id,
      name: a.label.name,
      color: a.label.color,
    }));

    const fields = {
      // Tenancy comes from the row, not from a single resolved org — this
      // script must stay correct once a second Organization exists.
      orgId: issue.orgId,
      title: issue.title,
      description: issue.description,
      status: issue.status,
      priority: issue.priority,
      category: issue.category,
      issueType: issue.issueType,
      latched: issue.latched,
      sourceEntityType: issue.sourceEntityType,
      sourceEntityId: issue.sourceEntityId,
      sourceEventId: issue.sourceEventId,
      assigneeId: issue.assigneeId,
      assigneeName: issue.assigneeName,
      escalatedTo: issue.escalatedTo,
      escalatedAt: issue.escalatedAt,
      resolvedAt: issue.resolvedAt,
      resolution: issue.resolution,
      snoozedUntil: issue.snoozedUntil,
      snoozedBy: issue.snoozedBy,
      needsCapa: issue.needsCapa,
      closedAt: issue.closedAt,
      labels,
      commentCount: countByIssueId.get(issue.id) ?? 0,
      // Triage: scoring, noise, SLA + response metrics.
      signalScore: issue.signalScore,
      signalCount: issue.signalCount,
      isNoise: issue.isNoise,
      noiseReason: issue.noiseReason,
      slaDeadline: issue.slaDeadline,
      slaBreach: issue.slaBreach,
      firstResponseAt: issue.firstResponseAt,
      timeToFirstResponseMins: issue.timeToFirstResponseMins,
      timeToResolutionMins: issue.timeToResolutionMins,
      lastActivityAt: issue.lastActivityAt,
      updatedAt: issue.updatedAt,
    };

    await prisma.issueReadModel.upsert({
      where: { id: issue.id },
      create: { id: issue.id, ...fields, createdAt: issue.createdAt },
      update: fields,
    });
    count++;
  }
  return count;
}

async function backfillAgentDecisions(prisma: PrismaClient): Promise<number> {
  const decisions = await prisma.agentDecision.findMany();

  let count = 0;
  for (const d of decisions) {
    await prisma.agentDecisionReadModel.upsert({
      where: { id: d.id },
      create: {
        id: d.id,
        orgId: d.orgId,
        agentType: d.agentType,
        modelProvider: d.modelProvider,
        modelId: d.modelId,
        triggerType: d.triggerType,
        triggerEventType: d.triggerEventType,
        entityType: d.entityType,
        entityId: d.entityId,
        summary: d.summary,
        confidence: d.confidence,
        actionType: d.actionType,
        actionEntityType: d.actionEntityType,
        actionEntityId: d.actionEntityId,
        outcomeStatus: d.outcomeStatus,
        promotedToAutomation: d.promotedToAutomation,
        inputTokens: d.inputTokens,
        outputTokens: d.outputTokens,
        durationMs: d.durationMs,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      },
      update: {
        outcomeStatus: d.outcomeStatus,
        promotedToAutomation: d.promotedToAutomation,
        inputTokens: d.inputTokens,
        outputTokens: d.outputTokens,
        durationMs: d.durationMs,
        updatedAt: d.updatedAt,
      },
    });
    count++;
  }
  return count;
}

/**
 * Builds the step list against a caller-supplied `PrismaClient` rather than a module-level one,
 * so an entry point that already holds a connection (the CLI's own client below, or a route's
 * `server.prisma`) can run these without opening a second connection.
 */
export function buildBackfillSteps(prisma: PrismaClient): readonly BackfillStep[] {
  return [
    { name: 'orders', label: 'orders', run: () => backfillOrders(prisma) },
    { name: 'shipments', label: 'shipments', run: () => backfillShipments(prisma) },
    { name: 'carriers', label: 'carriers', run: () => backfillCarriers(prisma) },
    { name: 'customers', label: 'customers', run: () => backfillCustomers(prisma) },
    { name: 'lanes', label: 'lanes', run: () => backfillLanes(prisma) },
    { name: 'consolidations', label: 'consolidations', run: () => backfillConsolidations(prisma) },
    { name: 'financialSummaries', label: 'shipment financial summaries', run: () => backfillShipmentFinancialSummaries(prisma) },
    { name: 'invoices', label: 'invoice read models', run: () => backfillInvoiceReadModels(prisma) },
    { name: 'issues', label: 'issues', run: () => backfillIssues(prisma) },
    { name: 'agentDecisions', label: 'agent decisions', run: () => backfillAgentDecisions(prisma) },
  ];
}

/**
 * Runs the named steps (or all of them, if `only` is omitted) against the given `PrismaClient`.
 * `only` takes step names, e.g. `['customers', 'carriers', 'lanes', 'shipments', 'orders']` —
 * the same names accepted by the CLI's `--only=` flag.
 */
export async function runBackfillSteps(prisma: PrismaClient, only?: readonly string[]): Promise<void> {
  const steps = buildBackfillSteps(prisma);
  const selected = selectSteps(only ? [`--only=${only.join(',')}`] : [], steps);
  for (const step of selected) {
    await step.run();
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const steps = buildBackfillSteps(prisma);
    const selected = selectSteps(process.argv.slice(2), steps);
    console.log(`[Backfill] Starting read model backfill (${selected.map((s) => s.name).join(', ')})...`);

    for (const step of selected) {
      const count = await step.run();
      console.log(`[Backfill] ${count} ${step.label}`);
    }

    console.log('[Backfill] Done.');
  } finally {
    await prisma.$disconnect();
  }
}

// Only run the CLI when invoked directly (`tsx backfill-read-models.ts`), not when imported by
// another module (e.g. the seed route) for its exported helpers.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('[Backfill] Error:', err);
    process.exit(1);
  });
}
