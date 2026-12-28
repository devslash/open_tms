/**
 * Demo dataset for Fleetexia: Morocco and Europe only.
 *
 * What a prospect sees on a fresh demo instance:
 *   - 5 clients (Maroc and Europe), with customer portal accounts
 *   - the client's own fleet (trucks, trailers, drivers) and 4 subcontracted carriers
 *   - 14 places (Maroc, France, Espagne), including Kénitra -> Tanger Med -> Europe
 *   - 17 trips, each with one linked order, stops, events and tracking points
 *       8 complete (3 still to invoice, 1 partly paid, 1 paid, 3 invoiced), 5 in progress, 2 ready, 2 draft
 *   - invoicing cases: EUR/MAD, converted EUR->MAD invoice, actual leg KM, and a mixed-currency guard case
 *   - 3 active incidents: carrier insurance, hazmat check before departure, customs delay
 *
 * Used by comprehensive-seed.ts (npm -w backend run seed) and by the dev route
 * POST /api/v1/seed, so both produce the same data. Named rows are reused when present and
 * trips are skipped when their reference exists. Wipe first for a clean demo.
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { computeRas } from '@open-tms/shared';
import { createHmac, randomBytes } from 'crypto';
import { runBackfillSteps } from '../backfill-read-models.js';

const DAY = 86400000;
const now = new Date();
const at = (offsetDays: number, hour = 9) => {
  const d = new Date(now.getTime() + offsetDays * DAY);
  d.setHours(hour, 0, 0, 0);
  return d;
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = createHmac('sha256', salt).update(password).digest('hex');
  return `${salt}:${hash}`;
}

const PORTAL_PASSWORD = 'Portal123!';
const CARRIER_PASSWORD = 'Carrier123!';

// ─── Places ─────────────────────────────────────────────────────────────────

interface PlaceSeed {
  key: string;
  name: string;
  city: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
  type: string;
}

const PLACES: PlaceSeed[] = [
  { key: 'casa-port', name: 'Port de Casablanca', city: 'Casablanca', state: 'Casablanca-Settat', country: 'MA', lat: 33.5731, lng: -7.5898, type: 'port' },
  { key: 'tanger-med', name: 'Tanger Med', city: 'Tanger', state: 'Tanger-Tétouan-Al Hoceïma', country: 'MA', lat: 35.885, lng: -5.501, type: 'port' },
  { key: 'kenitra', name: 'Plateforme Kénitra', city: 'Kénitra', state: 'Rabat-Salé-Kénitra', country: 'MA', lat: 34.261, lng: -6.5802, type: 'warehouse' },
  { key: 'rabat', name: 'Dépôt Rabat', city: 'Rabat', state: 'Rabat-Salé-Kénitra', country: 'MA', lat: 34.0209, lng: -6.8416, type: 'distribution_centre' },
  { key: 'fes', name: 'Plateforme Fès', city: 'Fès', state: 'Fès-Meknès', country: 'MA', lat: 34.0331, lng: -5.0003, type: 'warehouse' },
  { key: 'marrakech', name: 'Hub Marrakech', city: 'Marrakech', state: 'Marrakech-Safi', country: 'MA', lat: 31.6295, lng: -7.9811, type: 'cross_dock' },
  { key: 'agadir', name: "Port d'Agadir", city: 'Agadir', state: 'Souss-Massa', country: 'MA', lat: 30.4278, lng: -9.5981, type: 'port' },
  { key: 'laayoune', name: 'Base Laâyoune', city: 'Laâyoune', state: 'Laâyoune-Sakia El Hamra', country: 'MA', lat: 27.1536, lng: -13.2033, type: 'terminal' },
  { key: 'marseille', name: 'Port de Marseille', city: 'Marseille', state: 'Provence-Alpes-Côte d’Azur', country: 'FR', lat: 43.2965, lng: 5.3698, type: 'port' },
  { key: 'lyon', name: 'Entrepôt Lyon', city: 'Lyon', state: 'Auvergne-Rhône-Alpes', country: 'FR', lat: 45.764, lng: 4.8357, type: 'warehouse' },
  { key: 'paris', name: 'Hub Paris', city: 'Paris', state: 'Île-de-France', country: 'FR', lat: 48.8566, lng: 2.3522, type: 'cross_dock' },
  { key: 'algeciras', name: "Port d'Algésiras", city: 'Algésiras', state: 'Andalousie', country: 'ES', lat: 36.1408, lng: -5.4562, type: 'port' },
  { key: 'madrid', name: 'Entrepôt Madrid', city: 'Madrid', state: 'Madrid', country: 'ES', lat: 40.4168, lng: -3.7038, type: 'warehouse' },
  { key: 'barcelone', name: 'Port de Barcelone', city: 'Barcelone', state: 'Catalogne', country: 'ES', lat: 41.3497, lng: 2.1665, type: 'port' },
];

// ─── Clients ────────────────────────────────────────────────────────────────

interface ClientSeed {
  key: string;
  name: string;
  email: string;
  currency: 'MAD' | 'EUR';
  country: string;
  type: string;
  withholds: boolean;
  certDays: number | null;
  annualRevenueMad: number;
  portalSlug: string;
}

const CLIENTS: ClientSeed[] = [
  { key: 'atlas', name: 'Atlas Distribution SARL', email: 'facturation@atlas-dist.ma', currency: 'MAD', country: 'MA', type: 'company', withholds: false, certDays: null, annualRevenueMad: 120_000_000, portalSlug: 'atlas-dist' },
  { key: 'fresh', name: 'Maroc Fresh Export', email: 'compta@marocfresh.ma', currency: 'EUR', country: 'MA', type: 'company', withholds: true, certDays: 180, annualRevenueMad: 700_000_000, portalSlug: 'marocfresh' },
  { key: 'sahara', name: 'Sahara Mining SA', email: 'finance@sahara-mining.ma', currency: 'MAD', country: 'MA', type: 'factory', withholds: true, certDays: null, annualRevenueMad: 900_000_000, portalSlug: 'sahara-mining' },
  { key: 'medina', name: 'Medina Retail Group', email: 'achats@medina-retail.ma', currency: 'MAD', country: 'MA', type: 'company', withholds: true, certDays: 60, annualRevenueMad: 650_000_000, portalSlug: 'medina-retail' },
  { key: 'euromed', name: 'Euromed Import', email: 'billing@euromed.fr', currency: 'EUR', country: 'FR', type: 'company', withholds: false, certDays: null, annualRevenueMad: 80_000_000, portalSlug: 'euromed' },
];

// ─── Carriers (subcontracted) ───────────────────────────────────────────────

interface CarrierSeed {
  key: string;
  name: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  tier: string;
  insuranceVerified: boolean;
  portalSlug: string;
  timezone: string;
}

const CARRIERS: CarrierSeed[] = [
  { key: 'trans-atlas', name: 'Trans Atlas Maroc', city: 'Casablanca', country: 'MA', email: 'ops@transatlas.ma', phone: '+212 522 45 12 30', tier: 'tier1', insuranceVerified: true, portalSlug: 'transatlas', timezone: 'Africa/Casablanca' },
  { key: 'sahara-log', name: 'Sahara Logistics', city: 'Laâyoune', country: 'MA', email: 'dispatch@saharalog.ma', phone: '+212 528 89 44 10', tier: 'tier2', insuranceVerified: true, portalSlug: 'saharalog', timezone: 'Africa/Casablanca' },
  { key: 'med-transit', name: 'Méditerranée Transit', city: 'Tanger', country: 'MA', email: 'exploitation@medtransit.ma', phone: '+212 539 34 77 20', tier: 'tier1', insuranceVerified: false, portalSlug: 'medtransit', timezone: 'Africa/Casablanca' },
  { key: 'eurolines', name: 'Eurolines Cargo', city: 'Lyon', country: 'FR', email: 'planning@eurolines-cargo.fr', phone: '+33 4 72 10 20 30', tier: 'tier1', insuranceVerified: true, portalSlug: 'eurolines', timezone: 'Europe/Paris' },
];

// ─── Own fleet ──────────────────────────────────────────────────────────────

const VEHICLES = [
  { plate: '45213-A-6', type: 'Tracteur routier', capacityKg: 24000 },
  { plate: '33890-D-6', type: 'Frigorifique', capacityKg: 18000 },
  { plate: '78412-B-1', type: 'Porteur', capacityKg: 12000 },
  { plate: '56102-E-11', type: 'Citerne', capacityKg: 20000 },
  { plate: '12987-C-2', type: 'Tracteur routier', capacityKg: 24000 },
];

const TRAILERS = [
  { plate: 'R-12045-A-6', type: 'frigo', capacityKg: 24000 },
  { plate: 'R-7832-B-1', type: 'plateau', capacityKg: 20000 },
  { plate: 'R-5510-C-2', type: 'citerne', capacityKg: 22000 },
  { plate: 'R-3098-D-6', type: 'fourgon', capacityKg: 18000 },
];

const DRIVERS = [
  { name: 'Youssef El Amrani', phone: '+212 661 23 45 67' },
  { name: 'Fatima Zahra Idrissi', phone: '+212 662 78 90 12' },
  { name: 'Mohamed Benali', phone: '+212 663 45 67 89' },
  { name: 'Ahmed Ould Cheikh', phone: '+212 664 11 22 33' },
];

const PALLET_TYPES = [
  { code: 'EUR1', name: 'Euro Pallet (EUR 1)', description: 'Standard European pallet, ISPM-15 heat-treated', lengthMm: 1200, widthMm: 800, heightMm: 144, tareWeightGrams: 25000, maxLoadGrams: 1500000, maxStackHeightMm: 2200, material: 'wood', isoCertified: true },
  { code: 'PLASTIC_HYG', name: 'Plastic Hygienic Pallet', description: 'Food / pharma grade, washable', lengthMm: 1200, widthMm: 1000, heightMm: 150, tareWeightGrams: 22000, maxLoadGrams: 1000000, maxStackHeightMm: 2100, material: 'plastic', isoCertified: false },
];

const ISSUE_LABELS = [
  { name: 'cold-chain', color: '#0EA5E9' },
  { name: 'hazmat', color: '#F97316' },
  { name: 'vip-customer', color: '#A855F7' },
  { name: 'delay', color: '#EAB308' },
  { name: 'damage', color: '#EF4444' },
  { name: 'compliance', color: '#10B981' },
  { name: 'route-deviation', color: '#6366F1' },
];

// ─── Trips ──────────────────────────────────────────────────────────────────

type TripStatus = 'draft' | 'ready' | 'in_progress' | 'complete';

interface TripSeed {
  ref: string;
  status: TripStatus;
  client: string;
  /** 'own' = the client's own fleet; a carrier key; or null when not yet assigned. */
  carrier: string | null;
  origin: string;
  customs?: string;
  destination: string;
  pickupDays: number;
  deliveryDays: number;
  serviceLevel: 'FTL' | 'LTL';
  temperature?: 'refrigerated';
  hazmat?: boolean;
  cargo: { sku: string; description: string; quantity: number; weightKg: number; unitPriceCents: number; pallets: number; palletCode: string };
  vehicle?: string;
  trailer?: string;
  driver?: string;
  travelExpensesCents?: number;
  /** Fractions of the route (origin -> customs -> destination) where tracking points were recorded. */
  tracking?: number[];
  customsArrived?: boolean;
  hasException?: boolean;
  lateDelivery?: boolean;
  charges?: { description: string; amountCents: number; currency?: 'MAD' | 'EUR' }[];
  /** Actual odometer distance, in km, for each leg after the origin (pickup->..., ...->destination). */
  legDistancesKm?: number[];
  invoice?: { number: string; paidCents: number | 'full'; currency?: 'MAD' | 'EUR'; exchangeRate?: number };
}

