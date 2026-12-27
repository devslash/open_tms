const features = [
  {
    title: 'Agent de tri IA',
    description: 'Tri automatique des exceptions par IA. L\'agent analyse les anomalies d\'expédition, les dépassements SLA et les incidents cargo, puis crée ou escalade les dossiers avec un raisonnement complet journalisé pour la conformité.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z" />
      </svg>
    ),
    highlight: true,
  },
  {
    title: 'Moteur de règles d\'automatisation',
    description: 'Règles déterministes When/Given/Then promues à partir de décisions IA validées. Zéro coût LLM, exécution instantanée, ordonnancement par priorité avec sémantique first-match.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
    highlight: true,
  },
  {
    title: 'Compétences et chaînes d\'agents',
    description: 'Actions composables enchaînées avec branchements conditionnels. CréerDossier, EnvoyerEmail, AppelerWebhook et plus. Gère plus de 85 % des exceptions de transport de façon autonome.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M11.42 15.17l-5.1-3.06a.75.75 0 010-1.28l5.1-3.06a2.25 2.25 0 012.16 0l5.1 3.06a.75.75 0 010 1.28l-5.1 3.06a2.25 2.25 0 01-2.16 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.32 9.87L4.08 11.2a.75.75 0 000 1.28l5.1 3.06a2.25 2.25 0 002.16 0l5.1-3.06a.75.75 0 000-1.28l-2.24-1.34" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.32 13.87l-2.24 1.34a.75.75 0 000 1.28l5.1 3.06a2.25 2.25 0 002.16 0l5.1-3.06a.75.75 0 000-1.28l-2.24-1.34" />
      </svg>
    ),
    highlight: true,
  },
  {
    title: 'Centre de tri et gestion des exceptions',
    description: 'Centre de commandement pour les exceptions d\'expédition. Tableau Kanban avec priorité, assignation et escalade. SLA de réponse, logique de repli, découverte des schémas d\'échec.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
      </svg>
    ),
  },
  {
    title: 'Gestion des commandes',
    description: 'Cycle de vie complet des commandes, de la création à la livraison. Import CSV en masse, import d\'adresses, conversion en expédition en un clic, suivi des coûts, calcul du taux de remplissage et champs personnalisés.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
      </svg>
    ),
  },
  {
    title: 'Opérations d\'expédition',
    description: 'Suivi complet du cycle de vie de la création à la livraison. Support multi-arrêts, dispatch, gestion des transporteurs, réconciliation des scans cargo et optimisation des itinéraires.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
      </svg>
    ),
  },
  {
    title: 'Intégration API transporteurs',
    description: 'Suivi automatique des expéditions via les API FedEx, UPS et DHL. Authentification OAuth 2.0 et clé API, webhooks signés, polling adaptatif, codes de statut normalisés et confirmation de livraison automatique.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m9.86-3.06a4.5 4.5 0 00-1.242-7.244l-4.5-4.5a4.5 4.5 0 00-6.364 6.364L4.34 8.374" />
      </svg>
    ),
  },
  {
    title: 'Appels d\'offres transporteurs',
    description: 'Diffusez des appels d\'offres en broadcast ou en cascade. Les transporteurs soumissionnent via un portail dédié. Notation, délai d\'expiration et attribution automatique du meilleur tarif.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    title: 'Intégration EDI',
    description: 'Support X12 complet : 850, 856, 204, 990, 214, 997, 210, 810, 820, 180. Hub partenaires commerciaux avec mapping de champs, règles de validation et suivi des transactions.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
      </svg>
    ),
  },
  {
    title: 'Conformité chaîne du froid',
    description: 'Surveillance de température avec limites configurables par expédition. Détection des excursions, enregistrement FDA 21 CFR Part 11, et quarantaine/libération automatique des lots.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-2.133-1A3.75 3.75 0 0012 18z" />
      </svg>
    ),
  },
  {
    title: 'Suivi IoT et ETA',
    description: 'Ingestion de télémétrie en temps réel : GPS, température, humidité. Suivi ETA adaptatif avec détection de retards, analyse de dérive de route et alertes de géorepérage.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.348 14.651a3.75 3.75 0 010-5.303m5.304 0a3.75 3.75 0 010 5.303m-7.425 2.122a6.75 6.75 0 010-9.546m9.546 0a6.75 6.75 0 010 9.546M5.106 18.894c-3.808-3.808-3.808-9.98 0-13.789m13.788 0c3.808 3.808 3.808 9.981 0 13.79M12 12h.008v.007H12V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
      </svg>
    ),
  },
  {
    title: 'Portail client et espace développeur',
    description: 'Portail dédié pour vos clients : suivi de commandes, factures, litiges et retours. Espace développeur avec clés API, webhooks signés et intégration EDI en self-service.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" />
      </svg>
    ),
  },
  {
    title: 'Opérations financières',
    description: 'Cycle AR/AP complet : devis, tarification, frais, factures client, factures transporteur et audit de fret en trois parties. Notation LTL, vieillissement AR, notes de crédit et export CSV comptable.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" />
      </svg>
    ),
  },
  {
    title: 'Retours et RMA',
    description: 'Gestion des retours avec workflow d\'approbation, étiquettes transporteur, inspection à réception, revue de remboursement et traçabilité complète du cycle retour.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
      </svg>
    ),
  },
  {
    title: 'Planification palettes et chargement',
    description: 'Types de palettes, planificateur de palettisation, suivi au niveau palette/colis, scan codes-barres et détection des erreurs de dépôt. Contrôle du risque de coupure avec auto-tri.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
      </svg>
    ),
  },
];

export default function Features() {
  return (
    <section id="features" className="relative py-32 gradient-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section header */}
        <div className="max-w-3xl mb-20">
          <p className="text-sm font-semibold text-primary-400 tracking-wide uppercase mb-4">Fonctionnalités</p>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight mb-6">
            Tout ce qu&apos;il faut pour gérer
            <br />
            <span className="text-surface-400">une opération logistique moderne.</span>
          </h2>
          <p className="text-lg text-surface-400 leading-relaxed">
            De la prise de commande à la preuve de livraison, Fleetexia couvre l&apos;ensemble du cycle de vie du transport
            avec des outils conçus pour les opérations réelles.
          </p>
        </div>

        {/* Feature grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature) => (
            <div
              key={feature.title}
              className={`glass-card rounded-2xl p-8 feature-card ${
                feature.highlight ? 'ring-1 ring-primary-500/20 bg-primary-500/[0.03]' : ''
              }`}
            >
              <div className={`inline-flex items-center justify-center w-12 h-12 rounded-xl mb-5 ${
                feature.highlight
                  ? 'bg-primary-500/20 text-primary-400'
                  : 'bg-surface-800 text-surface-300'
              }`}>
                {feature.icon}
              </div>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-lg font-semibold text-white">{feature.title}</h3>
                {feature.highlight && (
                  <span className="rounded-full bg-primary-500/20 px-2 py-0.5 text-[10px] font-semibold text-primary-300 uppercase tracking-wider">IA</span>
                )}
              </div>
              <p className="text-sm text-surface-400 leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
