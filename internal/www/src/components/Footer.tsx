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
                src="/branding/fleetexia-logo-colored.png"
                alt="Fleetexia"
                className="h-9 w-auto"
              />
            </Link>
            <p className="text-sm text-surface-400 leading-relaxed">
              Solution marocaine de gestion du transport, pensée pour les réalités de nos clients et fournisseurs locaux.
              Plateforme internationale et multilingue, sous licence unique par instance, avec données privées et chiffrées.
            </p>
          </div>

          {/* Produit */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Produit</h3>
            <ul className="space-y-3">
              <li><a href="/#features" className="text-sm text-surface-400 hover:text-white transition-colors">Fonctionnalités</a></li>
              <li><a href="/#carriers" className="text-sm text-surface-400 hover:text-white transition-colors">Pour les transporteurs</a></li>
              <li><a href="/#shippers" className="text-sm text-surface-400 hover:text-white transition-colors">Pour les expéditeurs</a></li>
              <li><a href="/#securite" className="text-sm text-surface-400 hover:text-white transition-colors">Sécurité &amp; Licence</a></li>
            </ul>
          </div>

          {/* Ressources */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Ressources</h3>
            <ul className="space-y-3">
              <li><Link to="/docs" className="text-sm text-surface-400 hover:text-white transition-colors">Documentation</Link></li>
              <li><Link to="/blog" className="text-sm text-surface-400 hover:text-white transition-colors">Blog</Link></li>
              <li><a href="https://demo.fleetexia.com" target="_blank" rel="noopener noreferrer" className="text-sm text-surface-400 hover:text-white transition-colors">Démo en ligne</a></li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Contact</h3>
            <ul className="space-y-3">
              <li><a href="mailto:contact@fleetexia.com" className="text-sm text-surface-400 hover:text-white transition-colors">contact@fleetexia.com</a></li>
              <li><a href="https://demo.fleetexia.com" target="_blank" rel="noopener noreferrer" className="text-sm text-surface-400 hover:text-white transition-colors">Demander une démo</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-16 pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-surface-500">
            &copy; {new Date().getFullYear()} Fleetexia. Tous droits réservés.
          </p>
          <p className="text-sm text-surface-500">
            Licence unique par instance · Données privées et chiffrées
          </p>
        </div>
      </div>
    </footer>
  )
}
