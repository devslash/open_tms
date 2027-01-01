import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlarmClock,
  AlertTriangle,
  Archive,
  BadgeCheck,
  BarChart3,
  Bot,
  Boxes,
  Radio,
  Brain,
  Bug,
  Calendar,
  ClipboardCheck,
  Siren,
  Radar,
  FileSearch,
  ClipboardList,
  Clock,
  CreditCard,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Grid3x3,
  Handshake,
  HelpCircle,
  Hourglass,
  Network,
  Key,
  Landmark,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Locate,
  LogOut,
  Mail,
  MailCheck,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  Palette,
  Receipt,
  Route,
  Container,
  Search,
  Settings as SettingsIcon,
  Shield,
  SlidersHorizontal,
  StickyNote,
  Sun,
  SunMoon,
  Tags,
  Timer,
  TrendingUp,
  Truck,
  Undo2,
  Upload,
  Users,
  Webhook,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';

import { ErrorBoundary } from '../components/ErrorBoundary';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { logout } from '../authFetch';
import { API_URL } from '../api';
import { Logo } from '@/components/brand/Logo';
import { MessageCircle } from 'lucide-react';
import { NotificationBell } from '@/components/NotificationBell';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { orderStatusLabel, shipmentStatusLabelFr } from '@/lib/fr';

/* ── Theme mode ─────────────────────────────────────── */
function useThemeMode() {
  const [mode, setMode] = useState<'light' | 'dark' | 'system'>(() => {
    return (localStorage.getItem('theme-mode') as 'light' | 'dark' | 'system') || 'system';
  });

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: light)');

    const applyTheme = () => {
      const resolved = mode === 'system' ? (media.matches ? 'light' : 'dark') : mode;
      root.setAttribute('data-theme', resolved);
      if (mode === 'system') {
        localStorage.removeItem('theme-mode');
      } else {
        localStorage.setItem('theme-mode', mode);
      }
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [mode]);

  const cycle = () =>
    setMode(prev => (prev === 'light' ? 'dark' : prev === 'dark' ? 'system' : 'light'));

  const Icon = mode === 'light' ? Sun : mode === 'dark' ? Moon : SunMoon;
  const label = mode === 'light' ? 'Clair' : mode === 'dark' ? 'Sombre' : 'Système';

  return { cycle, Icon, label };
}

/* ── App definitions ─────────────────────────────────── */
interface NavItem {
  to: string;
  icon: LucideIcon;
  label: string;
  end?: boolean;
  badge?: string;
  // Hidden from the navigation but the route stays reachable. Used to focus
  // the app on the TMS core without deleting modules.
  hidden?: boolean;
}

interface AppDef {
  key: string;
  icon: LucideIcon;
  label: string;
  basePath: string;
  sections: { title: string; items: NavItem[] }[];
  // If set, the app is only shown/accessible when the user holds ANY of these
  // permissions. Omitted = visible to every authenticated user (reads are open).
  requiredAnyPermission?: string[];
  // Hidden from the app switcher and navigation; routes remain mounted.
  hidden?: boolean;
}

