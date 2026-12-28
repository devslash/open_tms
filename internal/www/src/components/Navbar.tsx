import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'

const featurePages = [
  { href: '/features/operations', label: 'Opérations', description: 'Expéditions, appels d\'offres & EDI' },
  { href: '/features/triage', label: 'Centre de tri', description: 'Gestion des exceptions' },
  { href: '/features/quality', label: 'Centre qualité', description: 'CAPA & conformité chaîne du froid' },
  { href: '/features/reports', label: 'Rapports', description: 'Analytique & documents de conformité' },
  { href: '/features/financial', label: 'Finance', description: 'Facturation, audit fret & tarification' },
]

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [featuresOpen, setFeaturesOpen] = useState(false)
  const featuresRef = useRef<HTMLDivElement>(null)
  const location = useLocation()

  useEffect(() => {
    setFeaturesOpen(false)
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (featuresRef.current && !featuresRef.current.contains(e.target as Node)) {
        setFeaturesOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const links = [
    { href: '/#securite', label: 'Sécurité & Licence' },
  ]

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-white/5 bg-surface-950/80 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-3">
            <img
              src="/branding/fleetexia-logo-colored.png"
              alt="Fleetexia"
              className="h-9 w-auto"
            />
          </Link>

          {/* Desktop links */}
          <div className="hidden md:flex items-center gap-8">
            {/* Features dropdown */}
            <div ref={featuresRef} className="relative">
              <button
                onClick={() => setFeaturesOpen(!featuresOpen)}
                className="flex items-center gap-1 text-sm font-medium text-surface-300 hover:text-white transition-colors"
              >
                Fonctionnalités
                <svg className={`h-3.5 w-3.5 transition-transform ${featuresOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {featuresOpen && (
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-3 w-72 rounded-xl border border-white/10 bg-surface-900/95 backdrop-blur-xl shadow-2xl p-2">
                  {featurePages.map(page => (
                    <Link
                      key={page.href}
                      to={page.href}
                      className="block rounded-lg px-4 py-3 hover:bg-white/5 transition-colors"
                    >
                      <span className="block text-sm font-medium text-white">{page.label}</span>
                      <span className="block text-xs text-surface-400 mt-0.5">{page.description}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {links.map(link => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-surface-300 hover:text-white transition-colors"
              >
                {link.label}
              </a>
            ))}
            <Link
              to="/blog"
              className="text-sm font-medium text-surface-300 hover:text-white transition-colors"
            >
              Blog
            </Link>
          </div>

          {/* CTA */}
          <div className="hidden md:flex items-center gap-4">
            <a
              href="https://demo.fleetexia.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-500"
            >
              Voir la démo
            </a>
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 text-surface-300 hover:text-white"
          >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              {mobileOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9h16.5m-16.5 6.75h16.5" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="md:hidden border-t border-white/5 py-4 space-y-1">
            <p className="px-3 py-2 text-xs font-semibold text-surface-500 uppercase tracking-wider">Fonctionnalités</p>
            {featurePages.map(page => (
              <Link
                key={page.href}
                to={page.href}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 text-sm text-surface-300 hover:text-white"
              >
                {page.label}
              </Link>
            ))}
            <div className="border-t border-white/5 my-2" />
            {links.map(link => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 text-sm font-medium text-surface-300 hover:text-white"
              >
                {link.label}
              </a>
            ))}
            <Link
              to="/blog"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 text-sm font-medium text-surface-300 hover:text-white"
            >
              Blog
            </Link>
            <a
              href="https://demo.fleetexia.com"
              target="_blank"
              rel="noopener noreferrer"
              className="block px-3 py-2 text-sm font-semibold text-primary-400"
            >
              Voir la démo
            </a>
          </div>
        )}
      </div>
    </nav>
  )
}