const TRIPS: TripSeed[] = [
  // Terminés
  { ref: 'MA-2026-1001', status: 'complete', client: 'fresh', carrier: 'own', origin: 'casa-port', customs: 'tanger-med', destination: 'marseille',
    pickupDays: -10, deliveryDays: -6, serviceLevel: 'FTL', temperature: 'refrigerated', travelExpensesCents: 450000,
    cargo: { sku: 'FX-ORANGE-60', description: 'Oranges Maroc calibre 60/70 (caisses 15 kg)', quantity: 1200, weightKg: 18000, unitPriceCents: 4500, pallets: 12, palletCode: 'EUR1' },
    vehicle: '12987-C-2', trailer: 'R-12045-A-6', driver: 'Ahmed Ould Cheikh', tracking: [0.3, 0.6, 0.9], legDistancesKm: [340, 1870],
    charges: [{ description: 'Ligne Casablanca - Marseille', amountCents: 1200000 }, { description: 'Surcharge carburant', amountCents: 150000 }],
    invoice: { number: 'FAC-2026-0001', paidCents: 800000, currency: 'MAD', exchangeRate: 10.7 } },
  { ref: 'MA-2026-1002', status: 'complete', client: 'euromed', carrier: 'eurolines', origin: 'marseille', customs: 'algeciras', destination: 'casa-port',
    pickupDays: -12, deliveryDays: -8, serviceLevel: 'FTL', tracking: [0.35, 0.7], legDistancesKm: [1200, 960],
    cargo: { sku: 'EM-PIECES-AUTO', description: 'Pièces détachées automobiles', quantity: 800, weightKg: 9600, unitPriceCents: 2500, pallets: 8, palletCode: 'EUR1' },
    charges: [{ description: 'Transport Marseille - Casablanca', amountCents: 950000 }, { description: 'Frais de douane', amountCents: 80000 }],
    invoice: { number: 'FAC-2026-0002', paidCents: 0 } },
  { ref: 'MA-2026-1003', status: 'complete', client: 'medina', carrier: 'trans-atlas', origin: 'marrakech', customs: 'tanger-med', destination: 'madrid',
    pickupDays: -9, deliveryDays: -5, serviceLevel: 'FTL', lateDelivery: true, tracking: [0.3, 0.65], legDistancesKm: [580, 980],
    cargo: { sku: 'MR-TEXTILE-PAP', description: 'Textile prêt-à-porter (cartons)', quantity: 900, weightKg: 7200, unitPriceCents: 3800, pallets: 14, palletCode: 'EUR1' },
    charges: [{ description: 'Ligne Marrakech - Madrid', amountCents: 2400000 }],
    invoice: { number: 'FAC-2026-0003', paidCents: 0 } },
  { ref: 'MA-2026-1004', status: 'complete', client: 'atlas', carrier: 'own', origin: 'fes', destination: 'rabat',
    pickupDays: -7, deliveryDays: -6, serviceLevel: 'LTL', temperature: 'refrigerated', vehicle: '33890-D-6', trailer: 'R-3098-D-6', driver: 'Fatima Zahra Idrissi',
    cargo: { sku: 'AT-YAOURT-1KG', description: 'Yaourts nature 1 kg (carton de 12)', quantity: 480, weightKg: 5760, unitPriceCents: 650, pallets: 8, palletCode: 'PLASTIC_HYG' },
    travelExpensesCents: 120000, tracking: [0.5], legDistancesKm: [195],
    charges: [{ description: 'Ligne Fès - Rabat', amountCents: 380000 }] },
  { ref: 'MA-2026-1005', status: 'complete', client: 'sahara', carrier: 'sahara-log', origin: 'laayoune', destination: 'casa-port',
    pickupDays: -6, deliveryDays: -3, serviceLevel: 'FTL', tracking: [0.4, 0.75],
    cargo: { sku: 'SM-PHOSPHATE-65', description: 'Phosphate (engrais), sacs de 50 kg', quantity: 1000, weightKg: 50000, unitPriceCents: 1600, pallets: 20, palletCode: 'EUR1' },
    charges: [{ description: 'Ligne Laâyoune - Casablanca', amountCents: 1650000 }, { description: 'Surcharge gasoil', amountCents: 90000 }],
    invoice: { number: 'FAC-2026-0004', paidCents: 'full' } },
  { ref: 'MA-2026-1006', status: 'complete', client: 'euromed', carrier: 'eurolines', origin: 'lyon', destination: 'paris',
    pickupDays: -5, deliveryDays: -3, serviceLevel: 'LTL', tracking: [0.5], legDistancesKm: [465],
    cargo: { sku: 'EM-VINS-75', description: 'Vins et spiritueux (cartons)', quantity: 600, weightKg: 4500, unitPriceCents: 1900, pallets: 6, palletCode: 'EUR1' },
    charges: [{ description: 'Ligne Lyon - Paris', amountCents: 210000 }, { description: 'Frais d’attente', amountCents: 3500 }] },

  // En cours
  { ref: 'MA-2026-1007', status: 'in_progress', client: 'fresh', carrier: 'own', origin: 'kenitra', customs: 'tanger-med', destination: 'marseille',
    pickupDays: -1, deliveryDays: 4, serviceLevel: 'FTL', temperature: 'refrigerated', customsArrived: true, tracking: [0.2, 0.45], legDistancesKm: [200, 1890],
    cargo: { sku: 'FX-FRAISE-500', description: 'Fraises fraîches (barquettes 500 g)', quantity: 2400, weightKg: 12000, unitPriceCents: 2200, pallets: 10, palletCode: 'PLASTIC_HYG' },
    vehicle: '45213-A-6', trailer: 'R-12045-A-6', driver: 'Youssef El Amrani', travelExpensesCents: 320000 },
  { ref: 'MA-2026-1008', status: 'in_progress', client: 'sahara', carrier: 'trans-atlas', origin: 'casa-port', customs: 'tanger-med', destination: 'barcelone',
    pickupDays: -2, deliveryDays: 3, serviceLevel: 'FTL', customsArrived: true, hasException: true, tracking: [0.2, 0.4],
    cargo: { sku: 'SM-FERTI-NPK', description: 'Engrais NPK 15-15-15 (big bags)', quantity: 600, weightKg: 36000, unitPriceCents: 1400, pallets: 18, palletCode: 'EUR1' } },
  { ref: 'MA-2026-1009', status: 'in_progress', client: 'atlas', carrier: 'own', origin: 'marrakech', destination: 'casa-port',
    pickupDays: -3, deliveryDays: 1, serviceLevel: 'LTL', tracking: [0.4, 0.7],
    cargo: { sku: 'AT-EAU-151', description: 'Eau minérale 1,5 L (palettes)', quantity: 1500, weightKg: 2250, unitPriceCents: 300, pallets: 16, palletCode: 'EUR1' },
    vehicle: '78412-B-1', trailer: 'R-7832-B-1', driver: 'Mohamed Benali' },
  { ref: 'MA-2026-1010', status: 'in_progress', client: 'medina', carrier: 'eurolines', origin: 'madrid', customs: 'algeciras', destination: 'marrakech',
    pickupDays: -4, deliveryDays: 2, serviceLevel: 'FTL', tracking: [0.5],
    cargo: { sku: 'MR-ELEC-LAVE', description: 'Électroménager (lave-linge, réfrigérateurs)', quantity: 180, weightKg: 9000, unitPriceCents: 42000, pallets: 12, palletCode: 'EUR1' } },
  { ref: 'MA-2026-1011', status: 'in_progress', client: 'fresh', carrier: 'own', origin: 'agadir', customs: 'tanger-med', destination: 'paris',
    pickupDays: -1, deliveryDays: 6, serviceLevel: 'FTL', tracking: [0.3],
    cargo: { sku: 'FX-TOMATE-4KG', description: 'Conserves de tomates 4 kg (cartons)', quantity: 700, weightKg: 11200, unitPriceCents: 1800, pallets: 14, palletCode: 'EUR1' },
    vehicle: '12987-C-2', trailer: 'R-3098-D-6', driver: 'Fatima Zahra Idrissi' },

  // Autres : prêts (ready) et brouillons (draft)
  { ref: 'MA-2026-1012', status: 'ready', client: 'sahara', carrier: 'sahara-log', origin: 'laayoune', destination: 'casa-port',
    pickupDays: 1, deliveryDays: 4, serviceLevel: 'FTL',
    cargo: { sku: 'SM-CIMENT-CEM2', description: 'Ciment CEM II en sacs 50 kg', quantity: 1000, weightKg: 50000, unitPriceCents: 900, pallets: 20, palletCode: 'EUR1' } },
  { ref: 'MA-2026-1013', status: 'draft', client: 'atlas', carrier: null, origin: 'kenitra', destination: 'rabat',
    pickupDays: 2, deliveryDays: 3, serviceLevel: 'LTL',
    cargo: { sku: 'AT-BUREAU-A4', description: 'Matériel de bureau (cartons)', quantity: 300, weightKg: 2400, unitPriceCents: 1500, pallets: 6, palletCode: 'EUR1' } },
  { ref: 'MA-2026-1014', status: 'ready', client: 'medina', carrier: 'med-transit', origin: 'marrakech', destination: 'agadir',
    pickupDays: 1, deliveryDays: 3, serviceLevel: 'FTL', hazmat: true,
    cargo: { sku: 'MR-PEINTURE-UN1263', description: 'Peintures et solvants UN1263 (classe 3)', quantity: 320, weightKg: 6400, unitPriceCents: 2600, pallets: 8, palletCode: 'EUR1' } },
  { ref: 'MA-2026-1015', status: 'draft', client: 'euromed', carrier: null, origin: 'lyon', destination: 'marseille',
    pickupDays: 5, deliveryDays: 7, serviceLevel: 'LTL',
    cargo: { sku: 'EM-COSMET-50', description: 'Cosmétiques (cartons)', quantity: 500, weightKg: 3000, unitPriceCents: 2100, pallets: 9, palletCode: 'EUR1' } },

  // Combinaisons de facturation : conversion EUR->MAD, devises mixtes à refuser, facture MAD prête
  { ref: 'MA-2026-1016', status: 'complete', client: 'fresh', carrier: 'eurolines', origin: 'agadir', customs: 'tanger-med', destination: 'barcelone',
    pickupDays: -8, deliveryDays: -4, serviceLevel: 'FTL', tracking: [0.25, 0.55], legDistancesKm: [980, 1350],
    cargo: { sku: 'FX-AGRUMES-20', description: 'Agrumes conditionnés (palettes)', quantity: 1100, weightKg: 16500, unitPriceCents: 3900, pallets: 11, palletCode: 'EUR1' },
    charges: [{ description: 'Transport Agadir - Barcelone', amountCents: 185000 }, { description: 'Frais douane export', amountCents: 12000 }],
    invoice: { number: 'FAC-2026-0005', paidCents: 0, currency: 'MAD', exchangeRate: 10.7 } },
  { ref: 'MA-2026-1017', status: 'complete', client: 'euromed', carrier: 'eurolines', origin: 'paris', destination: 'lyon',
    pickupDays: -2, deliveryDays: -1, serviceLevel: 'LTL', legDistancesKm: [465],
    cargo: { sku: 'EM-MIX-001', description: 'Cosmétiques et accessoires (cartons)', quantity: 200, weightKg: 1800, unitPriceCents: 3200, pallets: 4, palletCode: 'EUR1' },
    charges: [
      { description: 'Ligne Paris - Lyon', amountCents: 18000, currency: 'EUR' },
      { description: 'Supplément carburant (à corriger: devise mixte)', amountCents: 2500, currency: 'MAD' },
    ] },
];