const APPS: AppDef[] = [
  {
    key: 'operations', icon: Truck, label: 'Exploitation', basePath: '/',
    sections: [
      { title: 'Exploitation', items: [
        { to: '/', icon: LayoutDashboard, label: 'Tableau de bord', end: true },
        { to: '/map', icon: MapIcon, label: 'Carte' },
        { to: '/sla', icon: Timer, label: 'Tableau SLA', hidden: true },
        { to: '/shipments', icon: Truck, label: 'Voyages' },
        { to: '/orders', icon: FileText, label: 'Commandes' },
        { to: '/messages', icon: MessageCircle, label: 'Messages' },
        { to: '/consolidations', icon: Container, label: 'Consolidations', hidden: true },
        { to: '/cold-chain/capa', icon: AlertTriangle, label: 'Rapports CAPA', hidden: true },
        { to: '/agent-decisions', icon: Bot, label: 'Décisions agent', hidden: true },
        { to: '/automation-rules', icon: Zap, label: 'Règles automatiques', hidden: true },
        { to: '/devices', icon: Locate, label: 'Appareils', hidden: true },
        { to: '/cutoff-monitor', icon: AlarmClock, label: 'Cutoffs à risque' },
      ]},
      { title: 'Retours', items: [
        { to: '/returns', icon: Undo2, label: 'Retours / RMA', hidden: true },
        { to: '/returns/refund-review', icon: Landmark, label: 'Revue remboursements', hidden: true },
      ]},
      { title: 'Réseau', items: [
        { to: '/carriers', icon: Truck, label: 'Transporteurs' },
        { to: '/fleet', icon: Container, label: 'Parc' },
        { to: '/carrier-bidding', icon: Handshake, label: 'Appels d’offres', hidden: true },
        { to: '/carrier-cutoffs', icon: Clock, label: 'Cutoffs transporteurs', hidden: true },
        { to: '/customers', icon: Users, label: 'Clients' },
        { to: '/locations', icon: MapPin, label: 'Lieux' },
        { to: '/lanes', icon: Route, label: 'Lignes' },
        { to: '/packaging-types', icon: Boxes, label: 'Emballages', hidden: true },
      ]},
    ],
  },
  {
    key: 'triage', icon: Siren, label: 'Triage', basePath: '/triage', hidden: true,
    sections: [
      { title: 'Centre de triage', items: [
        { to: '/triage', icon: Radar, label: 'Tableau des signaux', end: true },
        { to: '/triage/board', icon: Bug, label: 'Tous les incidents' },
        { to: '/triage/search', icon: Search, label: 'Recherche' },
        { to: '/triage/spot-check', icon: FileSearch, label: 'Contrôle ponctuel' },
        { to: '/triage/reports', icon: BarChart3, label: 'Rapports' },
      ]},
    ],
  },
  {
    key: 'reports', icon: BarChart3, label: 'Rapports', basePath: '/reports',
    sections: [
      { title: 'Vue d’ensemble', items: [
        { to: '/reports', icon: LayoutDashboard, label: 'Tableau de bord', end: true },
      ]},
      { title: 'Exploitation', items: [
        { to: '/reports/daily', icon: Calendar, label: 'Rapport journalier' },
        { to: '/reports/locations', icon: MapPin, label: 'Activité par lieu' },
        { to: '/sla', icon: Timer, label: 'Conformité SLA', hidden: true },
      ]},
      { title: 'Finance', items: [
        { to: '/finance/margin-reports', icon: TrendingUp, label: 'Marges' },
        { to: '/finance/aging', icon: Hourglass, label: 'Encours clients' },
        { to: '/finance/exports', icon: Download, label: 'Export CSV' },
      ]},
      { title: 'Documents', items: [
        { to: '/documents', icon: FileText, label: 'Documents' },
      ]},
    ],
  },
  {
    key: 'finance', icon: Landmark, label: 'Finance', basePath: '/finance',
    sections: [
      { title: 'Finance', items: [
        { to: '/finance', icon: LayoutDashboard, label: 'Tableau de bord', end: true },
        { to: '/finance/quotes', icon: FileSpreadsheet, label: 'Devis' },
        { to: '/finance/invoices', icon: Receipt, label: 'Factures de vente' },
        { to: '/finance/carrier-invoices', icon: Truck, label: 'Factures d’achat' },
        { to: '/finance/payments', icon: CreditCard, label: 'Paiements' },
      ]},
      { title: 'Courtage', items: [
        { to: '/finance/commissions', icon: DollarSign, label: 'Commissions', hidden: true },
        { to: '/finance/margin-reports', icon: TrendingUp, label: 'Marges' },
      ]},
      { title: 'Litiges', items: [
        { to: '/finance/queries', icon: HelpCircle, label: 'Requêtes et litiges', hidden: true },
        { to: '/finance/credit-notes', icon: StickyNote, label: 'Avoirs', hidden: true },
      ]},
      { title: 'Rapports', items: [
        { to: '/finance/aging', icon: BarChart3, label: 'Encours clients' },
        { to: '/finance/exports', icon: Download, label: 'Export CSV' },
      ]},
    ],
  },
  {
    key: 'quality', icon: BadgeCheck, label: 'Qualité', basePath: '/quality', hidden: true,
    sections: [
      { title: 'Centre qualité', items: [
        { to: '/quality', icon: LayoutDashboard, label: 'Tableau de bord', end: true },
        { to: '/quality/summaries', icon: BarChart3, label: 'Analyse des incidents' },
        { to: '/quality/capa', icon: AlertTriangle, label: 'Gestion CAPA' },
        { to: '/quality/sop-checklists', icon: ListChecks, label: 'Listes SOP' },
        { to: '/quality/sop-audits', icon: ClipboardCheck, label: 'Audits GDP' },
      ]},
      { title: 'Rapports', items: [
        { to: '/quality/carrier-scorecard', icon: Truck, label: 'Score transporteurs' },
        { to: '/quality/lane-analysis', icon: Route, label: 'Analyse des lignes' },
        { to: '/quality/capa-effectiveness', icon: TrendingUp, label: 'Efficacité CAPA' },
      ]},
    ],
  },
  {
    key: 'integrations', icon: Network, label: 'Intégrations', basePath: '/integrations',
    requiredAnyPermission: ['integrations:write', 'edi:write'],
    sections: [
      { title: 'Intégrations', items: [
        { to: '/integrations', icon: LayoutDashboard, label: 'Vue d’ensemble', end: true },
        { to: '/integrations/api-keys', icon: Key, label: 'Clés API' },
        { to: '/integrations/webhook-logs', icon: Webhook, label: 'Journaux webhooks' },
        { to: '/integrations/edi', icon: Network, label: 'Tableau de bord EDI' },
        { to: '/integrations/edi/partners', icon: Handshake, label: 'Partenaires EDI' },
        { to: '/integrations/edi/logs', icon: ClipboardList, label: 'Journal des transactions' },
        { to: '/integrations/edi/import', icon: Upload, label: 'Import EDI' },
        { to: '/integrations/carrier-tracking', icon: Locate, label: 'Suivi transporteurs' },
      ]},
    ],
  },
  {
    key: 'admin', icon: Shield, label: 'Administration', basePath: '/settings',
    requiredAnyPermission: ['settings:write', 'users:write', 'roles:write'],
    sections: [
      { title: 'Paramètres', items: [
        { to: '/settings', icon: SettingsIcon, label: 'Général', end: true },
        { to: '/settings/theme', icon: Palette, label: 'Thème et marque' },
        { to: '/settings/email', icon: Mail, label: 'Email' },
        { to: '/settings/email-templates', icon: MailCheck, label: 'Modèles d’email' },
        { to: '/settings/document-templates', icon: FileText, label: 'Modèles de documents' },
        { to: '/settings/custom-fields', icon: SlidersHorizontal, label: 'Champs personnalisés' },
        { to: '/settings/shipment-types', icon: Tags, label: 'Types de voyage' },
        { to: '/settings/archives', icon: Archive, label: 'Archives' },
        { to: '/settings/maps', icon: MapIcon, label: 'Cartes et géocodage' },
        { to: '/settings/sla', icon: Timer, label: 'Politiques SLA', hidden: true },
        { to: '/settings/llm', icon: Bot, label: 'IA / LLM', hidden: true },
        { to: '/settings/iot-vendors', icon: Radio, label: 'Fournisseurs IoT', hidden: true },
        { to: '/settings/agents', icon: Brain, label: 'Configuration agent', hidden: true },
        { to: '/settings/skills', icon: Wrench, label: 'Compétences', hidden: true },
        { to: '/settings/skill-chains', icon: GitBranch, label: 'Chaînes de compétences', hidden: true },
        { to: '/settings/roles', icon: Shield, label: 'Rôles et permissions' },
        { to: '/settings/users', icon: Users, label: 'Utilisateurs' },
        { to: '/settings/portal-users', icon: Key, label: 'Utilisateurs portail' },
      ]},
      { title: 'Développement', items: [
        { to: '/style-guide', icon: Palette, label: 'Guide de style', hidden: true },
      ]},
    ],
  },
];

