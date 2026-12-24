/**
 * Moroccan demo data for a TMS presentation: customers, carriers, trucks,
 * trailers, drivers, suppliers, locations, trips (Maroc-Europe / Maroc-Afrique),
 * tracking timeline, invoices, payments, fuel, tank and maintenance records.
 *
 * Additive and idempotent: it never wipes data. Named rows are reused when they
 * already exist and demo shipments are skipped when their reference is present.
 *
 * Run: npm -w backend run seed:morocco
 */

import { PrismaClient } from '@prisma/client';
import { computeRas } from '@open-tms/shared';
import { runBackfillSteps } from './backfill-read-models.js';

const prisma = new PrismaClient();

const DAY = 86400000;
const now = new Date();
const at = (offsetDays: number, hour = 9) => {
  const d = new Date(now.getTime() + offsetDays * DAY);
  d.setHours(hour, 0, 0, 0);
  return d;
};

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!org) throw new Error('Aucune organisation en base. Lancez d’abord le seed de base.');
  const orgId = org.id;

  // ── Locations ──────────────────────────────────────────────────────────
  const locationSeed = [
    { name: 'Port de Casablanca', city: 'Casablanca', state: 'Casablanca-Settat', country: 'MA', lat: 33.5731, lng: -7.5898, type: 'port' },
    { name: 'Tanger Med', city: 'Tanger', state: 'Tanger-Tétouan-Al Hoceïma', country: 'MA', lat: 35.885, lng: -5.501, type: 'port' },
    { name: 'Port d’Agadir', city: 'Agadir', state: 'Souss-Massa', country: 'MA', lat: 30.4278, lng: -9.5981, type: 'port' },
    { name: 'Hub Marrakech', city: 'Marrakech', state: 'Marrakech-Safi', country: 'MA', lat: 31.6295, lng: -7.9811, type: 'cross_dock' },
    { name: 'Plateforme Fès', city: 'Fès', state: 'Fès-Meknès', country: 'MA', lat: 34.0331, lng: -5.0003, type: 'warehouse' },
    { name: 'Dépôt Rabat', city: 'Rabat', state: 'Rabat-Salé-Kénitra', country: 'MA', lat: 34.0209, lng: -6.8416, type: 'distribution_centre' },
    { name: 'Base Laâyoune', city: 'Laâyoune', state: 'Laâyoune-Sakia El Hamra', country: 'MA', lat: 27.1536, lng: -13.2033, type: 'terminal' },
    { name: 'Port de Dakhla', city: 'Dakhla', state: 'Dakhla-Oued Ed-Dahab', country: 'MA', lat: 23.6848, lng: -15.958, type: 'port' },
    { name: 'Port de Marseille', city: 'Marseille', state: 'Provence-Alpes-Côte d’Azur', country: 'FR', lat: 43.2965, lng: 5.3698, type: 'port' },
    { name: 'Entrepôt Lyon', city: 'Lyon', state: 'Auvergne-Rhône-Alpes', country: 'FR', lat: 45.764, lng: 4.8357, type: 'warehouse' },
    { name: 'Hub Paris', city: 'Paris', state: 'Île-de-France', country: 'FR', lat: 48.8566, lng: 2.3522, type: 'cross_dock' },
    { name: 'Port d’Algésiras', city: 'Algésiras', state: 'Andalousie', country: 'ES', lat: 36.1408, lng: -5.4562, type: 'port' },
    { name: 'Entrepôt Madrid', city: 'Madrid', state: 'Madrid', country: 'ES', lat: 40.4168, lng: -3.7038, type: 'warehouse' },
    { name: 'Port de Dakar', city: 'Dakar', state: 'Dakar', country: 'SN', lat: 14.7167, lng: -17.4677, type: 'port' },
    { name: 'Port d’Abidjan', city: 'Abidjan', state: 'Abidjan', country: 'CI', lat: 5.3599, lng: -4.0083, type: 'port' },
    { name: 'Port de Nouakchott', city: 'Nouakchott', state: 'Nouakchott', country: 'MR', lat: 18.0735, lng: -15.9582, type: 'port' },
  ];

  const locations: Record<string, { id: string; country: string }> = {};
  for (const l of locationSeed) {
    const existing = await prisma.location.findFirst({ where: { orgId, name: l.name } });
    const row = existing ?? await prisma.location.create({
      data: {
        orgId,
        name: l.name,
        address1: `${l.name}, zone logistique`,
        city: l.city,
        state: l.state,
        country: l.country,
        lat: l.lat,
        lng: l.lng,
        locationType: l.type,
      },
    });
    locations[l.name] = { id: row.id, country: l.country };
  }

  // ── Customers ──────────────────────────────────────────────────────────
  const customerSeed = [
    { name: 'Atlas Distribution SARL', email: 'facturation@atlas-dist.ma', currency: 'MAD', country: 'MA', type: 'company', withholds: false, certDays: null as number | null, ca: 120_000_000 },
    { name: 'Maroc Fresh Export', email: 'compta@marocfresh.ma', currency: 'EUR', country: 'MA', type: 'company', withholds: true, certDays: 180 as number | null, ca: 700_000_000 },
    { name: 'Sahara Mining SA', email: 'finance@sahara-mining.ma', currency: 'MAD', country: 'MA', type: 'factory', withholds: true, certDays: null as number | null, ca: 900_000_000 },
    { name: 'Medina Retail Group', email: 'achats@medina-retail.ma', currency: 'MAD', country: 'MA', type: 'company', withholds: true, certDays: 60 as number | null, ca: 650_000_000 },
    { name: 'Euromed Import', email: 'billing@euromed.fr', currency: 'EUR', country: 'FR', type: 'company', withholds: false, certDays: null as number | null, ca: 80_000_000 },
    { name: 'Sahel Trading', email: 'compta@sahel-trading.sn', currency: 'XOF', country: 'SN', type: 'company', withholds: false, certDays: null as number | null, ca: 40_000_000 },
  ];

  const customers: Record<string, {
    id: string; name: string; customerType: string; withholdsVat: boolean; taxCertificateValidUntil: Date | null;
  }> = {};
  for (const c of customerSeed) {
    const profile = {
      customerType: c.type,
      withholdsVat: c.withholds,
      taxCertificateValidUntil: c.certDays != null ? at(c.certDays) : null,
      annualRevenueMad: c.ca,
    };
    const existing = await prisma.customer.findFirst({ where: { orgId, name: c.name } });
    const row = existing
      ? await prisma.customer.update({ where: { id: existing.id }, data: profile })
      : await prisma.customer.create({
        data: {
          orgId,
          name: c.name,
          contactEmail: c.email,
          billingEmail: c.email,
          currency: c.currency,
          billingCountry: c.country,
          paymentTermsDays: 30,
          ...profile,
        },
      });
    customers[c.name] = { id: row.id, name: row.name, ...profile };
  }

  // ── Carriers (transporteurs) ───────────────────────────────────────────
  const carrierSeed = [
    { name: 'Trans Atlas Maroc', city: 'Casablanca', country: 'MA', email: 'ops@transatlas.ma', phone: '+212 522 45 12 30' },
    { name: 'Sahara Logistics', city: 'Laâyoune', country: 'MA', email: 'dispatch@saharalog.ma', phone: '+212 528 89 44 10' },
    { name: 'Méditerranée Transit', city: 'Tanger', country: 'MA', email: 'exploitation@medtransit.ma', phone: '+212 539 34 77 20' },
    { name: 'Afrique Express', city: 'Abidjan', country: 'CI', email: 'contact@afrique-express.ci', phone: '+225 27 22 44 55' },
    { name: 'Eurolines Cargo', city: 'Lyon', country: 'FR', email: 'planning@eurolines-cargo.fr', phone: '+33 4 72 10 20 30' },
  ];

  const carriers: Record<string, { id: string; name: string }> = {};
  for (const c of carrierSeed) {
    const existing = await prisma.carrier.findFirst({ where: { orgId, name: c.name } });
    carriers[c.name] = existing ?? await prisma.carrier.create({
      data: {
        orgId,
        name: c.name,
        city: c.city,
        country: c.country,
        contactEmail: c.email,
        contactPhone: c.phone,
        validationTier: 'tier1',
      },
    });
  }

  // ── Vehicles ───────────────────────────────────────────────────────────
  const vehicleSeed = [
    { plate: '45213-A-6', type: 'Tracteur routier', capacityKg: 24000, carrier: 'Trans Atlas Maroc' },
    { plate: '33890-D-6', type: 'Frigorifique', capacityKg: 18000, carrier: 'Trans Atlas Maroc' },
    { plate: '78412-B-1', type: 'Porteur', capacityKg: 12000, carrier: 'Sahara Logistics' },
    { plate: '56102-E-11', type: 'Citerne', capacityKg: 20000, carrier: 'Sahara Logistics' },
    { plate: '12987-C-2', type: 'Tracteur routier', capacityKg: 24000, carrier: 'Méditerranée Transit' },
    { plate: '90345-A-7', type: 'Porteur', capacityKg: 10000, carrier: 'Afrique Express' },
    { plate: '28764-F-5', type: 'Tracteur routier', capacityKg: 24000, carrier: 'Eurolines Cargo' },
  ];

  // The client runs his own fleet: every truck, trailer and driver belongs to
  // his own company, not to a third-party transport company.
  const ownCarrier = await (async () => {
    const existing = await prisma.carrier.findFirst({ where: { orgId, name: org.name } });
    return existing
      ? prisma.carrier.update({ where: { id: existing.id }, data: { isOwnCompany: true, country: 'MA' } })
      : prisma.carrier.create({
        data: { orgId, name: org.name, city: 'Casablanca', country: 'MA', isOwnCompany: true },
      });
  })();

  const vehicles: Record<string, { id: string; plate: string; type: string }> = {};
  for (const v of vehicleSeed) {
    vehicles[v.plate] = await prisma.vehicle.upsert({
      where: { orgId_plate: { orgId, plate: v.plate } },
      update: { carrierId: ownCarrier.id },
      create: {
        orgId,
        carrierId: ownCarrier.id,
        plate: v.plate,
        type: v.type,
        capacityKg: v.capacityKg,
      },
    });
  }

  // ── Trailers ───────────────────────────────────────────────────────────
  const trailerSeed = [
    { plate: 'R-12045-A-6', type: 'frigo', capacityKg: 24000 },
    { plate: 'R-7832-B-1', type: 'plateau', capacityKg: 20000 },
    { plate: 'R-5510-C-2', type: 'citerne', capacityKg: 22000 },
    { plate: 'R-3098-D-6', type: 'fourgon', capacityKg: 18000 },
  ];

  const trailers: Record<string, { id: string; plate: string }> = {};
  for (const t of trailerSeed) {
    trailers[t.plate] = await prisma.trailer.upsert({
      where: { orgId_plate: { orgId, plate: t.plate } },
      update: { carrierId: ownCarrier.id },
      create: { orgId, carrierId: ownCarrier.id, plate: t.plate, type: t.type, capacityKg: t.capacityKg },
    });
  }

  // ── Drivers ────────────────────────────────────────────────────────────
  const driverSeed = [
    { name: 'Youssef El Amrani', phone: '+212 661 23 45 67', carrier: 'Trans Atlas Maroc' },
    { name: 'Fatima Zahra Idrissi', phone: '+212 662 78 90 12', carrier: 'Trans Atlas Maroc' },
    { name: 'Mohamed Benali', phone: '+212 663 45 67 89', carrier: 'Sahara Logistics' },
    { name: 'Ahmed Ould Cheikh', phone: '+212 664 11 22 33', carrier: 'Méditerranée Transit' },
    { name: 'Karim Bouazza', phone: '+225 07 08 09 10', carrier: 'Afrique Express' },
    { name: 'Omar Diallo', phone: '+221 77 123 45 67', carrier: 'Afrique Express' },
    { name: 'Jean-Luc Moreau', phone: '+33 6 12 34 56 78', carrier: 'Eurolines Cargo' },
  ];

  const drivers: Record<string, { id: string; name: string }> = {};
  for (const d of driverSeed) {
    const existing = await prisma.driver.findFirst({ where: { orgId, name: d.name } });
    drivers[d.name] = existing
      ? await prisma.driver.update({ where: { id: existing.id }, data: { carrierId: ownCarrier.id } })
      : await prisma.driver.create({
        data: { orgId, carrierId: ownCarrier.id, name: d.name, phone: d.phone },
      });
  }

  // ── Suppliers ──────────────────────────────────────────────────────────
  for (const name of ['Afriquia Carburants', 'Total Maroc', 'Garage Atlas Pneus', 'Petrom Dakhla']) {
    const existing = await prisma.supplier.findFirst({ where: { orgId, name } });
    if (!existing) await prisma.supplier.create({ data: { orgId, name } });
  }

  // ── Vehicle documents (with expiry) ────────────────────────────────────
  const documentSeed = [
    { target: '45213-A-6', type: 'carte_autorisation', expiresAt: at(240) },
    { target: '45213-A-6', type: 'visite_technique', expiresAt: at(60) },
    { target: '45213-A-6', type: 'chronotachygraphe', expiresAt: at(150) },
    { target: '45213-A-6', type: 'assurance', expiresAt: at(22) },
    { target: 'R-12045-A-6', type: 'visite_technique', expiresAt: at(18) },
    { target: 'R-5510-C-2', type: 'assurance', expiresAt: at(320) },
  ];
  for (const d of documentSeed) {
    const isTrailer = d.target.startsWith('R-');
    const targetId = isTrailer ? trailers[d.target].id : vehicles[d.target].id;
    const existing = await prisma.vehicleDocument.findFirst({
      where: { orgId, type: d.type, vehicleId: isTrailer ? null : targetId, trailerId: isTrailer ? targetId : null },
    });
    if (!existing) {
      await prisma.vehicleDocument.create({
        data: {
          orgId,
          type: d.type,
          expiresAt: d.expiresAt,
          vehicleId: isTrailer ? null : targetId,
          trailerId: isTrailer ? targetId : null,
        },
      });
    }
  }

  // ── Fuel records, expenses, tank and maintenance ──────────────────────
  const fuelSeed = [
    { plate: '45213-A-6', driver: 'Youssef El Amrani', days: -4, kmStart: 145000, kmEnd: 145340, diesel: 95.5, adBlue: 4.2 },
    { plate: '90345-A-7', driver: 'Karim Bouazza', days: -2, kmStart: 82000, kmEnd: 84700, diesel: 780, adBlue: 35 },
    { plate: '12987-C-2', driver: 'Ahmed Ould Cheikh', days: -1, kmStart: 212300, kmEnd: 212980, diesel: 210, adBlue: 9.5 },
  ];
  for (const f of fuelSeed) {
    const existing = await prisma.fuelRecord.findFirst({ where: { orgId, vehicleId: vehicles[f.plate].id, kmStart: f.kmStart } });
    if (!existing) {
      await prisma.fuelRecord.create({
        data: {
          orgId,
          vehicleId: vehicles[f.plate].id,
          driverId: drivers[f.driver].id,
          departureDate: at(f.days),
          kmStart: f.kmStart,
          kmEnd: f.kmEnd,
          dieselLitres: f.diesel,
          adBlueLitres: f.adBlue,
        },
      });
    }
  }

  for (const e of [
    { plate: '45213-A-6', days: -4, amountCents: 350000, currency: 'MAD' },
    { plate: '90345-A-7', days: -2, amountCents: 280000, currency: 'MAD' },
  ]) {
    const existing = await prisma.fuelExpense.findFirst({ where: { orgId, vehicleId: vehicles[e.plate].id, amountCents: e.amountCents } });
    if (!existing) {
      await prisma.fuelExpense.create({
        data: { orgId, vehicleId: vehicles[e.plate].id, date: at(e.days), amountCents: e.amountCents, currency: e.currency },
      });
    }
  }

  for (const m of [
    { days: -10, product: 'diesel', direction: 'in', litres: 20000 },
    { days: -4, product: 'diesel', direction: 'out', litres: 95.5 },
    { days: -2, product: 'diesel', direction: 'out', litres: 780 },
    { days: -10, product: 'adblue', direction: 'in', litres: 1000 },
    { days: -2, product: 'adblue', direction: 'out', litres: 35 },
  ]) {
    const existing = await prisma.tankMovement.findFirst({ where: { orgId, product: m.product, direction: m.direction, litres: m.litres } });
    if (!existing) {
      await prisma.tankMovement.create({
        data: { orgId, date: at(m.days), product: m.product, direction: m.direction, litres: m.litres },
      });
    }
  }

  const oilSeed = [
    { plate: '45213-A-6', days: -30, kmAtChange: 140000, elements: { oilFilter: true, airFilter: true, fuelFilter: false, adBlueFilter: false, starter: false, tyres: false }, nextDueKm: 160000 },
    { plate: '90345-A-7', days: -12, kmAtChange: 80000, elements: { oilFilter: true, airFilter: false, fuelFilter: true, adBlueFilter: false, starter: false, tyres: true }, nextDueKm: 90000 },
  ];
  for (const o of oilSeed) {
    const existing = await prisma.oilChange.findFirst({ where: { orgId, vehicleId: vehicles[o.plate].id, kmAtChange: o.kmAtChange } });
    if (!existing) {
      await prisma.oilChange.create({
        data: {
          orgId,
          vehicleId: vehicles[o.plate].id,
          date: at(o.days),
          kmAtChange: o.kmAtChange,
          elements: o.elements,
          nextDueKm: o.nextDueKm,
        },
      });
    }
  }

  // ── Trips with stops, timeline, checkpoints, invoice ──────────────────
  interface TripSeed {
    reference: string;
    customer: string;
    carrier: string;
    origin: string;
    destination: string;
    customs?: string;
    status: 'draft' | 'ready' | 'in_progress' | 'complete';
    pickupDays: number;
    deliveryDays: number;
    vehicle?: string;
    trailer?: string;
    driver?: string;
    cmr: string;
    travelExpensesCents: number;
    proNumber: string;
    events: { days: number; type: string; description: string }[];
    checkpoints?: { lat: number; lng: number; fraction: number }[];
    invoice?: { number: string; taxRate: number; exchangeRate?: number; withholdingRate: number; paidCents?: number };
    charges?: { description: string; amountCents: number }[];
  }

  const trips: TripSeed[] = [
    {
      reference: 'MA-2026-1001',
      customer: 'Maroc Fresh Export',
      carrier: 'Méditerranée Transit',
      origin: 'Port de Casablanca',
      destination: 'Port de Marseille',
      customs: 'Tanger Med',
      status: 'complete',
      pickupDays: -6,
      deliveryDays: -3,
      vehicle: '12987-C-2', trailer: 'R-12045-A-6', driver: 'Ahmed Ould Cheikh',
      cmr: 'CMR-MA-2026-0001', travelExpensesCents: 450000, proNumber: 'MA-PRO-881001',
      events: [
        { days: -6, type: 'status_change', description: 'Voyage créé et confirmé' },
        { days: -6, type: 'picked_up', description: 'Chargement au Port de Casablanca' },
        { days: -5, type: 'departed', description: 'Départ vers Tanger Med' },
        { days: -5, type: 'stop_arrived', description: 'Arrivée Tanger Med - formalités douanes' },
        { days: -4, type: 'in_transit', description: 'Embarquement ferry Tanger - Algésiras' },
        { days: -3, type: 'delivered', description: 'Livraison au Port de Marseille' },
      ],
      checkpoints: [
        { lat: 34.02, lng: -6.84, fraction: 0.25 },
        { lat: 35.759, lng: -5.834, fraction: 0.5 },
        { lat: 39.57, lng: -0.38, fraction: 0.75 },
      ],
      charges: [
        { description: 'Ligne Casablanca - Marseille', amountCents: 1200000 },
        { description: 'Surcharge carburant', amountCents: 150000 },
      ],
      invoice: { number: '20260001', taxRate: 20, exchangeRate: 10.85, withholdingRate: 5, paidCents: 800000 },
    },
    {
      reference: 'MA-2026-1002',
      customer: 'Atlas Distribution SARL',
      carrier: 'Afrique Express',
      origin: 'Port de Casablanca',
      destination: 'Port de Dakar',
      customs: 'Port de Nouakchott',
      status: 'in_progress',
      pickupDays: -2,
      deliveryDays: 3,
      vehicle: '90345-A-7', trailer: 'R-7832-B-1', driver: 'Karim Bouazza',
      cmr: 'CMR-MA-2026-0002', travelExpensesCents: 720000, proNumber: 'MA-PRO-881002',
      events: [
        { days: -2, type: 'status_change', description: 'Voyage confirmé' },
        { days: -2, type: 'picked_up', description: 'Chargement au Port de Casablanca' },
        { days: -1, type: 'departed', description: 'Départ vers Agadir' },
        { days: -1, type: 'stop_arrived', description: 'Arrivée Port d’Agadir' },
        { days: 0, type: 'in_transit', description: 'En route vers Nouakchott' },
      ],
      checkpoints: [
        { lat: 31.6295, lng: -7.9811, fraction: 0.3 },
        { lat: 27.1536, lng: -13.2033, fraction: 0.55 },
        { lat: 18.0735, lng: -15.9582, fraction: 0.8 },
      ],
    },
    {
      reference: 'MA-2026-1003',
      customer: 'Medina Retail Group',
      carrier: 'Trans Atlas Maroc',
      origin: 'Hub Marrakech',
      destination: 'Entrepôt Madrid',
      customs: 'Port d’Algésiras',
      status: 'ready',
      pickupDays: 1,
      deliveryDays: 4,
      vehicle: '45213-A-6', trailer: 'R-3098-D-6', driver: 'Youssef El Amrani',
      cmr: 'CMR-MA-2026-0003', travelExpensesCents: 380000, proNumber: 'MA-PRO-881003',
      events: [
        { days: -1, type: 'status_change', description: 'Voyage prêt à partir' },
      ],
    },
    {
      reference: 'MA-2026-1004',
      customer: 'Sahara Mining SA',
      carrier: 'Afrique Express',
      origin: 'Base Laâyoune',
      destination: 'Port d’Abidjan',
      customs: 'Port de Dakar',
      status: 'in_progress',
      pickupDays: -4,
      deliveryDays: 2,
      vehicle: '56102-E-11', trailer: 'R-5510-C-2', driver: 'Omar Diallo',
      cmr: 'CMR-MA-2026-0004', travelExpensesCents: 610000, proNumber: 'MA-PRO-881004',
      events: [
        { days: -4, type: 'status_change', description: 'Voyage confirmé' },
        { days: -4, type: 'picked_up', description: 'Chargement à Laâyoune' },
        { days: -3, type: 'departed', description: 'Départ vers Dakar' },
        { days: -1, type: 'stop_arrived', description: 'Arrivée Port de Dakar - douane' },
      ],
      checkpoints: [
        { lat: 21.0, lng: -17.0, fraction: 0.4 },
        { lat: 16.0, lng: -16.5, fraction: 0.7 },
      ],
    },
    {
      reference: 'MA-2026-1005',
      customer: 'Maroc Fresh Export',
      carrier: 'Trans Atlas Maroc',
      origin: 'Port d’Agadir',
      destination: 'Hub Paris',
      customs: 'Tanger Med',
      status: 'draft',
      pickupDays: 3,
      deliveryDays: 6,
      vehicle: '33890-D-6', trailer: 'R-12045-A-6', driver: 'Fatima Zahra Idrissi',
      cmr: 'CMR-MA-2026-0005', travelExpensesCents: 0, proNumber: 'MA-PRO-881005',
      events: [
        { days: 0, type: 'status_change', description: 'Voyage créé en brouillon' },
      ],
    },
    {
      reference: 'MA-2026-1006',
      customer: 'Euromed Import',
      carrier: 'Eurolines Cargo',
      origin: 'Port de Marseille',
      destination: 'Port de Casablanca',
      customs: 'Port d’Algésiras',
      status: 'in_progress',
      pickupDays: -1,
      deliveryDays: 4,
      vehicle: '28764-F-5', trailer: 'R-3098-D-6', driver: 'Jean-Luc Moreau',
      cmr: 'CMR-FR-2026-0006', travelExpensesCents: 52000, proNumber: 'EU-PRO-660006',
      events: [
        { days: -1, type: 'status_change', description: 'Voyage confirmé' },
        { days: -1, type: 'picked_up', description: 'Chargement au Port de Marseille' },
        { days: 0, type: 'departed', description: 'Départ vers Algésiras' },
      ],
      checkpoints: [
        { lat: 43.4, lng: 3.2, fraction: 0.2 },
        { lat: 38.0, lng: -2.5, fraction: 0.6 },
      ],
    },
  ];

  for (const trip of trips) {
    const origin = locations[trip.origin];
    const destination = locations[trip.destination];
    const customs = trip.customs ? locations[trip.customs] : null;
    // Trip currency follows the origin country: Europe -> EUR, Morocco -> MAD.
    const tripCurrency = origin.country === 'MA' ? 'MAD' : 'EUR';

    const existing = await prisma.shipment.findFirst({ where: { orgId, reference: trip.reference } });
    if (existing) {
      if (!existing.currency) {
        await prisma.shipment.update({ where: { id: existing.id }, data: { currency: tripCurrency } });
      }
      continue;
    }

    const shipment = await prisma.shipment.create({
      data: {
        orgId,
        reference: trip.reference,
        status: trip.status,
        customerId: customers[trip.customer].id,
        carrierId: carriers[trip.carrier].id,
        originId: origin.id,
        destinationId: destination.id,
        pickupDate: at(trip.pickupDays),
        deliveryDate: at(trip.deliveryDays),
        serviceLevel: 'FTL',
        proNumber: trip.proNumber,
        cmrNumber: trip.cmr,
        currency: tripCurrency,
        travelExpensesCents: trip.travelExpensesCents,
      },
    });

    if (trip.vehicle || trip.trailer || trip.driver) {
      await prisma.load.create({
        data: {
          shipmentId: shipment.id,
          vehicleId: trip.vehicle ? vehicles[trip.vehicle].id : null,
          trailerId: trip.trailer ? trailers[trip.trailer].id : null,
          driverId: trip.driver ? drivers[trip.driver].id : null,
          assignedAt: at(trip.pickupDays),
        },
      });
    }

    const stops = [
      { locationId: origin.id, sequenceNumber: 1, stopType: 'pickup', status: trip.status === 'draft' ? 'pending' : 'completed' },
      ...(customs ? [{ locationId: customs.id, sequenceNumber: 2, stopType: 'other', purpose: 'customs', label: 'Douane export', status: trip.status === 'complete' ? 'completed' : trip.status === 'in_progress' ? 'arrived' : 'pending' }] : []),
      { locationId: destination.id, sequenceNumber: customs ? 3 : 2, stopType: 'delivery', status: trip.status === 'complete' ? 'completed' : 'pending' },
    ];
    for (const s of stops) {
      await prisma.shipmentStop.create({ data: { shipmentId: shipment.id, ...s } });
    }

    for (const e of trip.events) {
      await prisma.shipmentEvent.create({
        data: {
          shipmentId: shipment.id,
          eventType: e.type,
          description: e.description,
          source: 'system',
          eventTime: at(e.days, 10),
        },
      });
    }

    if (trip.checkpoints) {
      let index = 1;
      for (const cp of trip.checkpoints) {
        await prisma.shipmentJourneyCheckpoint.create({
          data: {
            shipmentId: shipment.id,
            orgId,
            checkpointIndex: index++,
            lat: cp.lat,
            lng: cp.lng,
            distanceAlongRouteMeters: Math.round(cp.fraction * 1000000),
            fractionComplete: cp.fraction,
            eventTime: at(trip.pickupDays + index, 12),
          },
        });
      }
    }

    await prisma.shipmentReadModel.create({
      data: {
        id: shipment.id,
        orgId,
        reference: shipment.reference,
        status: shipment.status,
        hasException: false,
        customerId: customers[trip.customer].id,
        customerName: trip.customer,
        originName: trip.origin,
        originCity: trip.origin,
        originState: '',
        destinationName: trip.destination,
        destinationCity: trip.destination,
        destinationState: '',
        carrierId: carriers[trip.carrier].id,
        carrierName: trip.carrier,
        proNumber: trip.proNumber,
        pickupDate: shipment.pickupDate,
        deliveryDate: shipment.deliveryDate,
        stopCount: stops.length,
        currentLat: trip.checkpoints && trip.checkpoints.length > 0 ? trip.checkpoints[trip.checkpoints.length - 1].lat : null,
        currentLng: trip.checkpoints && trip.checkpoints.length > 0 ? trip.checkpoints[trip.checkpoints.length - 1].lng : null,
        lastLocationAt: trip.checkpoints ? at(trip.pickupDays + 1, 12) : null,
        createdAt: shipment.createdAt,
        updatedAt: shipment.updatedAt,
      },
    });

    if (trip.charges && trip.invoice) {
      let subtotal = 0;
      for (const c of trip.charges) {
        subtotal += c.amountCents;
        await prisma.charge.create({
          data: {
            orgId,
            shipmentId: shipment.id,
            chargeType: 'linehaul',
            chargeCategory: 'revenue',
            description: c.description,
            amountCents: c.amountCents,
            currency: customers[trip.customer].name.includes('Fresh') || customers[trip.customer].name.includes('Euromed') ? 'EUR' : 'MAD',
            status: 'invoiced',
          },
        });
      }
      const taxCents = Math.round((subtotal * trip.invoice.taxRate) / 100);
      const totalCents = subtotal + taxCents;
      const profile = customers[trip.customer];
      const ras = computeRas({
        customerType: profile.customerType,
        withholdsVat: profile.withholdsVat,
        certificateValidUntil: profile.taxCertificateValidUntil,
        subtotalCents: subtotal,
        taxCents,
        serviceNature: 'transport',
      });
      const invoice = await prisma.invoice.create({
        data: {
          orgId,
          invoiceNumber: trip.invoice.number,
          customerId: profile.id,
          status: trip.invoice.paidCents ? 'partial_paid' : 'sent',
          subtotalCents: subtotal,
          taxCents,
          taxRate: trip.invoice.taxRate,
          exchangeRate: trip.invoice.exchangeRate,
          customerType: profile.customerType,
          serviceNature: 'transport',
          rasVatRate: ras.rasVatRate,
          rasVatCents: ras.rasVatCents,
          rasIsRate: ras.rasIsRate,
          rasIsCents: ras.rasIsCents,
          netToPayCents: ras.netToPayCents,
          vatDeferredCents: ras.rasVatRate > 0 ? taxCents : 0,
          withholdingCents: ras.rasVatCents + ras.rasIsCents,
          totalCents,
          paidCents: trip.invoice.paidCents ?? 0,
          balanceCents: totalCents - (trip.invoice.paidCents ?? 0),
          currency: 'MAD',
          issueDate: at(trip.deliveryDays),
          dueDate: at(trip.deliveryDays + 30),
        },
      });
      await prisma.invoiceLineItem.create({
        data: {
          invoiceId: invoice.id,
          shipmentId: shipment.id,
          chargeType: 'linehaul',
          description: trip.charges.map(c => c.description).join(' + '),
          quantity: 1,
          unitPriceCents: subtotal,
          totalCents: subtotal,
          currency: 'MAD',
        },
      });
      await prisma.shipment.update({ where: { id: shipment.id }, data: { invoiceId: invoice.id } });
      if (trip.invoice.paidCents) {
        await prisma.payment.create({
          data: {
            orgId,
            invoiceId: invoice.id,
            amountCents: trip.invoice.paidCents,
            currency: 'MAD',
            paymentMethod: 'wire',
            referenceNumber: 'VIR-2026-0001',
            receivedDate: at(trip.deliveryDays + 2),
          },
        });
      }
    }
  }

  // Reconcile the RAS of demo invoices created by an earlier run.
  for (const trip of trips) {
    if (!trip.invoice) continue;
    const invoice = await prisma.invoice.findFirst({ where: { orgId, invoiceNumber: trip.invoice.number } });
    if (!invoice) continue;
    const profile = customers[trip.customer];
    const ras = computeRas({
      customerType: profile.customerType,
      withholdsVat: profile.withholdsVat,
      certificateValidUntil: profile.taxCertificateValidUntil,
      subtotalCents: invoice.subtotalCents,
      taxCents: invoice.taxCents,
      serviceNature: 'transport',
    });
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        customerType: profile.customerType,
        serviceNature: 'transport',
        rasVatRate: ras.rasVatRate,
        rasVatCents: ras.rasVatCents,
        rasIsRate: ras.rasIsRate,
        rasIsCents: ras.rasIsCents,
        netToPayCents: ras.netToPayCents,
        withholdingCents: ras.rasVatCents + ras.rasIsCents,
        vatDeferredCents: ras.rasVatRate > 0 ? invoice.taxCents : 0,
      },
    });
  }

  await runBackfillSteps(prisma, ['financialSummaries', 'invoices']);

  const counts = {
    clients: await prisma.customer.count({ where: { orgId } }),
    transporteurs: await prisma.carrier.count({ where: { orgId } }),
    camions: await prisma.vehicle.count({ where: { orgId } }),
    remorques: await prisma.trailer.count({ where: { orgId } }),
    chauffeurs: await prisma.driver.count({ where: { orgId } }),
    voyages: await prisma.shipment.count({ where: { orgId } }),
    lieux: await prisma.location.count({ where: { orgId } }),
  };
  console.log('Données marocaines prêtes :', counts);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