/** Carrier cost of each completed trip: subcontracting, or fuel and tolls for the own fleet. */
const TRIP_COSTS: Record<string, { description: string; amountCents: number }> = {
  'MA-2026-1001': { description: 'Frais de route (carburant, péages)', amountCents: 450000 },
  'MA-2026-1002': { description: 'Sous-traitance Eurolines Cargo', amountCents: 760000 },
  'MA-2026-1003': { description: 'Sous-traitance Trans Atlas Maroc', amountCents: 1900000 },
  'MA-2026-1004': { description: 'Frais de route (carburant, péages)', amountCents: 120000 },
  'MA-2026-1005': { description: 'Sous-traitance Sahara Logistics', amountCents: 1350000 },
  'MA-2026-1006': { description: 'Sous-traitance Eurolines Cargo', amountCents: 160000 },
};

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Point at `fraction` (0..1) along the polyline, by straight-line progress between its points. */
function pointAlong(points: { lat: number; lng: number }[], fraction: number) {
  const segments = points.slice(1).map((p, i) => Math.hypot(p.lat - points[i].lat, p.lng - points[i].lng));
  const total = segments.reduce((sum, s) => sum + s, 0);
  let remaining = fraction * total;
  for (let i = 0; i < segments.length; i++) {
    if (remaining <= segments[i] || i === segments.length - 1) {
      const t = segments[i] === 0 ? 0 : Math.min(1, remaining / segments[i]);
      return {
        lat: Number((points[i].lat + (points[i + 1].lat - points[i].lat) * t).toFixed(4)),
        lng: Number((points[i].lng + (points[i + 1].lng - points[i].lng) * t).toFixed(4)),
      };
    }
    remaining -= segments[i];
  }
  const last = points[points.length - 1];
  return { lat: last.lat, lng: last.lng };
}

