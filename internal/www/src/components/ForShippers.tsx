export default function ForShippers() {
  const capabilities = [
    {
      title: 'De la commande à la livraison',
      description: 'Importez les commandes par CSV, EDI 850, API REST ou saisie manuelle. Convertissez en expéditions avec appariement de lane et routage multi-arrêts.',
    },
    {
      title: 'Visibilité en temps réel',
      description: 'Suivi GPS avec mises à jour de statut par géorepérage. La surveillance ETA détecte les retards avant qu\'ils ne deviennent des problèmes.',
    },
    {
      title: 'Gestion des exceptions',
      description: 'Détection automatique des anomalies avec le centre de tri. Workflow type Kanban avec escalade par priorité et rapports CAPA pour l\'analyse des causes racines.',
    },
    {
      title: 'Prêt pour la conformité',
      description: 'Journalisation chaîne du froid CFR 21 Part 11, pistes d\'audit immuables et rapports de conformité générés automatiquement. Conçu pour la pharma et l\'agroalimentaire.',
    },
    {
      title: 'Gestion des transporteurs',
      description: 'Appels d\'offres en broadcast ou cascade. Comparez les offres, suivez la performance des transporteurs et gérez les contrats tarifaires par lane.',
    },
    {
      title: 'Opérations financières',
      description: 'Facturation automatique à la livraison, audit de fret transporteur en trois parties, devis avec suivi des révisions et export CSV pour la comptabilité.',
    },
    {
      title: 'Portail client & retours',
      description: 'Offrez à vos clients un portail dédié pour suivre leurs commandes, consulter leurs factures, ouvrir des litiges et gérer les retours/RMA en toute autonomie.',
    },
    {
      title: 'Intégrations & EDI',
      description: 'Connectez FedEx, UPS, DHL et vos partenaires EDI. Webhooks signés, clés API et suivi des transactions pour une intégration fiable avec votre écosystème.',
    },
  ];

  return (
    <section id="shippers" className="relative py-32 gradient-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-20">
          <p className="text-sm font-semibold text-primary-400 tracking-wide uppercase mb-4">Pour les expéditeurs &amp; 3PL</p>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight mb-6">
            Contrôle opérationnel.
            <br />
            <span className="text-surface-400">De la commande au règlement.</span>
          </h2>
          <p className="text-lg text-surface-400 leading-relaxed">
            Que vous gériez une flotte privée, coordonniez des transporteurs tiers ou exploitiez une activité 3PL,
            Fleetexia vous donne la visibilité et le contrôle pour livrer à chaque fois.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {capabilities.map((cap, index) => (
            <div key={cap.title} className="relative">
              <div className="text-5xl font-bold text-white/[0.04] mb-4 font-mono">
                {String(index + 1).padStart(2, '0')}
              </div>
              <h3 className="text-lg font-semibold text-white mb-3">{cap.title}</h3>
              <p className="text-sm text-surface-400 leading-relaxed">{cap.description}</p>
            </div>
          ))}
        </div>

        {/* Integration callout */}
        <div className="mt-20 glass-card rounded-2xl p-8 lg:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            <div>
              <h3 className="text-2xl font-bold text-white mb-4">
                Conçu pour l&apos;intégration
              </h3>
              <p className="text-surface-400 leading-relaxed mb-6">
                Fleetexia s&apos;intègre à votre écosystème. EDI pour les partenaires commerciaux, API REST pour vos systèmes,
                webhooks signés pour les événements, et un espace développeur pour vos clients.
              </p>
              <div className="flex flex-wrap gap-3">
                {['API REST', 'X12 EDI', 'Webhooks', 'CSV Import/Export', 'IoT / GPS', 'SMTP'].map(tag => (
                  <span key={tag} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-surface-300">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: 'Transactions EDI', value: '10+' },
                { label: 'Modèles de données', value: '87+' },
                { label: 'Événements de domaine', value: '66+' },
                { label: 'Endpoints API', value: '50+' },
              ].map(stat => (
                <div key={stat.label} className="text-center p-6 rounded-xl bg-white/[0.02] border border-white/5">
                  <p className="text-3xl font-bold gradient-text mb-1">{stat.value}</p>
                  <p className="text-xs text-surface-400">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
