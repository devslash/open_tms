import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Info,
  Landmark,
  Network,
  Search,
  Shield,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';

import { useTheme } from '../ThemeProvider';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

interface GlossaryTerm {
  term: string;
  definition: string;
}

interface RoleGuide {
  key: string;
  label: string;
  description: string;
  icon: LucideIcon;
  terms: GlossaryTerm[];
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrateur',
  broker_admin: 'Administrateur courtage',
  dispatcher: 'Exploitation',
  broker_agent: 'Agent courtage',
  finance: 'Finance',
  readonly: 'Lecture seule',
};

const GUIDES: RoleGuide[] = [
  {
    key: 'operations',
    label: 'Exploitation',
    description: 'Vocabulaire quotidien pour planifier, suivre et livrer les voyages.',
    icon: Truck,
    terms: [
      {
        term: 'Voyage',
        definition:
          'Expédition physique d’une marchandise entre un lieu de départ et un lieu d’arrivée. C’est l’unité centrale de suivi : statut, documents, coûts, incidents et preuves de livraison y sont rattachés.',
      },
      {
        term: 'Commande',
        definition:
          'Demande d’un client à transporter une marchandise. Une commande validée peut être affectée à un voyage, ou regroupée avec d’autres avant expédition.',
      },
      {
        term: 'Ligne (lane)',
        definition:
          'Trajet habituel entre deux lieux (origine → destination), avec un transporteur, un tarif et un délai de référence. Elle sert à planifier et à mesurer la performance.',
      },
      {
        term: 'Transporteur',
        definition:
          'Partenaire qui exécute tout ou partie du transport. Il reçoit des demandes de cotation ou des affectations et peut suivre ses voyages via son portail.',
      },
      {
        term: 'Lieu',
        definition:
          'Site physique utilisé dans les voyages : entrepôt, client, plateforme, port ou aéroport. Chaque lieu peut avoir des horaires, des geofences et des règles de cut-off.',
      },
      {
        term: 'Consolidation',
        definition:
          'Regroupement de plusieurs commandes ou voyages dans un même envoi pour réduire les coûts. Le détail de la consolidation suit chaque élément rattaché.',
      },
      {
        term: 'Cut-off',
        definition:
          'Heure limite avant laquelle une opération (départ, remise documentaire, embarquement) doit être terminée. Les cut-offs à risque signalent les échéances proches ou dépassées.',
      },
      {
        term: 'SLA',
        definition:
          'Service Level Agreement : engagement de délai ou de qualité (par exemple livraison sous 48 h). Le tableau SLA compare les engagements aux réalisations.',
      },
      {
        term: 'Retour / RMA',
        definition:
          'Retour de marchandise (Return Merchandise Authorization). Le flux couvre la demande, l’autorisation, la réception, le contrôle et le remboursement éventuel.',
      },
      {
        term: 'Triage / Incident',
        definition:
          'Un incident est un problème signalé (retard, avarie, litige, écart documentaire). Le centre de triage centralise les signaux et permet de les affecter, les suivre et les clôturer.',
      },
      {
        term: 'Décision agent',
        definition:
          'Proposition ou action prise automatiquement par l’assistant IA (par exemple suggérer un transporteur ou signaler une anomalie). Chaque décision est tracée et peut être revue.',
      },
      {
        term: 'Règle automatique',
        definition:
          'Automatisation déclenchée par un événement (création de voyage, changement de statut, seuil de retard…) pour appliquer une action sans intervention manuelle.',
      },
      {
        term: 'Appareil IoT',
        definition:
          'Capteur ou traceur (température, position, humidité) associé à un voyage pour remonter des mesures en temps réel ou différées.',
      },
      {
        term: 'Document / BOL / CMR',
        definition:
          'Documents de transport générés ou téléversés pour le voyage : lettre de voiture (BOL), CMR, bons de livraison, étiquettes ou pièces jointes personnalisées.',
      },
    ],
  },
  {
    key: 'finance',
    label: 'Finance',
    description: 'Termes de facturation, encaissement, marges et rapports financiers.',
    icon: Landmark,
    terms: [
      {
        term: 'Devis',
        definition:
          'Proposition tarifaire envoyée à un client pour un transport. Une fois accepté, le devis peut être converti en voyage ou servir de référence de prix.',
      },
      {
        term: 'Facture de vente',
        definition:
          'Facture adressée au client pour un ou plusieurs voyages. Elle détaille les lignes de facturation, la TVA et le montant restant dû.',
      },
      {
        term: 'Facture d’achat',
        definition:
          'Facture reçue d’un transporteur ou d’un fournisseur pour un service rendu. Elle est rapprochée des coûts prévus du voyage.',
      },
      {
        term: 'Avoir',
        definition:
          'Note de crédit qui annule ou réduit tout ou partie d’une facture (erreur de tarif, remise, litige). Il diminue le solde dû par le client.',
      },
      {
        term: 'Paiement',
        definition:
          'Encaissement reçu d’un client ou décaissement effectué à un fournisseur. Les paiements sont imputés aux factures pour calculer le solde.',
      },
      {
        term: 'Encours client',
        definition:
          'Montant total encore dû par les clients, classé par ancienneté (aging) pour repérer les retards de règlement.',
      },
      {
        term: 'Marge',
        definition:
          'Différence entre le revenu facturé au client et le coût d’achat du transport. Elle peut être analysée par client, transporteur, ligne ou période.',
      },
      {
        term: 'Commission',
        definition:
          'Rémunération variable liée à un apport d’affaires ou à un agent. Elle est calculée sur les voyages éligibles puis validée et suivie comme payable.',
      },
      {
        term: 'Requête / litige',
        definition:
          'Demande ou contestation liée à une facture (montant, justificatif, échéance). Elle est suivie jusqu’à résolution et peut donner lieu à un avoir.',
      },
      {
        term: 'Rapport d’export',
        definition:
          'Export CSV des écritures, factures ou paiements pour la comptabilité ou la direction. Les filtres de période permettent de recouper les totaux.',
      },
    ],
  },
  {
    key: 'admin',
    label: 'Administration',
    description: 'Paramétrage de l’organisation, des accès et des documents.',
    icon: Shield,
    terms: [
      {
        term: 'Organisation',
        definition:
          'Votre entreprise cliente dans l’application. Elle porte le nom du système, le logo, les informations légales de facturation et les paramètres métier.',
      },
      {
        term: 'Rôle et permission',
        definition:
          'Un rôle regroupe un ensemble de permissions (lire, créer, modifier, supprimer). Les permissions déterminent les applications et actions visibles par un utilisateur.',
      },
      {
        term: 'Utilisateur interne',
        definition:
          'Compte d’un collaborateur de l’organisation, avec un rôle interne (administrateur, exploitation, finance, lecture seule).',
      },
      {
        term: 'Utilisateur portail',
        definition:
          'Compte externe rattaché à un client ou à un transporteur, qui accède uniquement au portail correspondant à son entité.',
      },
      {
        term: 'Clé API',
        definition:
          'Jeton d’authentification permettant à un système externe d’appeler l’API sans session utilisateur. Elle peut être révoquée à tout moment.',
      },
      {
        term: 'Webhook',
        definition:
          'Notification HTTP envoyée automatiquement vers une URL externe lorsqu’un événement se produit. Le journal des webhooks permet de vérifier les envois et erreurs.',
      },
      {
        term: 'Modèle d’email / document',
        definition:
          'Gabarit réutilisable pour les messages ou documents générés par la plateforme (confirmation, facture, BOL…). Les variables sont remplacées à l’envoi.',
      },
      {
        term: 'Champ personnalisé',
        definition:
          'Champ supplémentaire défini par l’organisation pour collecter une information propre à son métier (sur un voyage, une commande, un client…).',
      },
      {
        term: 'Type de voyage',
        definition:
          'Catégorie de transport (par exemple aérien, maritime, routier, frigorifique) qui adapte les champs et règles disponibles.',
      },
      {
        term: 'Politique SLA',
        definition:
          'Règle de délai et d’escalade définie pour l’organisation ou pour un client spécifique. Elle pilote les alertes et la conformité SLA.',
      },
      {
        term: 'Thème et marque',
        definition:
          'Personnalisation de l’identité affichée : nom du système, logo, couleurs de l’interface et informations légales imprimées sur les factures.',
      },
      {
        term: 'Licence',
        definition:
          'Droit d’utilisation de l’instance. La page Licence indique l’état de la licence et permet d’activer un code.',
      },
      {
        term: 'Archives',
        definition:
          'Enregistrements archivés (commandes, voyages, transporteurs) conservés hors des listes actives et consultables dans l’onglet Archives.',
      },
    ],
  },
  {
    key: 'quality',
    label: 'Qualité & Triage',
    description: 'Amélioration continue, conformité et traitement des incidents.',
    icon: BadgeCheck,
    terms: [
      {
        term: 'Incident',
        definition:
          'Événement indésirable constaté sur un voyage ou une opération (retard, avarie, température hors plage, document manquant). Il est qualifié par catégorie et gravité.',
      },
      {
        term: 'Signal de triage',
        definition:
          'Signal brut ou alerte remontée par un capteur, un utilisateur ou une règle. Le triage le qualifie pour décider s’il devient un incident à traiter.',
      },
      {
        term: 'Rapport CAPA',
        definition:
          'Corrective and Preventive Action : plan d’action qui traite la cause d’un incident et prévient sa réapparition. Il suit les actions jusqu’à clôture.',
      },
      {
        term: 'Audit GDP',
        definition:
          'Good Distribution Practice : audit interne des procédures de distribution et de conservation. Il s’appuie sur des listes de contrôle et des preuves.',
      },
      {
        term: 'Liste SOP',
        definition:
          'Standard Operating Procedure : liste de contrôle des étapes obligatoires pour une opération standardisée (réception, expédition, contrôle qualité).',
      },
      {
        term: 'Score transporteur',
        definition:
          'Note synthétique d’un transporteur calculée à partir des incidents, retards et conformité. Elle aide à décider des affectations.',
      },
      {
        term: 'Analyse des lignes',
        definition:
          'Comparaison des performances des trajets habituels (délais, incidents, coûts) pour identifier les axes à améliorer.',
      },
      {
        term: 'Efficacité CAPA',
        definition:
          'Mesure de l’impact réel des actions correctives : réduction des récidives et amélioration des indicateurs de qualité.',
      },
    ],
  },
  {
    key: 'integrations',
    label: 'Intégrations',
    description: 'Échanges automatisés avec les systèmes externes.',
    icon: Network,
    terms: [
      {
        term: 'EDI',
        definition:
          'Electronic Data Interchange : échange standardisé de messages (commandes, avis d’expédition, factures) avec un partenaire sans saisie manuelle.',
      },
      {
        term: 'Partenaire EDI',
        definition:
          'Client, transporteur ou prestataire connecté par EDI, avec ses identifiants et le format de messages échangés.',
      },
      {
        term: 'Journal des transactions EDI',
        definition:
          'Historique des messages EDI reçus ou envoyés, avec leur statut et les éventuelles erreurs de traitement.',
      },
      {
        term: 'Import EDI',
        definition:
          'Fonction qui dépose ou charge un fichier EDI pour créer ou mettre à jour des commandes et voyages dans l’application.',
      },
      {
        term: 'Suivi transporteur',
        definition:
          'Connexion à une API de suivi d’un transporteur pour recevoir automatiquement la position et les événements d’un voyage.',
      },
      {
        term: 'Journal des webhooks',
        definition:
          'Liste des appels webhook émis par la plateforme, avec code de réponse et contenu pour diagnostiquer les intégrations.',
      },
    ],
  },
  {
    key: 'portals',
    label: 'Portails',
    description: 'Ce que voient les clients et les transporteurs sur leurs espaces dédiés.',
    icon: Users,
    terms: [
      {
        term: 'Portail client',
        definition:
          'Espace sécurisé où un client consulte ses commandes, voyages, documents et factures, déclare des incidents et demande des retours.',
      },
      {
        term: 'Portail transporteur',
        definition:
          'Espace sécurisé où un transporteur consulte les appels d’offres, soumet ses propositions et suit l’historique de ses missions.',
      },
      {
        term: 'Appel d’offres / tendering',
        definition:
          'Demande envoyée à un ou plusieurs transporteurs pour obtenir un prix ou une capacité sur un voyage. Les réponses sont comparées avant affectation.',
      },
      {
        term: 'Lien de partage de voyage',
        definition:
          'Lien temporaire permettant à un destinataire externe de suivre un voyage (statut, position) sans créer de compte.',
      },
      {
        term: 'Notifications',
        definition:
          'Alertes affichées dans l’application (cloche en haut à droite) pour les événements qui demandent votre attention : incidents, échéances, décisions.',
      },
    ],
  },
];