export interface DemoDatasetCounts {
  clients: number;
  carriers: number;
  places: number;
  vehicles: number;
  trailers: number;
  drivers: number;
  orders: number;
  shipments: number;
  shipmentsByStatus: Record<TripStatus, number>;
  invoices: number;
  issues: number;
}

// ─── Dataset ────────────────────────────────────────────────────────────────

export async function seedMoroccanDemoDataset(prisma: PrismaClient, orgId: string): Promise<DemoDatasetCounts> {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });

  // ── Shipment types and pallet types (reused when present) ──────────────
  const shipmentTypeDefs = [
    { key: 'standard', name: 'Standard', icon: 'local_shipping', color: '#6366F1', description: 'Fret sec général.', defaults: {} },
    { key: 'refrigerated', name: 'Réfrigéré', icon: 'ac_unit', color: '#3b82f6', description: 'Chaîne du froid 2-8 °C.', defaults: { temperatureControlled: true, tempMode: 'refrigerated' } },
    { key: 'hazmat', name: 'Matières dangereuses', icon: 'warning', color: '#ef4444', description: 'Matières dangereuses (ADR).', defaults: { hazmat: true } },
  ];
  const shipmentTypes: Record<string, { id: string }> = {};
  for (const d of shipmentTypeDefs) {
    const existing = await prisma.shipmentType.findFirst({ where: { orgId, name: d.name } });
    shipmentTypes[d.key] = existing ?? await prisma.shipmentType.create({
      data: { orgId, name: d.name, icon: d.icon, color: d.color, description: d.description, defaults: d.defaults, requiredFields: [], isBuiltIn: true },
    });
  }

  const palletTypes: Record<string, { id: string }> = {};
  for (const p of PALLET_TYPES) {
    const existing = await prisma.packagingType.findFirst({ where: { orgId, code: p.code } });
    palletTypes[p.code] = existing ?? await prisma.packagingType.create({ data: { ...p, orgId } });
  }

  for (const l of ISSUE_LABELS) {
    const existing = await prisma.issueLabel.findFirst({ where: { orgId, name: l.name } });
    if (!existing) await prisma.issueLabel.create({ data: { ...l, orgId } });
  }

  // ── Places ──────────────────────────────────────────────────────────────
  const places: Record<string, { id: string; country: string; name: string; lat: number; lng: number }> = {};
  for (const p of PLACES) {
    const existing = await prisma.location.findFirst({ where: { orgId, name: p.name } });
    const row = existing ?? await prisma.location.create({
      data: {
        orgId,
        name: p.name,
        address1: `${p.name}, zone logistique`,
        city: p.city,
        state: p.state,
        country: p.country,
        lat: p.lat,
        lng: p.lng,
        locationType: p.type,
      },
    });
    places[p.key] = { id: row.id, country: p.country, name: p.name, lat: p.lat, lng: p.lng };
  }

  // ── Clients and their portal accounts ───────────────────────────────────
  const clients: Record<string, { id: string; name: string; currency: 'MAD' | 'EUR'; customerType: string; withholdsVat: boolean; taxCertificateValidUntil: Date | null }> = {};
  for (const c of CLIENTS) {
    const profile = {
      customerType: c.type,
      withholdsVat: c.withholds,
      taxCertificateValidUntil: c.certDays != null ? at(c.certDays) : null,
      annualRevenueMad: c.annualRevenueMad,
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
    clients[c.key] = { id: row.id, name: row.name, currency: c.currency, customerType: c.type, withholdsVat: c.withholds, taxCertificateValidUntil: profile.taxCertificateValidUntil };

    for (const role of ['admin', 'viewer'] as const) {
      const email = `${role}@${c.portalSlug}.demo`;
      const portalExists = await prisma.customerUser.findFirst({ where: { email } });
      if (!portalExists) {
        await prisma.customerUser.create({
          data: {
            customerId: row.id,
            email,
            passwordHash: hashPassword(PORTAL_PASSWORD),
            name: role === 'admin' ? 'Portail administrateur' : 'Portail lecture seule',
            role,
          },
        });
      }
    }
  }

  // ── Carriers: own company, then subcontracted carriers ───────────────────
  const ownCarrier = await (async () => {
    const existing = await prisma.carrier.findFirst({ where: { orgId, name: org.name } });
    return existing
      ? prisma.carrier.update({ where: { id: existing.id }, data: { isOwnCompany: true, country: 'MA' } })
      : prisma.carrier.create({ data: { orgId, name: org.name, city: 'Casablanca', country: 'MA', isOwnCompany: true } });
  })();

  const carriers: Record<string, { id: string; name: string }> = { own: ownCarrier };
  for (const c of CARRIERS) {
    const existing = await prisma.carrier.findFirst({ where: { orgId, name: c.name } });
    const row = existing ?? await prisma.carrier.create({
      data: {
        orgId,
        name: c.name,
        city: c.city,
        country: c.country,
        contactEmail: c.email,
        contactPhone: c.phone,
        validationTier: c.tier,
        insuranceDocReceived: true,
        insuranceVerified: c.insuranceVerified,
      },
    });
    carriers[c.key] = row;

    for (const role of ['dispatcher', 'admin'] as const) {
      const email = `${role === 'dispatcher' ? 'dispatch' : 'admin'}@${c.portalSlug}.demo`;
      const portalExists = await prisma.carrierUser.findFirst({ where: { email } });
      if (!portalExists) {
        await prisma.carrierUser.create({
          data: {
            carrierId: row.id,
            email,
            passwordHash: hashPassword(CARRIER_PASSWORD),
            name: role === 'dispatcher' ? `${c.name} - Exploitation` : `${c.name} - Administration`,
            role,
          },
        });
      }
    }

    for (let dow = 1; dow <= 5; dow++) {
      await prisma.carrierCutoff.create({
        data: { orgId, carrierId: row.id, dayOfWeek: dow, cutoffLocalTime: '16:00', timezone: c.timezone, active: true },
      });
    }
  }

  // ── Fleet ───────────────────────────────────────────────────────────────
  const vehicles: Record<string, { id: string }> = {};
  for (const v of VEHICLES) {
    vehicles[v.plate] = await prisma.vehicle.upsert({
      where: { orgId_plate: { orgId, plate: v.plate } },
      update: { carrierId: ownCarrier.id },
      create: { orgId, carrierId: ownCarrier.id, plate: v.plate, type: v.type, capacityKg: v.capacityKg },
    });
  }

  const trailers: Record<string, { id: string }> = {};
  for (const t of TRAILERS) {
    trailers[t.plate] = await prisma.trailer.upsert({
      where: { orgId_plate: { orgId, plate: t.plate } },
      update: { carrierId: ownCarrier.id },
      create: { orgId, carrierId: ownCarrier.id, plate: t.plate, type: t.type, capacityKg: t.capacityKg },
    });
  }

  const drivers: Record<string, { id: string }> = {};
  for (const d of DRIVERS) {
    const existing = await prisma.driver.findFirst({ where: { orgId, name: d.name } });
    drivers[d.name] = existing
      ? await prisma.driver.update({ where: { id: existing.id }, data: { carrierId: ownCarrier.id } })
      : await prisma.driver.create({ data: { orgId, carrierId: ownCarrier.id, name: d.name, phone: d.phone } });
  }

  for (const name of ['Afriquia Carburants', 'Total Maroc', 'Garage Atlas Pneus']) {
    const existing = await prisma.supplier.findFirst({ where: { orgId, name } });
    if (!existing) await prisma.supplier.create({ data: { orgId, name } });
  }

  const documents = [
    { plate: '45213-A-6', type: 'carte_autorisation', expiresAt: at(240) },
    { plate: '45213-A-6', type: 'visite_technique', expiresAt: at(60) },
    { plate: '45213-A-6', type: 'assurance', expiresAt: at(22) },
    { plate: '33890-D-6', type: 'visite_technique', expiresAt: at(35) },
  ];
  for (const d of documents) {
    const existing = await prisma.vehicleDocument.findFirst({ where: { orgId, type: d.type, vehicleId: vehicles[d.plate].id } });
    if (!existing) {
      await prisma.vehicleDocument.create({ data: { orgId, type: d.type, expiresAt: d.expiresAt, vehicleId: vehicles[d.plate].id } });
    }
  }

  // ── Trips: order, shipment, stops, load, events, tracking, financials ────
  const createdShipments: Record<string, { id: string; orderId: string }> = {};
  const byStatus: Record<TripStatus, number> = { draft: 0, ready: 0, in_progress: 0, complete: 0 };

  for (const trip of TRIPS) {
    byStatus[trip.status]++;
    const existing = await prisma.shipment.findFirst({ where: { orgId, reference: trip.ref } });
    if (existing) {
      const order = await prisma.orderShipment.findFirst({ where: { shipmentId: existing.id } });
      createdShipments[trip.ref] = { id: existing.id, orderId: order?.orderId ?? '' };
      continue;
    }

    const client = clients[trip.client];
    const origin = places[trip.origin];
    const destination = places[trip.destination];
    const customs = trip.customs ? places[trip.customs] : null;
    const currency = client.currency;
    const carrier = trip.carrier ? carriers[trip.carrier] : null;
    const orderNumber = `ORD-${trip.ref.replace('MA-', '')}`;

    const createdDays = Math.min(trip.pickupDays, 0) - 2;
    const started = trip.status === 'in_progress' || trip.status === 'complete';
    const deliveredDays = trip.lateDelivery ? trip.deliveryDays + 1 : trip.deliveryDays;

    const order = await prisma.order.create({
      data: {
        orgId,
        orderNumber,
        poNumber: `PO-${trip.client.toUpperCase()}-${trip.ref.slice(-4)}`,
        status: 'assigned',
        importSource: 'manual',
        customerId: client.id,
        originId: origin.id,
        destinationId: destination.id,
        originValidated: true,
        destinationValidated: true,
        orderDate: at(createdDays),
        requestedPickupDate: at(trip.pickupDays),
        requestedDeliveryDate: at(trip.deliveryDays),
        serviceLevel: trip.serviceLevel,
        temperatureControl: trip.temperature ?? 'ambient',
        requiresHazmat: trip.hazmat ?? false,
        deliveryStatus: trip.status === 'complete' ? 'delivered' : trip.status === 'in_progress' ? 'in_transit' : null,
        deliveredAt: trip.status === 'complete' ? at(deliveredDays, 15) : null,
        specialInstructions: trip.hazmat ? 'Plaques ADR obligatoires. Chauffeur certifié matières dangereuses.'
          : trip.temperature === 'refrigerated' ? 'Maintenir 2-8 °C. Relevé de température requis.'
          : null,
      },
    });

    const line = trip.cargo;
    await prisma.orderLineItem.create({
      data: {
        orderId: order.id,
        sku: line.sku,
        description: line.description,
        quantity: line.quantity,
        weight: line.weightKg,
        weightUnit: 'kg',
        length: 120,
        width: 80,
        height: 144,
        dimUnit: 'cm',
        hazmat: trip.hazmat ?? false,
        temperature: trip.temperature ?? 'ambient',
        unitPriceCents: line.unitPriceCents,
        totalPriceCents: line.unitPriceCents * line.quantity,
        priceCurrency: currency,
      },
    });

    for (let u = 1; u <= line.pallets; u++) {
      await prisma.trackableUnit.create({
        data: {
          orderId: order.id,
          identifier: `${orderNumber}-P${String(u).padStart(2, '0')}`,
          unitType: 'pallet',
          sequenceNumber: u,
          barcode: `9${randomBytes(6).toString('hex').toUpperCase()}`,
          packagingTypeId: palletTypes[line.palletCode]?.id ?? null,
          condition: 'good',
        },
      });
    }

    const shipmentTypeKey = trip.hazmat ? 'hazmat' : trip.temperature === 'refrigerated' ? 'refrigerated' : 'standard';
    const shipment = await prisma.shipment.create({
      data: {
        orgId,
        reference: trip.ref,
        status: trip.status,
        hasException: trip.hasException ?? false,
        shipmentTypeId: shipmentTypes[shipmentTypeKey].id,
        serviceLevel: trip.serviceLevel,
        pickupDate: at(trip.pickupDays),
        deliveryDate: at(trip.deliveryDays),
        customerId: client.id,
        originId: origin.id,
        destinationId: destination.id,
        carrierId: carrier?.id ?? null,
        proNumber: `MA-PRO-${trip.ref.slice(-4)}`,
        cmrNumber: `CMR-${trip.ref.slice(-4)}`,
        currency,
        travelExpensesCents: trip.travelExpensesCents ?? 0,
        items: { totalWeight: line.weightKg, totalPallets: line.pallets },
      },
    });

    await prisma.orderShipment.create({ data: { orderId: order.id, shipmentId: shipment.id } });

    const completedPickup = trip.status !== 'draft' && trip.status !== 'ready';
    await prisma.shipmentStop.create({
      data: {
        shipmentId: shipment.id,
        locationId: origin.id,
        sequenceNumber: 1,
        stopType: 'pickup',
        status: completedPickup ? 'completed' : 'pending',
        estimatedArrival: at(trip.pickupDays),
        actualArrival: completedPickup ? at(trip.pickupDays, 8) : null,
        actualDeparture: completedPickup ? at(trip.pickupDays, 9) : null,
        geofenceEnabled: true,
        geofenceRadius: 250,
        instructions: 'Présenter-vous au bureau de quai avec la lettre de voiture (CMR).',
      },
    });
    if (customs) {
      const customsStatus = trip.status === 'complete' ? 'completed' : trip.customsArrived ? 'arrived' : 'pending';
      await prisma.shipmentStop.create({
        data: {
          shipmentId: shipment.id,
          locationId: customs.id,
          sequenceNumber: 2,
          stopType: 'other',
          purpose: 'customs',
          label: 'Douane export',
          status: customsStatus,
          estimatedArrival: at(trip.pickupDays + 1),
          actualArrival: customsStatus === 'pending' ? null : at(trip.pickupDays + 1, 10),
          geofenceEnabled: true,
          geofenceRadius: 500,
        },
      });
    }
    const delivery = await prisma.shipmentStop.create({
      data: {
        shipmentId: shipment.id,
        locationId: destination.id,
        sequenceNumber: customs ? 3 : 2,
        stopType: 'delivery',
        status: trip.status === 'complete' ? 'completed' : 'pending',
        estimatedArrival: at(trip.deliveryDays),
        actualArrival: trip.status === 'complete' ? at(deliveredDays, 15) : null,
        actualDeparture: trip.status === 'complete' ? at(deliveredDays, 15) : null,
        geofenceEnabled: true,
        geofenceRadius: 250,
        instructions: 'Appeler 30 min avant l’arrivée. Signature obligatoire.',
        signatureUrl: trip.status === 'complete' ? 'demo-signature.png' : null,
      },
    });
    await prisma.order.update({ where: { id: order.id }, data: { deliveryStopId: delivery.id } });

    if (trip.legDistancesKm?.length) {
      const orderedStops = await prisma.shipmentStop.findMany({
        where: { shipmentId: shipment.id },
        orderBy: { sequenceNumber: 'asc' },
        select: { id: true, sequenceNumber: true },
      });
      for (const [index, distanceKm] of trip.legDistancesKm.entries()) {
        const stop = orderedStops[index + 1];
        if (stop && Number.isInteger(distanceKm) && distanceKm >= 0) {
          await prisma.shipmentStop.update({ where: { id: stop.id }, data: { distanceKmFromPrevious: distanceKm } });
        }
      }
    }

    if (trip.vehicle && trip.driver) {
      await prisma.load.create({
        data: {
          shipmentId: shipment.id,
          vehicleId: vehicles[trip.vehicle].id,
          trailerId: trip.trailer ? trailers[trip.trailer].id : null,
          driverId: drivers[trip.driver].id,
          assignedAt: at(createdDays + 1),
        },
      });
    }

    const events: { days: number; type: string; description: string }[] = [
      { days: createdDays, type: 'status_change', description: 'Voyage créé' },
    ];
    if (trip.status === 'ready') events.push({ days: createdDays + 1, type: 'status_change', description: 'Voyage prêt à partir' });
    if (started) {
      events.push({ days: createdDays + 1, type: 'status_change', description: 'Voyage confirmé' });
      events.push({ days: trip.pickupDays, type: 'picked_up', description: `Chargement à ${origin.name}` });
      events.push({ days: trip.pickupDays, type: 'departed', description: `Départ vers ${customs ? customs.name : destination.name}` });
    }
    if (customs && started) events.push({ days: trip.pickupDays + 1, type: 'stop_arrived', description: `Arrivée ${customs.name} - formalités douane` });
    if (trip.hasException) events.push({ days: trip.pickupDays + 1, type: 'exception', description: 'Retard au contrôle douanier : documents en attente de validation' });
    if (trip.status === 'complete') events.push({ days: deliveredDays, type: 'delivered', description: `Livraison à ${destination.name}` });
    for (const e of events) {
      await prisma.shipmentEvent.create({
        data: { shipmentId: shipment.id, eventType: e.type, description: e.description, source: 'system', eventTime: at(e.days, 10) },
      });
    }

    if (trip.tracking && started) {
      const route = customs ? [origin, customs, destination] : [origin, destination];
      for (const [index, fraction] of trip.tracking.entries()) {
        const point = pointAlong(route, fraction);
        await prisma.shipmentJourneyCheckpoint.create({
          data: {
            shipmentId: shipment.id,
            orgId,
            checkpointIndex: index + 1,
            lat: point.lat,
            lng: point.lng,
            distanceAlongRouteMeters: Math.round(fraction * 1_000_000),
            fractionComplete: fraction,
            eventTime: at(trip.pickupDays + index + 1, 12),
          },
        });
      }
      const last = pointAlong(route, trip.tracking[trip.tracking.length - 1]);
      await prisma.shipmentReadModel.updateMany({
        where: { id: shipment.id },
        data: { currentLat: last.lat, currentLng: last.lng, lastLocationAt: at(trip.pickupDays + 1, 12) },
      });
    }

    const cost = TRIP_COSTS[trip.ref];
    if (cost) {
      await prisma.charge.create({
        data: {
          orgId,
          shipmentId: shipment.id,
          chargeType: 'linehaul',
          chargeCategory: 'cost',
          description: cost.description,
          amountCents: cost.amountCents,
          currency,
          status: 'invoiced',
        },
      });
    }

    if (trip.charges) {
      let subtotal = 0;
      for (const c of trip.charges) {
        const chargeCurrency = c.currency ?? currency;
        subtotal += c.amountCents;
        await prisma.charge.create({
          data: {
            orgId,
            shipmentId: shipment.id,
            chargeType: 'linehaul',
            chargeCategory: 'revenue',
            description: c.description,
            amountCents: c.amountCents,
            currency: chargeCurrency,
            status: trip.invoice ? 'invoiced' : 'approved',
          },
        });
      }

      if (trip.invoice) {
        const sourceCurrency = currency;
        const invoiceCurrency = trip.invoice.currency ?? sourceCurrency;
        const exchangeRate = invoiceCurrency === sourceCurrency ? null : (trip.invoice.exchangeRate ?? null);
        const convert = (cents: number) => (exchangeRate ? Math.round(cents * exchangeRate) : cents);
        const sourceSubtotalCents = subtotal;
        const subtotalConverted = convert(sourceSubtotalCents);
        const taxRate = 20;
        const taxCents = Math.round((subtotalConverted * taxRate) / 100);
        const totalCents = subtotalConverted + taxCents;
        const paidCents = trip.invoice.paidCents === 'full' ? totalCents : trip.invoice.paidCents;
        const ras = computeRas({
          customerType: client.customerType,
          withholdsVat: client.withholdsVat,
          certificateValidUntil: client.taxCertificateValidUntil,
          subtotalCents: subtotalConverted,
          taxCents,
          serviceNature: 'transport',
        });

        const stopRows = await prisma.shipmentStop.findMany({
          where: { shipmentId: shipment.id },
          include: { location: true },
          orderBy: { sequenceNumber: 'asc' },
        });
        const transportSnapshot = [{
          shipmentReference: shipment.reference,
          proNumber: shipment.proNumber,
          tractorPlate: trip.vehicle ?? null,
          trailerPlate: trip.trailer ?? null,
          segments: stopRows.slice(1).map((stop: any, index: number) => ({
            date: (stop.actualArrival || stop.estimatedArrival || (index === stopRows.length - 2 ? shipment.deliveryDate : null))?.toISOString?.() ?? null,
            from: [stopRows[index].location?.name, stopRows[index].location?.city, stopRows[index].location?.country].filter(Boolean).join(', '),
            to: [stop.location?.name, stop.location?.city, stop.location?.country].filter(Boolean).join(', '),
            distanceKm: stop.distanceKmFromPrevious ?? null,
          })),
        }];

        const invoice = await prisma.invoice.create({
          data: {
            orgId,
            invoiceNumber: trip.invoice.number,
            customerId: client.id,
            status: paidCents === 0 ? 'sent' : paidCents >= totalCents ? 'paid' : 'partial_paid',
            subtotalCents: subtotalConverted,
            sourceSubtotalCents,
            sourceCurrency,
            transportSnapshot: transportSnapshot as any,
            taxCents,
            taxRate,
            exchangeRate,
            customerType: client.customerType,
            serviceNature: 'transport',
            rasVatRate: ras.rasVatRate,
            rasVatCents: ras.rasVatCents,
            rasIsRate: ras.rasIsRate,
            rasIsCents: ras.rasIsCents,
            netToPayCents: ras.netToPayCents,
            vatDeferredCents: ras.rasVatRate > 0 ? taxCents : 0,
            withholdingCents: ras.rasVatCents + ras.rasIsCents,
            totalCents,
            paidCents,
            balanceCents: totalCents - paidCents,
            currency: invoiceCurrency,
            issueDate: at(deliveredDays),
            dueDate: at(deliveredDays + 30),
          },
        });
        await prisma.invoiceLineItem.createMany({
          data: trip.charges.map((charge) => ({
            invoiceId: invoice.id,
            shipmentId: shipment.id,
            chargeType: 'linehaul',
            description: charge.description,
            quantity: 1,
            unitPriceCents: convert(charge.amountCents),
            totalCents: convert(charge.amountCents),
            currency: invoiceCurrency,
            sourceAmountCents: charge.amountCents,
          })),
        });
        await prisma.shipment.update({ where: { id: shipment.id }, data: { invoiceId: invoice.id } });
        if (paidCents > 0) {
          await prisma.payment.create({
            data: {
              orgId,
              invoiceId: invoice.id,
              amountCents: paidCents,
              currency: invoiceCurrency,
              paymentMethod: 'wire',
              referenceNumber: `VIR-${trip.ref.slice(-4)}`,
              receivedDate: at(deliveredDays + 2),
            },
          });
        }
      }
    }

    createdShipments[trip.ref] = { id: shipment.id, orderId: order.id };
  }

  // ── Incidents ───────────────────────────────────────────────────────────
  // Comments and read models of issues removed by an earlier reset are not cascaded; clear them so
  // the dashboard only counts the incidents created below. The read model is rebuilt just after.
  const currentIssueIds = (await prisma.issue.findMany({ where: { orgId }, select: { id: true } })).map((i) => i.id);
  await prisma.comment.deleteMany({ where: { orgId, entityType: 'issue', entityId: { notIn: currentIssueIds } } });
  await prisma.issueReadModel.deleteMany({ where: { orgId } });
  const labels = await prisma.issueLabel.findMany({ where: { orgId } });
  const labelByName = Object.fromEntries(labels.map((l) => [l.name, l]));
  const dispatcher = await prisma.user.findFirst({ where: { organizationId: orgId, email: 'dispatch@meridian-tms.demo' } });

  const ensureIssue = async (args: { data: Prisma.IssueUncheckedCreateInput }) => {
    const existing = await prisma.issue.findFirst({ where: { orgId, title: args.data.title } });
    return existing ?? (await prisma.issue.create(args));
  };

  const medTransit = carriers['med-transit'];
  const insuranceIssue = await ensureIssue({
    data: {
      orgId,
      title: 'Assurance transporteur à vérifier : Méditerranée Transit',
      description: 'L’attestation d’assurance RC transport n’est pas encore vérifiée. Ne pas affecter de voyage à ce transporteur tant que le document n’est pas validé.',
      status: 'open',
      priority: 'high',
      category: 'compliance',
      sourceEntityType: 'carrier',
      sourceEntityId: medTransit.id,
    },
  });

  const hazmatTrip = createdShipments['MA-2026-1014'];
  const hazmatIssue = await ensureIssue({
    data: {
      orgId,
      title: 'Contrôle ADR avant départ : ORD-1014',
      description: 'Le chargement contient du UN1263 (classe 3). Le chauffeur doit confirmer le placardage avant le départ.',
      status: 'open',
      priority: 'critical',
      category: 'compliance',
      sourceEntityType: 'order',
      sourceEntityId: hazmatTrip.orderId,
      assigneeId: dispatcher?.id ?? null,
    },
  });

  const customsTrip = createdShipments['MA-2026-1008'];
  const delayIssue = await ensureIssue({
    data: {
      orgId,
      title: 'Retard douane Tanger Med : MA-2026-1008',
      description: 'Les documents d’export ne sont pas validés au poste douanier. Délai estimé : 6 heures. Relancer le transitaire.',
      status: 'in_progress',
      priority: 'high',
      category: 'delay',
      sourceEntityType: 'shipment',
      sourceEntityId: customsTrip.id,
      assigneeId: dispatcher?.id ?? null,
      assigneeName: dispatcher ? `${dispatcher.firstName} ${dispatcher.lastName}` : null,
    },
  });

  for (const [issue, labelNames] of [
    [insuranceIssue, ['compliance']],
    [hazmatIssue, ['hazmat', 'compliance']],
    [delayIssue, ['delay']],
  ] as const) {
    for (const name of labelNames) {
      const label = labelByName[name];
      const assigned = await prisma.issueLabelAssignment.findFirst({ where: { issueId: issue.id, labelId: label?.id } });
      if (label && !assigned) {
        await prisma.issueLabelAssignment.create({ data: { issueId: issue.id, labelId: label.id } });
      }
    }
  }

  const delayComment = await prisma.comment.findFirst({ where: { orgId, entityType: 'issue', entityId: delayIssue.id } });
  if (!delayComment) {
    await prisma.comment.create({
      data: {
        orgId,
        entityType: 'issue',
        entityId: delayIssue.id,
        authorName: 'Agent de triage',
        authorType: 'agent',
        body: 'Classé en retard / priorité haute. Client informé du délai. Suivi de la température maintenu.',
      },
    });
  }

  await runBackfillSteps(prisma, ['customers', 'carriers', 'lanes', 'shipments', 'orders', 'issues', 'financialSummaries', 'invoices']);

  return {
    clients: CLIENTS.length,
    carriers: CARRIERS.length + 1,
    places: PLACES.length,
    vehicles: VEHICLES.length,
    trailers: TRAILERS.length,
    drivers: DRIVERS.length,
    orders: TRIPS.length,
    shipments: TRIPS.length,
    shipmentsByStatus: byStatus,
    invoices: await prisma.invoice.count({ where: { orgId } }),
    issues: 3,
  };
}
