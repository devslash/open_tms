const techStack = [
  {
    category: 'Backend',
    items: [
      { name: 'Fastify', description: 'Framework Node.js haute performance' },
      { name: 'Prisma', description: 'ORM typé avec plus de 87 modèles' },
      { name: 'PostgreSQL', description: 'Base de données relationnelle éprouvée' },
      { name: 'pg-boss', description: 'Files d\'attente robustes sur PostgreSQL' },
    ],
  },
  {
    category: 'Frontend',
    items: [
      { name: 'React 18', description: 'Architecture composants moderne' },
      { name: 'TypeScript', description: 'Typage complet de bout en bout' },
      { name: 'Vite', description: 'Outillage de build ultra-rapide' },
      { name: 'OpenStreetMap', description: 'Cartographie interactive des expéditions' },
    ],
  },
  {
    category: 'Architecture',
    items: [
      { name: 'CQRS', description: 'Séparation commande/requête' },
      { name: 'Event Sourcing', description: 'Journal d\'événements de domaine immuable' },
      { name: 'Conteneur DI', description: 'Injection de dépendances par symboles' },
      { name: 'Pattern Repository', description: 'Accès aux données propre et abstrait' },
    ],
  },
  {
    category: 'Infrastructure',
    items: [
      { name: 'Docker', description: 'Déploiement conteneurisé' },
      { name: 'Docker Compose', description: 'Orchestration en une commande' },
      { name: 'Firebase Auth', description: 'Authentification sécurisée' },
      { name: 'SMTP', description: 'Notifications e-mail transactionnelles' },
    ],
  },
]

export default function Platform() {
  return (
    <section id="platform" className="relative py-32 gradient-bg">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-20">
          <p className="text-sm font-semibold text-primary-400 tracking-wide uppercase mb-4">Plateforme</p>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight mb-6">
            Construit sur des fondations
            <br />
            <span className="text-surface-400">solides.</span>
          </h2>
          <p className="text-lg text-surface-400 leading-relaxed">
            Fleetexia repose sur une stack moderne et typée, avec une architecture CQRS/event-sourcing qui garantit
            l&apos;auditabilité, la scalabilité et la maintenabilité sur le long terme.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {techStack.map(group => (
            <div key={group.category}>
              <h3 className="text-sm font-semibold text-primary-400 uppercase tracking-wider mb-6">{group.category}</h3>
              <div className="space-y-5">
                {group.items.map(item => (
                  <div key={item.name}>
                    <p className="text-sm font-semibold text-white mb-0.5">{item.name}</p>
                    <p className="text-xs text-surface-500">{item.description}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Architecture callout */}
        <div className="mt-20 grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[
            {
              title: 'Piloté par les événements',
              description: 'Chaque changement d\'état émet un événement de domaine. Couplage faible, piste d\'audit complète et workflows pilotés par événements.',
              icon: (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                </svg>
              ),
            },
            {
              title: 'API d\'abord',
              description: 'Plus de 50 endpoints REST avec contrat OpenAPI. Intégrez Fleetexia avec n\'importe quel ERP, WMS ou outil comptable.',
              icon: (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
                </svg>
              ),
            },
            {
              title: 'Déployé sur votre infrastructure',
              description: 'Docker Compose en une commande. Déployez sur AWS, GCP, Azure ou sur site. Vos données restent sous votre contrôle.',
              icon: (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 14.25h13.5m-13.5 0a3 3 0 01-3-3m3 3a3 3 0 100 6h13.5a3 3 0 100-6m-16.5-3a3 3 0 013-3h13.5a3 3 0 013 3m-19.5 0a4.5 4.5 0 01.9-2.7L5.737 5.1a3.375 3.375 0 012.7-1.35h7.126c1.062 0 2.062.5 2.7 1.35l2.587 3.45a4.5 4.5 0 01.9 2.7m0 0a3 3 0 01-3 3m0 3h.008v.008h-.008v-.008zm0-6h.008v.008h-.008v-.008zm-3 6h.008v.008h-.008v-.008zm0-6h.008v.008h-.008v-.008z" />
                </svg>
              ),
            },
          ].map(item => (
            <div key={item.title} className="glass-card rounded-2xl p-8">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-primary-600/20 text-primary-400 mb-5">
                {item.icon}
              </div>
              <h3 className="text-lg font-semibold text-white mb-3">{item.title}</h3>
              <p className="text-sm text-surface-400 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
