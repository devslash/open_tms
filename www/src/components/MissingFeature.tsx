import AnimateIn from './AnimateIn'

export default function MissingFeature() {
  return (
    <section className="py-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <AnimateIn animation="fade-up">
          <div className="relative rounded-2xl border border-white/10 bg-gradient-to-br from-primary-600/5 to-accent-600/5 p-8 lg:p-12 text-center overflow-hidden">
            {/* Background question mark */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[200px] font-black text-white/[0.02] select-none pointer-events-none leading-none">
              ?
            </div>

            <div className="relative">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-accent-500/10 text-accent-400 mb-6">
                <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z" />
                </svg>
              </div>

              <h2 className="text-2xl lg:text-3xl font-bold mb-4">
                Il manque une fonctionnalité dont vous avez besoin ?
              </h2>
              <p className="text-surface-400 max-w-xl mx-auto mb-8">
                Fleetexia évolue avec les besoins de ses clients. Dites-nous ce qui vous manque : nous étudierons
                votre demande et vous répondrons rapidement.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <a
                  href="mailto:contact@fleetexia.com?subject=Demande%20de%20fonctionnalit%C3%A9%20Fleetexia"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary-600 hover:bg-primary-500 text-white font-medium transition-colors"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  Demander une fonctionnalité
                </a>
                <a
                  href="mailto:contact@fleetexia.com"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-white/10 hover:border-white/20 text-surface-300 hover:text-white font-medium transition-colors"
                >
                  Nous contacter
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </AnimateIn>
      </div>
    </section>
  )
}
