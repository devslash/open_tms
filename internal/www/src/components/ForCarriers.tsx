export default function ForCarriers() {
  return (
    <section id="carriers" className="relative py-32 bg-surface-900/50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">
          {/* Left: visual */}
          <div className="order-2 lg:order-1">
            <div className="glass-card rounded-2xl p-8">
              <div className="rounded-xl bg-surface-900 border border-white/5 overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-white/5 bg-surface-900">
                  <div className="h-3 w-3 rounded-full bg-red-500/60" />
                  <div className="h-3 w-3 rounded-full bg-yellow-500/60" />
                  <div className="h-3 w-3 rounded-full bg-green-500/60" />
                  <span className="ml-3 text-xs text-surface-500 font-mono">Portail transporteur - Appels d&apos;offres actifs</span>
                </div>
                <div className="p-6 space-y-4">
                  {/* Tender cards */}
                  {[
                    { id: 'AOT-2891', route: 'Kénitra, MA → Poissy, FR', rate: '2 450 €', deadline: '2 h 15 min', equipment: 'Tautliner 13,6 m' },
                    { id: 'AOT-2892', route: 'Lyon, FR → Stuttgart, DE', rate: '1 800 €', deadline: '4 h 30 min', equipment: 'Frigo' },
                    { id: 'AOT-2893', route: 'Tanger, MA → Barcelone, ES', rate: '3 200 €', deadline: '6 h 00 min', equipment: 'Plateau' },
                  ].map(tender => (
                    <div key={tender.id} className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.02] p-4 hover:bg-white/[0.04] transition-colors">
                      <div>
                        <div className="flex items-center gap-3 mb-1">
                          <span className="text-xs font-mono text-primary-400">{tender.id}</span>
                          <span className="text-xs text-surface-500">{tender.equipment}</span>
                        </div>
                        <p className="text-sm font-medium text-white">{tender.route}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-green-400">{tender.rate}</p>
                        <p className="text-xs text-surface-500">{tender.deadline} restantes</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right: content */}
          <div className="order-1 lg:order-2">
            <p className="text-sm font-semibold text-accent-400 tracking-wide uppercase mb-4">Pour les transporteurs</p>
            <h2 className="text-4xl sm:text-5xl font-bold tracking-tight mb-6">
              Votre propre portail.
              <br />
              <span className="text-surface-400">Zéro friction.</span>
            </h2>
            <p className="text-lg text-surface-400 leading-relaxed mb-10">
              Donnez à vos transporteurs un portail en libre-service pour consulter les appels d&apos;offres,
              soumettre des offres et suivre leur performance. Fini les chaînes d&apos;e-mails et les appels téléphoniques.
            </p>

            <div className="space-y-6">
              {[
                {
                  title: 'Gestion des appels d\'offres',
                  description: 'Consultez les appels d\'offres ouverts, soumettez des offres compétitives avec tarif et délai, et suivez les résultats en temps réel.',
                },
                {
                  title: 'Tableau de bord performance',
                  description: 'Suivez le taux de réussite, le volume d\'offres, les tendances de revenus et les scores de performance sur 12 mois.',
                },
                {
                  title: 'Outils en libre-service',
                  description: 'Inscription autonome, gestion du profil, suivi des documents et préférences de notification.',
                },
                {
                  title: 'Visibilité des règlements',
                  description: 'Suivez le statut des paiements, consultez l\'historique des règlements et exportez les rapports pour votre comptabilité.',
                },
                {
                  title: 'Notifications instantanées',
                  description: 'Soyez alerté immédiatement des nouveaux appels d\'offres, des attributions et des mises à jour importantes.',
                },
              ].map(item => (
                <div key={item.title} className="flex gap-4">
                  <div className="flex-shrink-0 mt-1">
                    <div className="h-2 w-2 rounded-full bg-accent-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-white mb-1">{item.title}</h3>
                    <p className="text-sm text-surface-400 leading-relaxed">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