/* ── Global search ──────────────────────────────────── */
interface SearchResults {
  shipments: { id: string; reference: string; status: string; customerName: string }[];
  orders: { id: string; orderNumber: string; poNumber: string | null; status: string; customerName: string }[];
  carriers: { id: string; name: string; mcNumber: string | null; archived: boolean }[];
  customers: { id: string; name: string; contactEmail: string | null; archived: boolean; referenceCode?: string | null; zone?: string | null }[];
}

const EMPTY_RESULTS: SearchResults = { shipments: [], orders: [], carriers: [], customers: [] };

function resultCount(r: SearchResults) {
  return r.shipments.length + r.orders.length + r.carriers.length + r.customers.length;
}

function GlobalSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults>(EMPTY_RESULTS);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const term = query.trim();
    if (term.length < 2) {
      setResults(EMPTY_RESULTS);
      setLoading(false);
      return;
    }
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`${API_URL}/api/v1/search?q=${encodeURIComponent(term)}`);
        const json = await res.json();
        setResults(json?.data || EMPTY_RESULTS);
      } catch {
        setResults(EMPTY_RESULTS);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const go = (path: string) => {
    setOpen(false);
    setQuery('');
    navigate(path);
  };

  const showDropdown = open && query.trim().length >= 2;
  const count = resultCount(results);

  return (
    <div ref={containerRef} className="relative w-full min-w-0 max-w-2xl">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        placeholder="Rechercher un voyage, une commande, un client…"
        aria-label="Recherche globale"
        className="h-10 rounded-xl border-border/60 bg-muted/20 pl-9 pr-9 shadow-none"
        value={query}
        onChange={e => setQuery(e.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {loading ? (
        <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : query ? (
        <button
          type="button"
          onClick={() => setQuery('')}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label="Effacer la recherche"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[70vh] overflow-y-auto rounded-md border border-border bg-popover shadow-md">
          {!loading && count === 0 && (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">
              Aucun résultat pour "{query.trim()}"
            </div>
          )}

          {results.shipments.length > 0 && (
            <SearchGroup icon={Truck} label="Voyages">
              {results.shipments.map(s => (
                <SearchResultRow
                  key={s.id}
                  onClick={() => go(`/shipments/${s.id}`)}
                  primary={s.reference}
                  secondary={s.customerName}
                  meta={shipmentStatusLabelFr(s.status)}
                />
              ))}
            </SearchGroup>
          )}

          {results.orders.length > 0 && (
            <SearchGroup icon={FileText} label="Commandes">
              {results.orders.map(o => (
                <SearchResultRow
                  key={o.id}
                  onClick={() => go(`/orders/${o.id}`)}
                  primary={o.orderNumber}
                  secondary={o.customerName}
                  meta={orderStatusLabel(o.status)}
                />
              ))}
            </SearchGroup>
          )}

          {results.carriers.length > 0 && (
            <SearchGroup icon={Handshake} label="Transporteurs">
              {results.carriers.map(c => (
                <SearchResultRow
                  key={c.id}
                  onClick={() => go(`/carriers/${c.id}/edit`)}
                  primary={c.name}
                  secondary={c.mcNumber ? `MC ${c.mcNumber}` : undefined}
                  meta={c.archived ? 'Archivé' : undefined}
                />
              ))}
            </SearchGroup>
          )}

          {results.customers.length > 0 && (
            <SearchGroup icon={Users} label="Clients">
              {results.customers.map(c => (
                <SearchResultRow
                  key={c.id}
                  onClick={() => go(`/customers/${c.id}/edit`)}
                  primary={c.name}
                  secondary={c.referenceCode ? `${c.referenceCode}${c.contactEmail ? ` · ${c.contactEmail}` : ''}` : (c.contactEmail || undefined)}
                  meta={c.archived ? 'Archivé' : undefined}
                />
              ))}
            </SearchGroup>
          )}
        </div>
      )}
    </div>
  );
}

function SearchGroup({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-border py-1.5 last:border-b-0">
      <div className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      {children}
    </div>
  );
}

function SearchResultRow({
  onClick,
  primary,
  secondary,
  meta,
}: {
  onClick: () => void;
  primary: string;
  secondary?: string;
  meta?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted/40"
    >
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium">{primary}</span>
        {secondary && <span className="ml-2 text-muted-foreground">{secondary}</span>}
      </span>
      {meta && (
        <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>
      )}
    </button>
  );
}

function detectApp(pathname: string): string {
  if (pathname.startsWith('/triage') || pathname.startsWith('/issues')) return 'triage';
  if (pathname.startsWith('/quality')) return 'quality';
  if (pathname.startsWith('/finance')) return 'finance';
  if (pathname.startsWith('/integrations')) return 'integrations';
  if (pathname.startsWith('/settings') || pathname === '/style-guide') return 'admin';
  if (pathname.startsWith('/documents') || pathname.startsWith('/reports')) return 'reports';
  return 'operations';
}

/* ── Layout ─────────────────────────────────────────── */
export default function VNextLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [appGridOpen, setAppGridOpen] = useState(false);
  const theme = useThemeMode();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, hasPermission } = useCurrentUser();

  const initials = user
    ? `${(user.firstName?.[0] || user.email[0] || '').toUpperCase()}${(user.lastName?.[0] || '').toUpperCase()}`
    : '';

  const canAccessApp = (app: AppDef) =>
    !app.requiredAnyPermission || app.requiredAnyPermission.some(p => hasPermission(p));
  const visibleApps = APPS.filter(app => !app.hidden && canAccessApp(app));

  const activeAppKey = detectApp(location.pathname);
  const activeApp = APPS.find(a => a.key === activeAppKey) || APPS[0];

  // Keep users out of apps they can't access (e.g. a dispatcher deep-linking to
  // /settings). Wait for the user to load so admins aren't bounced mid-fetch.
  useEffect(() => {
    if (user && !canAccessApp(activeApp)) navigate('/');
  }, [user, activeApp, navigate]);

  const switchApp = (app: AppDef) => {
    setAppGridOpen(false);
    if (app.key !== activeAppKey) navigate(app.basePath);
  };

  const ThemeIcon = theme.Icon;

  return (
    <div className="flex min-h-screen bg-background text-foreground font-sans">
      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[272px] shrink-0 flex-col border-r border-border/70 bg-card/95 backdrop-blur transition-transform lg:static lg:translate-x-0 print:hidden',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border/60 px-5">
          <Logo size="md" />
          <span className="hidden rounded-full border border-border/70 bg-muted/30 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground lg:inline-flex">
            {activeApp.label}
          </span>
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {activeApp.sections
            .map(section => ({ ...section, items: section.items.filter(item => !item.hidden) }))
            .filter(section => section.items.length > 0)
            .map(section => (
            <div key={section.title}>
              <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                {section.title}
              </div>
              <ul className="space-y-1">
                {section.items.map(item => {
                  const ItemIcon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        onClick={() => setSidebarOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                            isActive
                              ? 'bg-primary/10 text-primary shadow-sm ring-1 ring-primary/10'
                              : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg transition-colors', isActive ? 'bg-primary/15 text-primary' : 'bg-muted/40 text-muted-foreground group-hover:bg-background group-hover:text-foreground')}>
                              <ItemIcon className="h-4 w-4" />
                            </span>
                            <span className="flex-1 truncate">{item.label}</span>
                            {item.badge && (
                              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                {item.badge}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-border/60 p-4">
          <div className="rounded-xl bg-muted/30 p-3">
            <div className="text-xs font-medium text-foreground">{user ? `${user.firstName} ${user.lastName}` : 'Utilisateur'}</div>
            <div className="mt-1 truncate text-xs text-muted-foreground">{user?.email || ''}</div>
          </div>
        </div>
      </aside>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main column */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border/70 bg-background/85 px-4 backdrop-blur-md md:px-6 print:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(o => !o)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/60 bg-card text-muted-foreground hover:bg-muted/40 hover:text-foreground lg:hidden"
            aria-label="Afficher ou masquer le menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden min-w-0 lg:block">
            <div className="text-sm font-semibold text-foreground">{activeApp.label}</div>
            <div className="truncate text-xs text-muted-foreground">Espace de travail</div>
          </div>

          <div className="flex min-w-0 flex-1 justify-center px-0 md:px-4">
            <GlobalSearch />
          </div>

          <div className="flex items-center gap-1.5">
            <NotificationBell />

            <button
              type="button"
              onClick={() => setAppGridOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-transparent text-muted-foreground hover:border-border/60 hover:bg-muted/40 hover:text-foreground"
              aria-label="Changer d'application"
              title="Changer d'application"
            >
              <Grid3x3 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={theme.cycle}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-transparent text-muted-foreground hover:border-border/60 hover:bg-muted/40 hover:text-foreground"
              title={`Thème : ${theme.label}`}
              aria-label={`Thème : ${theme.label}`}
            >
              <ThemeIcon className="h-4 w-4" />
            </button>

            <div className="mx-1 hidden h-6 w-px bg-border/70 sm:block" />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ml-1 flex h-9 items-center gap-2 rounded-full border border-border/60 bg-card pl-1 pr-3 text-sm hover:bg-muted/30"
                  title={user ? `${user.firstName} ${user.lastName}` : 'Compte'}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-gradient text-[11px] font-semibold text-white">
                    {initials || '?'}
                  </span>
                  <span className="hidden max-w-[120px] truncate text-xs font-medium text-foreground md:block">
                    {user?.firstName || 'Compte'}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {user && (
                  <>
                    <DropdownMenuLabel className="font-normal">
                      <div className="text-sm font-semibold">
                        {user.firstName} {user.lastName}
                      </div>
                      <div className="text-xs text-muted-foreground">{user.email}</div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem onClick={() => navigate('/settings/users')}>
                  <Users className="h-4 w-4" />
                  Gérer les utilisateurs
                </DropdownMenuItem>
                <DropdownMenuItem onClick={logout}>
                  <LogOut className="h-4 w-4" />
                  Se déconnecter
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="min-w-0 flex-1 bg-muted/10 px-4 py-6 md:px-8 md:py-8 print:bg-transparent print:p-0">
          <div className="tms-fade-in mx-auto max-w-[1440px] print:max-w-none">
            <ErrorBoundary>
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {/* App switcher */}
      <Dialog open={appGridOpen} onOpenChange={setAppGridOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Changer d'application</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {visibleApps.map(app => {
              const AppIcon = app.icon;
              const isActive = app.key === activeAppKey;
              return (
                <button
                  key={app.key}
                  type="button"
                  onClick={() => switchApp(app)}
                  className={cn(
                    'flex flex-col items-center gap-3 rounded-lg border p-5 transition-colors',
                    isActive
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:border-primary/40 hover:bg-muted/40',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-12 w-12 items-center justify-center rounded-lg',
                      isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
                    )}
                  >
                    <AppIcon className="h-6 w-6" />
                  </span>
                  <span className="text-sm font-semibold">{app.label}</span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
