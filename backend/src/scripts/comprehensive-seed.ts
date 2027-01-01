/**
 * Base seed for Fleetexia demo instances. Wipes the database (unless --no-wipe), then creates
 * the organisation, internal users and reference data (pallet types, issue labels, SLA, triage
 * agent, kanban views), and loads the Morocco and Europe demo dataset (15 trips).
 *
 * Usage:
 *   npx tsx backend/src/scripts/comprehensive-seed.ts          # wipe + seed
 *   npx tsx backend/src/scripts/comprehensive-seed.ts --no-wipe
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { seedSystemRoles } from '../auth/seedRoles.js';
import { hashPassword, seedMoroccanDemoDataset } from './demo/moroccanDemoDataset.js';

const prisma = new PrismaClient();
const NO_WIPE = process.argv.includes('--no-wipe');

// ΓöÇΓöÇΓöÇ Wipe ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ

async function wipe() {
  console.log('Wiping existing data...');

  // Leaf-level / event tables first
  await prisma.automationExecutionLog.deleteMany();
  await prisma.automationRule.deleteMany();
  await prisma.agentDecisionReadModel.deleteMany();
  await prisma.agentDecision.deleteMany();
  await prisma.agentConfigVersion.deleteMany();
  await prisma.agentConfig.deleteMany();
  await prisma.skillChain.deleteMany();
  await prisma.skillConfig.deleteMany();

  await prisma.notification.deleteMany();
  await prisma.eventSubscription.deleteMany();
  await prisma.domainEventLog.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.session.deleteMany();
  await prisma.webhookLog.deleteMany();
  await prisma.customerWebhookDelivery.deleteMany();
  await prisma.customerWebhook.deleteMany();
  await prisma.apiKey.deleteMany();

  await prisma.carrierTrackingEvent.deleteMany();
  await prisma.carrierTrackingIntegration.deleteMany();

  await prisma.sensorReading.deleteMany();
  await prisma.deviceEvent.deleteMany();
  await prisma.deviceCalibration.deleteMany();
  await prisma.immutableTemperatureLog.deleteMany();
  await prisma.coldChainExcursion.deleteMany();
  await prisma.deviceAssignment.deleteMany();
  await prisma.device.deleteMany();

  await prisma.cargoScan.deleteMany();
  await prisma.cargoDiscrepancy.deleteMany();

  await prisma.cAPAFollowUp.deleteMany();
  await prisma.cAPAReport.deleteMany();

  await prisma.commission.deleteMany();

  await prisma.payment.deleteMany();
  await prisma.invoiceLineItem.deleteMany();
  await prisma.invoiceReadModel.deleteMany();
  await prisma.creditNote.deleteMany();
  await prisma.financialQuery.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.carrierInvoiceLineItem.deleteMany();
  await prisma.carrierInvoice.deleteMany();
  await prisma.shipmentFinancialSummary.deleteMany();
  await prisma.charge.deleteMany();
  await prisma.quoteLineItem.deleteMany();
  await prisma.quote.deleteMany();

  await prisma.slaEvaluation.deleteMany();
  await prisma.slaRule.deleteMany();
  await prisma.slaPolicy.deleteMany();

  await prisma.ediTransactionLog.deleteMany();
  await prisma.tradingPartnerTransaction.deleteMany();
  await prisma.tradingPartner.deleteMany();

  await prisma.issueLabelAssignment.deleteMany();
  await prisma.issueLabel.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.issueReadModel.deleteMany();
  await prisma.issue.deleteMany();
  await prisma.kanbanView.deleteMany();

  await prisma.tenderBid.deleteMany();
  await prisma.tenderOffer.deleteMany();
  await prisma.tender.deleteMany();

  await prisma.shipmentEvent.deleteMany();
  await prisma.load.deleteMany();
  await prisma.orderShipment.deleteMany();
  await prisma.shipmentStop.deleteMany();
  await prisma.shipmentReadModel.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.shipmentType.deleteMany();

  await prisma.pendingLaneRequest.deleteMany();
  await prisma.orderReadModel.deleteMany();
  await prisma.orderLineItem.deleteMany();
  await prisma.trackableUnit.deleteMany();
  await prisma.order.deleteMany();

  await prisma.laneCarrier.deleteMany();
  await prisma.customerLane.deleteMany();
  await prisma.laneStop.deleteMany();
  await prisma.laneRoute.deleteMany();
  await prisma.laneReadModel.deleteMany();
  await prisma.lane.deleteMany();

  await prisma.driver.deleteMany();
  await prisma.fuelRecord.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.carrierCutoff.deleteMany();
  await prisma.carrierUser.deleteMany();
  await prisma.carrierReadModel.deleteMany();
  await prisma.carrier.deleteMany();

  await prisma.customerUser.deleteMany();
  await prisma.customerReadModel.deleteMany();
  await prisma.customer.deleteMany();

  await prisma.packagingType.deleteMany();





  await prisma.arrivalCriteria.deleteMany();
  await prisma.location.deleteMany();

  await prisma.userRole.deleteMany();
  await prisma.userNotificationPreference.deleteMany();
  await prisma.user.deleteMany({ where: { email: { contains: '@meridian-tms.demo' } } });
  await prisma.user.deleteMany({ where: { email: { contains: '@meridian.demo' } } });

  await prisma.organization.deleteMany();
}

// ─── Organization ───────────────────────────────────────────────────────────

async function seedOrganization() {
  const org = await prisma.organization.create({
    data: {
      name: 'Meridian Logistique Maroc',
      organizationType: '3pl',
      minMarginPercent: new Prisma.Decimal('12.00'),
      marginAlertEnabled: true,
      trackingMode: 'item',
      trackableUnitType: 'pallet',
      weightUnit: 'kg',
      dimUnit: 'cm',
      temperatureUnit: 'C',
      distanceUnit: 'km',
      autoTenderEnabled: true,
      autoDeliverShipmentDocs: true,
      emailProvider: 'console',
      emailFromAddress: 'ops@meridian-tms.demo',
      emailFromName: 'Meridian Ops',
      emailEnabled: true,
      companyLotAddress: 'Lot 128, Zone Franche de Tanger Med',
      companyLotCity: 'Tanger',
      companyGsmNumbers: '+212 5 39 40 12 34',
      companyRcNumber: '26191',
      companyIfNumber: '26161692',
      companyCnssNumber: '4022720',
      companyIceNumber: '002145611000007',
      companyPatenteNumber: '21700035',
      companyCapital: '1 000 000 MAD',
      llmProvider: 'anthropic',
      llmModel: 'claude-sonnet-4-20250514',
      llmEnabled: false,
    },
  });
  return org;
}

// ─── Internal Users ──────────────────────────────────────────────────────────

async function seedUsers(orgId: string) {
  const roles = await prisma.role.findMany();
  const roleByName = Object.fromEntries(roles.map((r) => [r.name, r]));
  const pwd = hashPassword('Password1!');

  const users = await Promise.all([
    prisma.user.create({
      data: { email: 'admin@meridian-tms.demo', passwordHash: pwd, firstName: 'Salma', lastName: 'Benjelloun', organizationId: orgId, timezone: 'Africa/Casablanca' },
    }),
    prisma.user.create({
      data: { email: 'dispatch@meridian-tms.demo', passwordHash: pwd, firstName: 'Karim', lastName: 'Berrada', organizationId: orgId, timezone: 'Africa/Casablanca' },
    }),
    prisma.user.create({
      data: { email: 'ops-manager@meridian-tms.demo', passwordHash: pwd, firstName: 'Nadia', lastName: 'Alaoui', organizationId: orgId, timezone: 'Africa/Casablanca' },
    }),
    prisma.user.create({
      data: { email: 'viewer@meridian-tms.demo', passwordHash: pwd, firstName: 'Hamza', lastName: 'Tazi', organizationId: orgId, timezone: 'Africa/Casablanca' },
    }),
    prisma.user.create({
      data: { email: 'finance@meridian-tms.demo', passwordHash: pwd, firstName: 'Imane', lastName: 'Lahlou', organizationId: orgId, timezone: 'Africa/Casablanca' },
    }),
  ]);

  const assignments: Array<{ userId: string; roleName: string }> = [
    { userId: users[0].id, roleName: 'admin' },
    { userId: users[1].id, roleName: 'dispatcher' },
    { userId: users[2].id, roleName: 'admin' },
    { userId: users[3].id, roleName: 'readonly' },
    { userId: users[4].id, roleName: 'admin' },
  ];
  for (const a of assignments) {
    const role = roleByName[a.roleName];
    if (role) {
      await prisma.userRole.create({
        data: { userId: a.userId, roleId: role.id },
      });
    }
  }

  return users;
}

// ─── Pallet Types ────────────────────────────────────────────────────────────

async function seedPalletTypes(orgId: string) {
  const types = [
    {
      code: 'EUR1',
      name: 'Palette Europe (EUR 1)',
      description: 'Palette européenne standard, traitée thermiquement (ISPM-15)',
      lengthMm: 1200,
      widthMm: 800,
      heightMm: 144,
      tareWeightGrams: 25000,
      maxLoadGrams: 1500000,
      maxStackHeightMm: 2200,
      material: 'wood',
      isoCertified: true,
    },
    {
      code: 'CHEP_1210',
      name: 'Palette bloc (1200x1000)',
      description: 'Palette bloc mutualisée, réseau d’échange',
      lengthMm: 1200,
      widthMm: 1000,
      heightMm: 162,
      tareWeightGrams: 32000,
      maxLoadGrams: 1500000,
      maxStackHeightMm: 2400,
      material: 'wood',
      isoCertified: true,
    },
    {
      code: 'HALF_PALLET',
      name: 'Demi-palette (800x600)',
      description: 'Palette réduite, prête pour la vente en rayon',
      lengthMm: 800,
      widthMm: 600,
      heightMm: 144,
      tareWeightGrams: 9000,
      maxLoadGrams: 500000,
      maxStackHeightMm: 1800,
      material: 'wood',
      isoCertified: false,
    },
    {
      code: 'PLASTIC_HYG',
      name: 'Palette plastique hygiénique',
      description: 'Qualité alimentaire et pharma, lavable',
      lengthMm: 1200,
      widthMm: 1000,
      heightMm: 150,
      tareWeightGrams: 22000,
      maxLoadGrams: 1000000,
      maxStackHeightMm: 2100,
      material: 'plastic',
      isoCertified: false,
    },
  ];

  const created = [];
  for (const t of types) {
    created.push(
      await prisma.packagingType.create({ data: { ...t, orgId } })
    );
  }
  return created;
}

// ─── SLA Policies + Rules ───────────────────────────────────────────────────

async function seedSla(orgId: string) {
  const orgPolicy = await prisma.slaPolicy.create({
    data: {
      orgId,
      name: 'Standard SLA',
      description: 'Niveau de service par défaut de l’organisation',
      active: true,
    },
  });

  const rules = [
    { ruleType: 'eta_delivery', name: 'Livraison à l’heure', warningThresholdMinutes: 30, breachThresholdMinutes: 60, criticalThresholdMinutes: 120, autoCreateIssue: true, issuePriorityOnBreach: 'high' },
    { ruleType: 'issue_response', name: 'Réponse incident critique', warningThresholdMinutes: 15, breachThresholdMinutes: 30, issuePriority: 'critical', autoCreateIssue: false, issuePriorityOnBreach: 'critical' },
    { ruleType: 'issue_resolution', name: 'Résolution incident prioritaire', warningThresholdMinutes: 240, breachThresholdMinutes: 480, issuePriority: 'high', autoCreateIssue: false, issuePriorityOnBreach: 'critical' },
    { ruleType: 'dwell_time', name: 'Temps d’attente à quai', maxDwellMinutes: 120, dwellLocationType: 'any', autoCreateIssue: true, issuePriorityOnBreach: 'medium' },
    { ruleType: 'temperature_excursion', name: 'Tolérance d’écart de température', maxExcursionMinutes: 15, autoCreateIssue: true, issuePriorityOnBreach: 'critical' },
  ];

  for (const r of rules) {
    await prisma.slaRule.create({ data: { policyId: orgPolicy.id, ...r } as any });
  }
}

// ΓöÇΓöÇΓöÇ Agent Config ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ

async function seedAgentConfig(orgId: string, createdBy: string) {
  const config = await prisma.agentConfig.create({
    data: {
      orgId,
      agentType: 'triage',
      name: 'Shipment Triage Agent',
      description: 'Classifies exception events and drafts issues for ops review',
      enabled: false,
      subscribedEvents: [
        'shipment.exception',
        'sla.breached',
        'cargo.misdrop_detected',
        'cargo.missing_at_stop',
        'cargo.left_on_vehicle',
        'cold_chain.excursion_detected',
      ],
      temperature: 0.2,
      maxTokens: 512,
      confidenceThreshold: 0.65,
      deduplicationWindowMinutes: 30,
    },
  });

  const version = await prisma.agentConfigVersion.create({
    data: {
      configId: config.id,
      versionNumber: 1,
      systemPrompt:
        'You are a logistics triage agent. Given an exception event and shipment context, decide whether to create_issue, escalate_issue, add_comment, or no_action. Respond with JSON: {action, priority, category, title, description, reasoning, confidence, matchedConditions}.\n\nEvent: {{event}}\nShipment: {{shipment}}\nExisting issues: {{issues}}\nSLA status: {{sla_status}}',
      changeNote: 'Initial seeded prompt',
      createdBy,
    },
  });

  await prisma.agentConfig.update({
    where: { id: config.id },
    data: { activeVersionId: version.id },
  });
}

// ΓöÇΓöÇΓöÇ Kanban View ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ

async function seedKanbanView(orgId: string, createdBy: string) {
  await prisma.kanbanView.create({
    data: {
      orgId,
      name: 'All Open Issues',
      description: 'Default board - all non-closed issues grouped by status',
      filters: { status: ['open', 'in_progress', 'resolved'] },
      groupBy: 'status',
      sortBy: 'priority',
      isDefault: true,
      createdBy,
    },
  });
  await prisma.kanbanView.create({
    data: {
      orgId,
      name: 'Cold Chain Watch',
      description: 'Issues tagged cold-chain or temperature excursion',
      filters: { labels: ['cold-chain'] },
      groupBy: 'priority',
      sortBy: 'createdAt',
      createdBy,
    },
  });
}

// ─── Main ───────────────────────────────────────────────────────────────────

async function main() {
  console.log('🚚 Fleetexia - jeu de démonstration (Maroc / Europe)');
  console.log('====================================================\n');

  if (!NO_WIPE) {
    await wipe();
    console.log('✓ Données existantes effacées\n');
  }

  console.log('Seeding system roles...');
  const roleResult = await seedSystemRoles(prisma);
  console.log(`✓ Rôles : ${roleResult.created} créés, ${roleResult.updated} mis à jour`);

  const org = await seedOrganization();
  console.log(`✓ Organisation : ${org.name}`);

  const users = await seedUsers(org.id);
  console.log(`✓ Utilisateurs internes : ${users.length}`);

  await seedPalletTypes(org.id);
  await seedSla(org.id);
  await seedAgentConfig(org.id, users[0].id);
  await seedKanbanView(org.id, users[0].id);
  console.log('✓ Référentiels : palettes, labels, SLA, agent, vues kanban');

  const demo = await seedMoroccanDemoDataset(prisma, org.id);
  console.log('✓ Jeu Maroc / Europe :', demo);

  console.log('\n====================================================');
  console.log('✓ Seed terminé');
  console.log('====================================================\n');
  console.log('Comptes de démonstration :');
  console.log('  Administrateur :        admin@meridian-tms.demo        / Password1!');
  console.log('  Exploitation :          dispatch@meridian-tms.demo     / Password1!');
  console.log('  Responsable ops :       ops-manager@meridian-tms.demo  / Password1!');
  console.log('  Lecture seule :         viewer@meridian-tms.demo       / Password1!');
  console.log('  Finance :               finance@meridian-tms.demo      / Password1!');
  console.log('  Portail client :        admin@atlas-dist.demo          / Portal123!');
  console.log('  Portail transporteur :  dispatch@transatlas.demo       / Carrier123!');
  console.log('\nLancer avec --no-wipe pour conserver les données existantes.');
}

main()
  .catch(async (err) => {
    console.error('Seed failed:', err);
    await prisma.$disconnect();
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
