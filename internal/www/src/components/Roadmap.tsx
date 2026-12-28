const completed = [
  'Gestion des commandes & import CSV',
  'Cycle de vie des expéditions & suivi',
  'Gestion clients, transporteurs & lanes',
  'EDI 850, 856, 204, 990, 214, 997',
  'Hub partenaires commerciaux',
  'Appels d\'offres transporteurs (broadcast & cascade)',
  'Portail transporteur avec soumission d\'offres',
  'Surveillance chaîne du froid & conformité',
  'Architecture CQRS orientée événements',
  'Télémétrie IoT GPS & capteurs',
  'Surveillance ETA (TomTom/HERE/Valhalla)',
  'Centre de tri & gestion des exceptions',
  'Modèles de documents & génération PDF',
  'Champs personnalisés avec versioning',
  'Personnalisation de marque (white-label)',
  'Notifications e-mail & in-app',
  'Rapports CAPA',
  'Réconciliation des scans cargo',
  'SSO OAuth (Google/Microsoft)',
  'Frais & moteur de tarification',
  'Devis avec suivi des révisions',
  'Facturation client (AR)',
  'Factures transporteur & audit de fret (AP)',
  'Requêtes financières & avoirs',
  'Tarification LTL par classe',
  'Transactions EDI financières 210, 810, 820',
  'Vieillissement AR & rapports financiers',
  'Exports CSV pour la comptabilité',
  'Types de palettes & planificateur de palettisation',
  'Moniteur de risque de coupure avec auto-tri',
  'Retours / RMA avec étiquettes transporteur & revue remboursement',
  'Portail client + espace développeur (clés API, webhooks signés, EDI)',
  'EDI 180 (demande de retour) & cycle retour complet',
  'Suivi des unités de manutention (palettes/colis)',
]

const inProgress = [
  'Routage par paliers (fallback, timeout, score)',
  'Exécution de chaînes d\'actions des agents',
  'Consolidation & cross-docking',
  'Planification des rendez-vous de quai',
  'Améliorations reporting & analytique',
]

const planned = [
  'Rapprochement bancaire & facturation électronique',
  'Application mobile conducteur',
  'Prédiction ETA par apprentissage automatique',
  'Portail self-service client avancé',
  'Passerelle d\'intégration EDI cloud',
  'Moteur d\'optimisation des tournées',
  'Empreinte carbone & reporting ESG',
]

function StatusDot({ status }: { status: 'done' | 'active' | 'planned' }) {
  const colors = {
    done: 'bg-green-400',
    active: 'bg-primary-400 animate-pulse',
    planned: 'bg-surface-600',
  }
  return <div className={`h-2 w-2 rounded-full flex-shrink-0 mt-1.5 ${colors[status]}`} />
}

export default function Roadmap() {
  return (
    <section id="roadmap" className="relative py-32 gradient-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-20">
          <p className="text-sm font-semibold text-primary-400 tracking-wide uppercase mb-4">Feuille de route</p>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight mb-6">
            Déjà solide.
            <br />
            <span className="text-surface-400">Et ça ne fait que commencer.</span>
          </h2>
          <p className="text-lg text-surface-400 leading-relaxed">
            Fleetexia évolue en continu avec des fonctionnalités concrètes pour les opérations de transport.
            Voici ce qui est livré, en cours et à venir.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Completed */}
          <div className="glass-card rounded-2xl p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="h-3 w-3 rounded-full bg-green-400" />
              <h3 className="text-lg font-semibold text-white">Livré</h3>
              <span className="text-xs text-surface-500 ml-auto">{completed.length} fonctionnalités</span>
            </div>
            <ul className="space-y-3">
              {completed.map(item => (
                <li key={item} className="flex items-start gap-3">
                  <StatusDot status="done" />
                  <span className="text-sm text-surface-300">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* In Progress */}
          <div className="glass-card rounded-2xl p-8 ring-1 ring-primary-500/20">
            <div className="flex items-center gap-3 mb-6">
              <div className="h-3 w-3 rounded-full bg-primary-400 animate-pulse" />
              <h3 className="text-lg font-semibold text-white">En cours</h3>
              <span className="text-xs text-surface-500 ml-auto">{inProgress.length} fonctionnalités</span>
            </div>
            <ul className="space-y-3">
              {inProgress.map(item => (
                <li key={item} className="flex items-start gap-3">
                  <StatusDot status="active" />
                  <span className="text-sm text-surface-300">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Planned */}
          <div className="glass-card rounded-2xl p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="h-3 w-3 rounded-full bg-surface-600" />
              <h3 className="text-lg font-semibold text-white">Planifié</h3>
              <span className="text-xs text-surface-500 ml-auto">{planned.length} fonctionnalités</span>
            </div>
            <ul className="space-y-3">
              {planned.map(item => (
                <li key={item} className="flex items-start gap-3">
                  <StatusDot status="planned" />
                  <span className="text-sm text-surface-400">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

      </div>
    </section>
  )
}