function defaultGuideFor(roles: string[]): string {
  if (roles.includes('finance')) return 'finance';
  if (roles.includes('admin') || roles.includes('broker_admin')) return 'admin';
  if (roles.includes('dispatcher') || roles.includes('broker_agent')) return 'operations';
  return 'operations';
}

function roleSummary(roles: string[]): string {
  const labels = roles.map(role => ROLE_LABELS[role]).filter(Boolean);
  return labels.length > 0 ? labels.join(', ') : 'Utilisateur';
}

export function TerminologyHelp({ userRoles = [] }: { userRoles?: string[] }) {
  const { systemName } = useTheme();
  const [open, setOpen] = useState(false);
  const [activeGuide, setActiveGuide] = useState(() => defaultGuideFor(userRoles));
  const [query, setQuery] = useState('');

  const currentGuide = GUIDES.find(guide => guide.key === activeGuide) || GUIDES[0];
  const filteredTerms = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return currentGuide.terms;
    return currentGuide.terms.filter(
      item =>
        item.term.toLowerCase().includes(needle) ||
        item.definition.toLowerCase().includes(needle),
    );
  }, [currentGuide, query]);

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (next) {
          setActiveGuide(defaultGuideFor(userRoles));
          setQuery('');
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-transparent text-muted-foreground hover:border-border/60 hover:bg-muted/40 hover:text-foreground"
          aria-label="Ouvrir le guide de terminologie"
          title="Terminologie et aide"
        >
          <Info className="h-4 w-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[88vh] w-[calc(100vw-2rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-border/60 bg-muted/20 p-5 pr-12">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Info className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-lg">Terminologie de l’application</DialogTitle>
              <DialogDescription className="mt-1">
                Comprendre les termes de {systemName} selon votre rôle.
              </DialogDescription>
              <Badge variant="secondary" className="mt-2">
                <Building2 className="mr-1 h-3 w-3" />
                Votre rôle : {roleSummary(userRoles)}
              </Badge>
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <Tabs value={activeGuide} onValueChange={setActiveGuide}>
            <TabsList>
              {GUIDES.map(guide => {
                const Icon = guide.icon;
                return (
                  <TabsTrigger key={guide.key} value={guide.key}>
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{guide.label}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {GUIDES.map(guide => (
              <TabsContent key={guide.key} value={guide.key} className="mt-4 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground">{guide.description}</p>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="search"
                      value={query}
                      onChange={event => setQuery(event.target.value)}
                      placeholder="Rechercher un terme…"
                      className="pl-9"
                      aria-label={`Rechercher dans la terminologie ${guide.label}`}
                    />
                  </div>
                </div>

                {filteredTerms.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
                    Aucun terme ne correspond à « {query.trim()} ».
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {filteredTerms.map(item => (
                      <div
                        key={item.term}
                        className="rounded-xl border border-border/70 bg-card p-3.5 shadow-sm"
                      >
                        <div className="text-sm font-semibold text-foreground">{item.term}</div>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                          {item.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
