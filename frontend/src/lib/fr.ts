// Central French labels and formatters for the Fleetexia UI.
// Every screen must show French labels; raw enum values must never leak
// into cards, badges or titles.

import { SHIPMENT_STATUS_LABELS } from '@open-tms/shared';

export { SHIPMENT_STATUS_LABELS };

export const EMPTY_VALUE = '—';

/* ── Orders ─────────────────────────────────────────── */
export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'En attente de validation',
  verified: 'Disponible',
  assigned: 'Affectée',
  issue: 'À traiter',
  cancelled: 'Annulée',
  archived: 'Archivée',
};

export function orderStatusLabel(status?: string | null): string {
  if (!status) return EMPTY_VALUE;
  return ORDER_STATUS_LABELS[status] ?? status;
}

export const IMPORT_SOURCE_LABELS: Record<string, string> = {
  manual: 'Saisie manuelle',
  csv: 'Import CSV',
  edi: 'EDI',
  api: 'API',
  portal: 'Portail client',
  agent: 'Agent IA',
};

export function importSourceLabelFr(source?: string | null): string {
  if (!source) return EMPTY_VALUE;
  return IMPORT_SOURCE_LABELS[source.toLowerCase()] ?? source;
}

export const DELIVERY_STATUS_LABELS: Record<string, string> = {
  in_transit: 'En transit',
  delivered: 'Livrée',
  exception: 'Exception',
};

export function deliveryStatusLabelFr(status?: string | null): string {
  if (!status) return 'En attente de départ';
  return DELIVERY_STATUS_LABELS[status] ?? status;
}

/* ── Shipments ──────────────────────────────────────── */
export function shipmentStatusLabelFr(status?: string | null): string {
  if (!status) return EMPTY_VALUE;
  return SHIPMENT_STATUS_LABELS[status] ?? status;
}

/* ── Issues / Triage ────────────────────────────────── */
export const ISSUE_STATUS_LABELS: Record<string, string> = {
  open: 'Ouvert',
  new: 'Nouveau',
  acknowledged: 'Pris en compte',
  in_progress: 'En cours',
  resolved: 'Résolu',
  closed: 'Clôturé',
  snoozed: 'En veille',
  cancelled: 'Annulé',
};

export const ISSUE_PRIORITY_LABELS: Record<string, string> = {
  low: 'Basse',
  medium: 'Moyenne',
  high: 'Haute',
  urgent: 'Urgente',
  critical: 'Critique',
};

export const ISSUE_CATEGORY_LABELS: Record<string, string> = {
  exception: 'Exception',
  delay: 'Retard',
  damage: 'Dommage',
  compliance: 'Conformité',
  other: 'Autre',
  cold_chain: 'Chaîne du froid',
  gdp: 'BPD',
  warehouse: 'Entrepôt',
  transport: 'Transport',
  general: 'Général',
};

export const ISSUE_SOURCE_TYPE_LABELS: Record<string, string> = {
  shipment: 'Voyage',
  order: 'Commande',
  carrier: 'Transporteur',
  customer: 'Client',
  lane: 'Ligne',
  location: 'Lieu',
  device: 'Appareil',
  invoice: 'Facture',
  issue: 'Incident',
};

export const ISSUE_TYPE_LABELS: Record<string, string> = {
  delay: 'Retard',
  damage: 'Dommage',
  compliance: 'Conformité',
  exception: 'Exception',
  shortage: 'Manquant',
  temperature: 'Température',
  other: 'Autre',
};

function lookup(map: Record<string, string>, value?: string | null, fallback?: string): string {
  if (!value) return fallback ?? EMPTY_VALUE;
  return map[value] ?? fallback ?? value;
}

export function issueStatusLabelFr(value?: string | null): string {
  return lookup(ISSUE_STATUS_LABELS, value);
}
export function issuePriorityLabelFr(value?: string | null): string {
  return lookup(ISSUE_PRIORITY_LABELS, value);
}
export function issueCategoryLabelFr(value?: string | null): string {
  return lookup(ISSUE_CATEGORY_LABELS, value);
}
export function issueSourceTypeLabelFr(value?: string | null): string {
  return lookup(ISSUE_SOURCE_TYPE_LABELS, value);
}
export function triageStatusLabelFr(value?: string | null): string {
  return lookup(ISSUE_STATUS_LABELS, value);
}
export function triagePriorityLabelFr(value?: string | null): string {
  return lookup(ISSUE_PRIORITY_LABELS, value);
}

/* ── Shared operational labels ──────────────────────── */
export const EQUIPMENT_TYPE_LABELS_FR: Record<string, string> = {
  dryVan: 'Fourgon',
  reefer: 'Frigorifique',
  flatbed: 'Plateau',
  tanker: 'Citerne',
  intermodal: 'Intermodal',
};

export const STOP_PURPOSE_LABELS_FR: Record<string, string> = {
  pickup: 'Chargement',
  dropoff: 'Déchargement',
  fuel: 'Carburant',
  rest: 'Repos',
  customs: 'Douane',
  cross_dock: 'Plateforme de transbordement',
  hub: 'Hub',
  inspection: 'Inspection',
  other: 'Autre',
};

export const COUNTRY_LABELS_FR: Record<string, string> = {
  MA: 'Maroc',
  FR: 'France',
  ES: 'Espagne',
  BE: 'Belgique',
  NL: 'Pays-Bas',
  IT: 'Italie',
  PT: 'Portugal',
  DE: 'Allemagne',
  GB: 'Royaume-Uni',
  SN: 'Sénégal',
  CI: 'Côte d’Ivoire',
  MR: 'Mauritanie',
  TN: 'Tunisie',
  DZ: 'Algérie',
};

