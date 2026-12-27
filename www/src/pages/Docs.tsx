import { Link } from 'react-router-dom'

const sections = [
  {
    title: 'Démarrage',
    items: [
      { title: 'Demander une démo', href: 'https://demo.fleetexia.com', external: true },
      { title: 'Demander une licence', href: 'mailto:contact@fleetexia.com', external: true },
      { title: 'Contacter l\'équipe', href: 'mailto:contact@fleetexia.com', external: true },
    ],
  },
  {
    title: 'Architecture',
    items: [
      { title: 'Présentation de la plateforme', href: '/#platform', external: false },
      { title: 'Fonctionnalités', href: '/#features', external: false },
      { title: 'Sécurité & licence', href: '/#securite', external: false },
    ],
  },
  {
    title: 'Fonctionnalités clés',
    items: [
      { title: 'Opérations & expéditions', href: '/features/operations', external: false },
      { title: 'Centre de tri', href: '/features/triage', external: false },
      { title: 'Qualité & conformité', href: '/features/quality', external: false },
      { title: 'Rapports', href: '/features/reports', external: false },
      { title: 'Finance', href: '/features/financial', external: false },
    ],
  },
  {
    title: 'Ressources',
    items: [
      { title: 'Blog', href: '/blog', external: false },
      { title: 'Voir la démo', href: 'https://demo.fleetexia.com', external: true },
    ],
  },
]

export default function Docs() {
  return (
    <div className="pt-24 pb-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="mb-16">
          <p className="text-sm font-semibold text-primary-400 tracking-wide uppercase mb-4">Documentation</p>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-6">
            Documentation Fleetexia
          </h1>
          <p className="text-lg text-surface-400 leading-relaxed">
            Tout ce qu&apos;il faut pour découvrir Fleetexia, comprendre la plateforme et démarrer votre déploiement.
            Pour une documentation technique détaillée, contactez notre équipe.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {sections.map(section => (
            <div key={section.title} className="glass-card rounded-2xl p-8">
              <h2 className="text-lg font-semibold text-white mb-4">{section.title}</h2>
              <ul className="space-y-3">
                {section.items.map(item => (
                  <li key={item.title}>
                    {item.external ? (
                      <a
                        href={item.href}
                        target={item.href.startsWith('http') ? '_blank' : undefined}
                        rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                        className="flex items-center gap-2 text-sm text-surface-300 hover:text-primary-400 transition-colors group"
                      >
                        <svg className="h-4 w-4 text-surface-600 group-hover:text-primary-400 transition-colors flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                        </svg>
                        {item.title}
                      </a>
                    ) : (
                      <Link
                        to={item.href}
                        className="flex items-center gap-2 text-sm text-surface-300 hover:text-primary-400 transition-colors group"
                      >
                        <svg className="h-4 w-4 text-surface-600 group-hover:text-primary-400 transition-colors flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                        </svg>
                        {item.title}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Quick start */}
        <div className="mt-12 glass-card rounded-2xl p-8">
          <h2 className="text-lg font-semibold text-white mb-4">Démarrage rapide</h2>
          <p className="text-sm text-surface-400 mb-4">Déployez Fleetexia sur votre infrastructure avec Docker Compose :</p>
          <div className="rounded-xl bg-surface-900 border border-white/5 p-6 font-mono text-sm">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-3 w-3 rounded-full bg-red-500/60" />
              <div className="h-3 w-3 rounded-full bg-yellow-500/60" />
              <div className="h-3 w-3 rounded-full bg-green-500/60" />
              <span className="ml-2 text-xs text-surface-500">terminal</span>
            </div>
            <div className="space-y-2 text-surface-300">
              <p><span className="text-surface-500">$</span> docker compose up -d</p>
              <p><span className="text-surface-500">$</span> # Ouvrez http://localhost:3000</p>
            </div>
          </div>
          <p className="text-sm text-surface-400 mt-4">
            Besoin d&apos;aide pour le déploiement ou la configuration ?{' '}
            <a href="mailto:contact@fleetexia.com" className="text-primary-400 hover:text-primary-300 transition-colors">
              Contactez-nous
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  )
}
