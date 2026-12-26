import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="border-t border-white/5 bg-surface-950">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12">
          {/* Brand */}
          <div className="md:col-span-1">
            <Link to="/" className="flex items-center gap-3 mb-4">
              <img
                src="/branding/fleetexia-logo-dark.svg"
                alt="Fleetexia"
                className="h-9 w-auto"
              />
            </Link>
            <p className="text-sm text-surface-400 leading-relaxed">
              Gestion du transport de bout en bout : voyages, commandes, facturation, incidents et portails clients/transporteurs. Licence unique par instance.
            </p>
          </div>

          {/* Product */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Produit</h3>
            <ul className="space-y-3">
              <li><a href="/#features" className="text-sm text-surface-400 hover:text-white transition-colors">FonctionnalitÃ©s</a></li>
              <li><a href="/#carriers" className="text-sm text-surface-400 hover:text-white transition-colors">Pour les transporteurs</a></li>
              <li><a href="/#shippers" className="text-sm text-surface-400 hover:text-white transition-colors">Pour les expÃ©diteurs</a></li>
              <li><Link to="/docs" className="text-sm text-surface-400 hover:text-white transition-colors">Documentation</Link></li>
            </ul>
          </div>

          {/* Enterprise */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Entreprise</h3>
            <ul className="space-y-3">
              <li><Link to="/blog" className="text-sm text-surface-400 hover:text-white transition-colors">ActualitÃ©s</Link></li>
              <li><a href="mailto:contact@fleetexia.com" className="text-sm text-surface-400 hover:text-white transition-colors">Contact</a></li>
              <li><a href="mailto:support@fleetexia.com" className="text-sm text-surface-400 hover:text-white transition-colors">Support</a></li>
              <li><Link to="/docs" className="text-sm text-surface-400 hover:text-white transition-colors">DÃ©monstration</Link></li>
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Ressources</h3>
            <ul className="space-y-3">
              <li><a href="https://demo.fleetexia.com" target="_blank" rel="noopener noreferrer" className="text-sm text-surface-400 hover:text-white transition-colors">DÃ©mo en ligne</a></li>
              <li><a href="/presentations/tms-presentation.html" target="_blank" rel="noopener noreferrer" className="text-sm text-surface-400 hover:text-white transition-colors">PrÃ©sentation</a></li>
              <li><span className="text-sm text-surface-400">Licence unique par instance</span></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-surface-500">
            &copy; {new Date().getFullYear()} Fleetexia. Tous droits rÃ©servÃ©s. Licence unique par instance.
          </p>
          <div className="flex items-center gap-4 text-sm text-surface-500">
            <span>IntÃ©gration IoT System Loco</span>
            <span className="hidden sm:inline">Â·</span>
            <span>Solution hÃ©bergÃ©e ou installÃ©e chez le client</span>
          </div>
        </div>
      </div>
    </footer>
  )
}