export function countryLabelFr(country?: string | null): string {
  if (!country) return EMPTY_VALUE;
  return COUNTRY_LABELS_FR[country.toUpperCase()] ?? country;
}

export const STOP_TYPE_LABELS_FR: Record<string, string> = {
  pickup: 'Chargement',
  drop: 'Déchargement',
  both: 'Chargement et déchargement',
  other: 'Arrêt',
};

export function stopTypeLabelFr(stop: { stopType?: string | null; purpose?: string | null; label?: string | null }): string {
  if (stop.stopType === 'other') {
    const name = stop.label?.trim();
    if (name) return name;
    return (stop.purpose && STOP_PURPOSE_LABELS_FR[stop.purpose]) || 'Arrêt';
  }
  return STOP_TYPE_LABELS_FR[stop.stopType || ''] || 'Déchargement';
}

export const SHIPMENT_EVENT_LABELS_FR: Record<string, string> = {
  created: 'Créé',
  updated: 'Mis à jour',
  status_changed: 'Statut modifié',
  carrier_assigned: 'Transporteur affecté',
  arrives_origin: 'Arrivée à l’origine',
  leaves_origin: 'Départ de l’origine',
  entered_waypoint: 'Arrivée au point d’étape',
  exited_waypoint: 'Point d’étape terminé',
  enters_destination: 'Arrivée à destination',
  journey_checkpoint: 'Point de contrôle du trajet',
  delivered: 'Livré',
  exception: 'Exception',
  archived: 'Archivé',
  unarchived: 'Désarchivé',
  deleted: 'Supprimé',
  globalLocation: 'Mise à jour de position',
  siteLocation: 'Mise à jour de site',
  onSite: 'Arrivé sur site',
  zoneChange: 'Changement de zone',
  firmware: 'Événement micrologiciel',
  securitySwitch: 'Commutateur de sécurité',
  charging: 'État de charge',
  sterilisation: 'Stérilisation',
  missing: 'Appareil manquant',
  tamper: 'Effraction détectée',
  dataDownload: 'Téléchargement de données',
  coldChain: 'Événement chaîne du froid',
  temperature: 'Relevé de température',
  temperatureNormal: 'Température normale',
  light: 'Relevé de luminosité',
  lightInTransit: 'Lumière détectée en transit',
  impact: 'Choc détecté',
  drop: 'Chute détectée',
  tip: 'Basculement détecté',
  shocked: 'Secousse détectée',
  tilted: 'Inclinaison détectée',
  battery: 'Relevé de batterie',
  batteryLow: 'Batterie faible',
  report: 'Rapport de l’appareil',
};

export function shipmentEventLabelFr(type?: string | null): string {
  if (!type) return 'Événement';
  return SHIPMENT_EVENT_LABELS_FR[type] ?? type.replace(/_/g, ' ');
}

export const DEVICE_STATUS_LABELS: Record<string, string> = {
  active: 'Actif',
  inactive: 'Inactif',
  retired: 'Retiré',
};

export function deviceStatusLabelFr(status?: string | null): string {
  if (!status) return EMPTY_VALUE;
  return DEVICE_STATUS_LABELS[status] ?? status;
}

export const SNOOZE_OPTIONS = [
  { value: '1_hour', label: '1 heure' },
  { value: '4_hours', label: '4 heures' },
  { value: '1_day', label: '1 jour' },
  { value: '3_days', label: '3 jours' },
  { value: '1_week', label: '1 semaine' },
];

export const SLA_STATUS_LABELS: Record<string, string> = {
  ok: 'Conforme',
  on_track: 'Conforme',
  within: 'Conforme',
  met: 'Respecté',
  warning: 'Alerte',
  at_risk: 'À risque',
  breached: 'Dépassé',
  missed: 'Dépassé',
  paused: 'En pause',
};

export function slaStatusLabelFr(status?: string | null): string {
  if (!status) return EMPTY_VALUE;
  return SLA_STATUS_LABELS[status] ?? 'Inconnu';
}

export const CAPA_STATUS_LABELS: Record<string, string> = {
  draft: 'Brouillon',
  open: 'Ouverte',
  pending: 'En attente',
  in_progress: 'En cours',
  in_review: 'En revue',
  effective: 'Efficace',
  completed: 'Clôturée',
  closed: 'Clôturée',
  overdue: 'En retard',
  cancelled: 'Annulée',
};

export function capaStatusLabelFr(status?: string | null): string {
  if (!status) return EMPTY_VALUE;
  return CAPA_STATUS_LABELS[status] ?? status;
}

/* ── Date / money formatters ────────────────────────── */
export function fmtDateFr(value?: string | null): string {
  if (!value) return EMPTY_VALUE;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('fr-FR');
}

export function fmtDateShortFr(value?: string | null): string {
  if (!value) return EMPTY_VALUE;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export function fmtDateTimeFr(value?: string | null): string {
  if (!value) return EMPTY_VALUE;
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
}

export function fmtMoneyFr(cents: number | null | undefined, currency?: string | null): string {
  const amount = ((cents ?? 0) / 100).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency ? `${amount} ${currency}` : amount;
}

export function timeAgoFr(value?: string | null): string {
  if (!value) return EMPTY_VALUE;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const diffSec = Math.max(0, Math.round((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return 'à l’instant';
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `il y a ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `il y a ${days} j`;
  return fmtDateFr(value);
}

/** Accords simple "N élément(s)" sans laisser fuiter d'anglais. */
export function pluralFr(count: number, singular: string, plural?: string): string {
  return `${count} ${count > 1 ? (plural ?? `${singular}s`) : singular}`;
}
