const benefits: Array<{ title: string; description: string; icon: React.ReactElement }> = [
  {
    title: 'Licence unique par instance',
    description: 'Chaque déploiement Fleetexia fait l\'objet d\'une licence propre. Une instance = une licence, pas de partage, pas de mutualisation entre clients.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    title: 'Données privées et chiffrées',
    description: 'Vos données restent votre propriété. Stockage chiffré au repos et en transit, avec option de stockage S3 compatible ou en base de données PostgreSQL.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
  },
  {
    title: 'Déploiement sur votre infrastructure',
    description: 'Installez Fleetexia avec Docker Compose sur vos propres serveurs (AWS, GCP, Azure, ou on-premise). Aucun accès tiers à vos données opérationnelles.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5.172z" />
      </svg>
    ),
  },
  {
    title: 'Conformité et audit',
    description: 'Architecture CQRS avec journal d\'événements immuable. Chaque changement d\'état est tracé pour l\'audit réglementaire (CFR 21 Part 11, CAPA).',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
  },
  {
    title: 'Portails clients et transporteurs isolés',
    description: 'Chaque client et chaque transporteur dispose de son propre portail, isolé par organisation. Aucun accès croisé entre tenants.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
  },
  {
    title: 'Intégrations IoT et EDI sécurisées',
    description: 'Webhooks signés, clés API par organisation, et signatures HMAC pour l\'ingestion de données IoT (System Loco) et EDI. Aucune donnée n\'est acceptée sans authentification.',
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
  },
];

export default function SecurityLicense() {
  return (
    <section id="securite" className="relative py-32 bg-surface-900/50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-20">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary-500/20 bg-primary-500/10 px-4 py-1.5 mb-6">
            <span className="text-sm font-medium text-primary-300">Sécurité & Licence</span>
          </div>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight mb-6">
            Votre logistique,<span className="gradient-text"> vos données.</span>
          </h2>
          <p className="text-lg text-surface-400 leading-relaxed">
            Fleetexia n\'est pas un logiciel libre partagé. C\'est un TMS déployé sous licence unique par
            instance, avec vos données privées et chiffrées, sur l\'infrastructure de votre choix.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {benefits.map(benefit => (
            <div key={benefit.title} className="glass-card rounded-2xl p-8 feature-card">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-primary-600/20 text-primary-400 mb-5">
                {benefit.icon}
              </div>
              <h3 className="text-lg font-semibold text-white mb-3">{benefit.title}</h3>
              <p className="text-sm text-surface-400 leading-relaxed">{benefit.description}</p>
            </div>
          ))}
        </div>

        {/* Licence callout */}
        <div className="mt-16 rounded-2xl border border-primary-500/20 bg-gradient-to-r from-primary-600/5 to-accent-600/5 p-10 text-center">
          <h3 className="text-2xl font-bold text-white mb-4">
            Une licence par instance, rien de plus
          </h3>
          <p className="text-surface-400 max-w-2xl mx-auto mb-8">
            Pas de frais par utilisateur, pas de transaction cachée. Votre instance Fleetexia vous appartient,
            avec vos données, vos règles et votre conformité.
          </p>
          <a
            href="mailto:contact@fleetexia.com"
            className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-8 py-4 text-lg font-semibold text-white shadow-lg shadow-primary-600/25 transition-all hover:bg-primary-500 hover:shadow-primary-500/30 hover:-translate-y-0.5"
          >
            Demander une licence
          </a>
        </div>
      </div>
    </section>
  );
}
