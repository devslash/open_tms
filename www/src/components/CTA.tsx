export default function CTA() {
  return (
    <section className="relative py-32 overflow-hidden">
      {/* Gradient background */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary-950 via-surface-950 to-accent-950" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-primary-600/10 blur-[100px]" />

      <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
        <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-6">
          PrÃªt Ã  moderniser votre{' '}
          <span className="gradient-text">chaÃ®ne logistique ?</span>
        </h2>
        <p className="text-xl text-surface-300 leading-relaxed max-w-2xl mx-auto mb-10">
          DÃ©ployez Fleetexia en quelques minutes avec Docker Compose. Cycle de vie complet des voyages,
          appels d'offres transporteurs, suivi IoT et intÃ©gration EDI  - sous licence unique par instance.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
          <a
            href="https://demo.fleetexia.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-8 py-4 text-lg font-semibold text-white shadow-lg shadow-primary-600/25 transition-all hover:bg-primary-500 hover:shadow-primary-500/30 hover:-translate-y-0.5"
          >
            Voir la dÃ©mo
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </a>
          <a
            href="mailto:contact@fleetexia.com"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-8 py-4 text-lg font-semibold text-white transition-all hover:bg-white/10 hover:-translate-y-0.5"
          >
            Demander une licence
          </a>
        </div>

        {/* Quick deploy options */}
        <div className="glass-card rounded-2xl p-8 max-w-xl mx-auto">
          <p className="text-sm text-surface-500 mb-4">DÃ©marrage rapide avec Docker Compose</p>
          <div className="rounded-lg bg-surface-900 border border-white/5 p-4 font-mono text-sm text-left">
            <div className="text-surface-400">
              <span className="text-primary-400">$</span> docker compose -f docker-compose.prod.yml up -d --build
            </div>
            <div className="text-surface-400">
              <span className="text-primary-400">$</span> # puis ouvrez https://votre-instance
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}