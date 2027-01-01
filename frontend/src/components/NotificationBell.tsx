import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';

import { API_URL } from '../api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: string;
  severity: string;
  actionUrl?: string | null;
  read: boolean;
  createdAt: string;
}

const SEVERITY_DOT: Record<string, string> = {
  error: 'bg-destructive',
  warning: 'bg-warning',
  success: 'bg-success',
  info: 'bg-primary',
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadCount = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/notifications/unread-count`);
      if (!res.ok) return;
      const json = await res.json();
      setUnread(Number(json?.data?.count) || 0);
    } catch {
      // Silencieux : la cloche ne doit pas gêner l'exploitation si l'API est indisponible.
    }
  }, []);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/v1/notifications?limit=15`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Chargement impossible');
      setItems(json?.data?.notifications ?? []);
      if (typeof json?.data?.unreadCount === 'number') setUnread(json.data.unreadCount);
    } catch {
      setError('Impossible de charger les notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCount();
    const timer = window.setInterval(() => void loadCount(), 60000);
    return () => window.clearInterval(timer);
  }, [loadCount]);

  useEffect(() => {
    if (open) void loadItems();
  }, [open, loadItems]);

  const handleClick = async (notification: NotificationItem) => {
    if (!notification.read) {
      await fetch(`${API_URL}/api/v1/notifications/${notification.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read: true }),
      }).catch(() => {});
      setItems(prev => prev.map(item => (item.id === notification.id ? { ...item, read: true } : item)));
      setUnread(count => Math.max(0, count - 1));
    }
    if (notification.actionUrl) {
      setOpen(false);
      navigate(notification.actionUrl);
    }
  };

  const markAllRead = async () => {
    await fetch(`${API_URL}/api/v1/notifications/read-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => {});
    setItems(prev => prev.map(item => ({ ...item, read: true })));
    setUnread(0);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/40 hover:text-foreground"
          aria-label={unread > 0 ? `Notifications (${unread} non lues)` : 'Notifications'}
        >
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground ring-2 ring-background">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[420px] rounded-xl p-0">
        <div className="flex items-center justify-between border-b border-border/70 bg-muted/20 px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Notifications</p>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {unread > 0 ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'Tout est à jour'}
            </p>
          </div>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={() => void markAllRead()}>
              <CheckCheck className="mr-1 h-3.5 w-3.5" /> Tout lire
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
            </div>
          )}
          {!loading && error && (
            <p className="px-4 py-8 text-center text-sm text-destructive">{error}</p>
          )}
          {!loading && !error && items.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Aucune notification pour le moment.
            </p>
          )}
          {!loading && !error && items.map(notification => (
            <button
              key={notification.id}
              type="button"
              onClick={() => void handleClick(notification)}
              className={cn(
                'flex w-full items-start gap-3 border-b border-border/60 px-4 py-3.5 text-left transition-colors last:border-b-0 hover:bg-muted/40',
                !notification.read && 'bg-primary/[0.04]',
              )}
            >
              <span
                className={cn(
                  'mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-background',
                  SEVERITY_DOT[notification.severity] || SEVERITY_DOT.info,
                )}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm leading-5', notification.read ? 'text-muted-foreground' : 'font-medium text-foreground')}>
                  {notification.title}
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{notification.body}</span>
                <span className="mt-2 block text-[11px] text-muted-foreground">{formatDate(notification.createdAt)}</span>
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
