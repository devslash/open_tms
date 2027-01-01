import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Handshake,
  Network,
  Key,
  LayoutDashboard,
  Locate,
  ClipboardList,
  Upload,
  Webhook,
  type LucideIcon,
} from 'lucide-react';

import { ErrorBoundary } from '../components/ErrorBoundary';
import { tabNavItemClassName, tabsListClassName } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

interface Tab {
  to: string;
  label: string;
  icon: LucideIcon;
  end: boolean;
}

const TABS: Tab[] = [
  { to: '/integrations', label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: '/integrations/api-keys', label: 'Clés API', icon: Key, end: false },
  { to: '/integrations/webhook-logs', label: 'Webhooks', icon: Webhook, end: false },
  { to: '/integrations/edi', label: 'Tableau de bord EDI', icon: Network, end: true },
  { to: '/integrations/edi/partners', label: 'Partenaires commerciaux', icon: Handshake, end: false },
  { to: '/integrations/edi/logs', label: 'Journal des transactions', icon: ClipboardList, end: false },
  { to: '/integrations/edi/import', label: 'Import EDI', icon: Upload, end: false },
  { to: '/integrations/carrier-tracking', label: 'Suivi transporteurs', icon: Locate, end: false },
];

export default function VNextIntegrationsLayout() {
  return (
    <>
      <div className={cn(tabsListClassName, 'mb-6')}>
        {TABS.map(tab => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) => tabNavItemClassName(isActive)}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </NavLink>
          );
        })}
      </div>
      <ErrorBoundary>
        <Outlet />
      </ErrorBoundary>
    </>
  );
}
