import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { shipmentStatusLabelFr } from '@/lib/fr';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Check,
  CheckCheck,
  CircleAlert,
  Clock,
  FileText,
  Loader2,
  MessageCircle,
  Paperclip,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  Truck,
  X,
} from 'lucide-react';

import { API_URL } from '../api';
import { getApiErrorMessage, getErrorMessage } from '@/lib/apiFeedback';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ConversationSummary {
  id: string;
  title: string;
  phone: string | null;
  driverId: string | null;
  lastMessageAt: string | null;
  driver?: { id: string; name: string; phone: string | null } | null;
  messages?: Array<{ id: string; body: string; direction: string; status: string; createdAt: string }>;
}

interface ChatMessage {
  id: string;
  direction: string;
  senderType: string;
  senderName: string | null;
  body: string;
  attachmentType: string | null;
  attachmentId: string | null;
  attachmentUrl: string | null;
  status: string;
  createdAt: string;
}

interface DriverOption {
  id: string;
  name: string;
  phone: string | null;
}

interface ShareTarget {
  id: string;
  label: string;
  sublabel?: string;
  type: 'invoice' | 'shipment';
  url: string;
}

interface AttachmentDraft {
  type: 'invoice' | 'shipment' | 'document';
  id: string;
  label: string;
  url: string;
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Envoi en cours…',
  sent: 'Envoyé',
  delivered: 'Délivré',
  read: 'Lu',
  failed: 'Échec d’envoi',
  received: 'Reçu',
};

function formatTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const sameDay = new Date().toDateString() === date.toDateString();
  return sameDay
    ? date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

function formatAmount(cents: number, currency?: string): string {
  return `${(Number(cents || 0) / 100).toFixed(2)} ${currency || 'MAD'}`;
}

export default function VNextMessages() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('conversation'));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversation, setConversation] = useState<ConversationSummary | null>(null);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<AttachmentDraft | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newDriverId, setNewDriverId] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [creating, setCreating] = useState(false);
  const [pickerKind, setPickerKind] = useState<'invoice' | 'shipment' | null>(null);
  const [pickerItems, setPickerItems] = useState<ShareTarget[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) setLoadingConversations(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/chat/conversations`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, 'Impossible de charger les conversations.'));
      }
      setConversations(json.data ?? []);
      setLoadError('');
    } catch (err: any) {
      if (!silent) setLoadError(getErrorMessage(err, 'Impossible de charger les conversations.'));
    } finally {
      if (!silent) setLoadingConversations(false);
    }
  }, []);

  const loadDrivers = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/fleet/drivers`);
      const json = await res.json().catch(() => ({}));
      if (res.ok) setDrivers(json.data ?? []);
    } catch {
      // Le sélecteur de chauffeurs reste vide, la saisie manuelle du numéro reste possible.
    }
  }, []);

  const loadMessages = useCallback(async (conversationId: string, silent = false) => {
    if (!silent) setLoadingMessages(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/chat/conversations/${conversationId}/messages`);
      const json = await res.json().catch(() => ({}));
      if (res.status === 404) {
        setSelectedId(null);
        setConversation(null);
        setMessages([]);
        return;
      }
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, 'Impossible de charger les messages.'));
      }
      setConversation(json.data?.conversation ?? null);
      setMessages(json.data?.messages ?? []);
      if (!silent) setLoadError('');
    } catch (err: any) {
      if (!silent) toast.error(getErrorMessage(err, 'Impossible de charger les messages.'));
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
    void loadDrivers();
    const timer = window.setInterval(() => void loadConversations(true), 10000);
    return () => window.clearInterval(timer);
  }, [loadConversations, loadDrivers]);

  useEffect(() => {
    if (!selectedId) {
      setConversation(null);
      setMessages([]);
      return;
    }
    void loadMessages(selectedId);
    const timer = window.setInterval(() => {
      void loadMessages(selectedId, true);
      void loadConversations(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [selectedId, loadMessages, loadConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedId]);

  const selectConversation = (id: string) => {
    setSelectedId(id);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('conversation', id);
      return next;
    }, { replace: true });
    setLoadError('');
  };

  const visibleDrivers = useMemo(
    () => drivers.filter(driver => driver.name?.trim() && driver.id),
    [drivers],
  );

  const createConversation = async () => {
    if (!newDriverId && newPhone.trim().length < 6) {
      toast.error('Choisissez un chauffeur ou saisissez un numéro WhatsApp valide.');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/chat/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newDriverId ? { driverId: newDriverId } : { phone: newPhone.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, 'Impossible de démarrer la conversation.'));
      }
      const id = json.data?.id;
      toast.success(json.data?.created ? 'Conversation créée.' : 'Conversation existante ouverte.');
      setNewOpen(false);
      setNewDriverId('');
      setNewPhone('');
      await loadConversations(true);
      if (id) selectConversation(id);
    } catch (err: any) {
      toast.error(getErrorMessage(err, 'Impossible de démarrer la conversation.'));
    } finally {
      setCreating(false);
    }
  };

  const sendMessage = async () => {
    if (!selectedId) return;
    const body = draft.trim();
    if (!body && !attachment) {
      toast.error('Écrivez un message ou joignez une facture / un trajet.');
      return;
    }
    setSending(true);
    try {
      const payload = {
        body: body || (attachment ? `Partage : ${attachment.label}` : ''),
        ...(attachment ? {
          attachmentType: attachment.type,
          attachmentId: attachment.id,
          attachmentUrl: attachment.url,
        } : {}),
      };
      const res = await fetch(`${API_URL}/api/v1/chat/conversations/${selectedId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, 'L’envoi du message a échoué.'));
      }
      setDraft('');
      setAttachment(null);
      toast.success(conversation?.phone ? 'Message envoyé au chauffeur.' : 'Message enregistré (aucun numéro WhatsApp sur cette conversation).');
      await loadMessages(selectedId, true);
      await loadConversations(true);
    } catch (err: any) {
      toast.error(getErrorMessage(err, 'L’envoi du message a échoué.'));
    } finally {
      setSending(false);
    }
  };

  const openPicker = async (kind: 'invoice' | 'shipment') => {
    setPickerKind(kind);
    setPickerItems([]);
    setPickerLoading(true);
    try {
      const endpoint = kind === 'invoice' ? '/api/v1/invoices' : '/api/v1/shipments?limit=50';
      const res = await fetch(`${API_URL}${endpoint}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(getApiErrorMessage(json, 'Impossible de charger la liste.'));
      }
      const raw: any[] = Array.isArray(json.data) ? json.data : [];
      const items: ShareTarget[] = kind === 'invoice'
        ? raw.map((invoice: any) => ({
            id: invoice.id,
            label: invoice.invoiceNumber || `Facture ${invoice.id.slice(0, 8)}`,
            sublabel: `${formatAmount(invoice.totalCents ?? invoice.balanceCents ?? 0, invoice.currency)} · ${invoice.status || ''}`,
            type: 'invoice',
            url: `/finance/invoices/${invoice.id}`,
          }))
        : raw.slice(0, 50).map((shipment: any) => ({
            id: shipment.id,
            label: shipment.reference || `Trajet ${shipment.id.slice(0, 8)}`,
            sublabel: shipmentStatusLabelFr(shipment.status),
            type: 'shipment',
            url: `/shipments/${shipment.id}`,
          }));
      setPickerItems(items);
    } catch (err: any) {
      toast.error(getErrorMessage(err, 'Impossible de charger la liste.'));
      setPickerKind(null);
    } finally {
      setPickerLoading(false);
    }
  };

  const pickTarget = (target: ShareTarget) => {
    setAttachment({ type: target.type, id: target.id, label: target.label, url: target.url });
    setPickerKind(null);
    if (!draft.trim()) {
      setDraft(target.type === 'invoice'
        ? `Bonjour, voici la facture ${target.label} :`
        : `Bonjour, voici le trajet ${target.label} :`);
    }
  };

  const selectedConversation = conversations.find(item => item.id === selectedId) ?? conversation;

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Messages</h1>
          <p className="text-sm text-muted-foreground">
            Échanges WhatsApp avec les chauffeurs : partagez une facture, un trajet ou une consigne sans passer par un groupe.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { void loadConversations(); if (selectedId) void loadMessages(selectedId, true); }}>
            <RefreshCw className="h-4 w-4" /> Actualiser
          </Button>
          <Button size="sm" onClick={() => setNewOpen(true)}>
            <Plus className="h-4 w-4" /> Nouvelle conversation
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[20rem_1fr]">
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardHeader className="border-b border-border py-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageCircle className="h-4 w-4 text-primary" />
              Conversations
            </CardTitle>
          </CardHeader>
          <CardContent className="min-h-0 flex-1 overflow-y-auto p-0">
            {loadingConversations && (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
              </div>
            )}
            {!loadingConversations && loadError && (
              <div className="flex items-center gap-2 p-4 text-sm text-destructive">
                <CircleAlert className="h-4 w-4" /> {loadError}
              </div>
            )}
            {!loadingConversations && !loadError && conversations.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">
                Aucune conversation. Démarrez-en une avec un chauffeur.
              </div>
            )}
            {conversations.map(item => {
              const last = item.messages?.[0];
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectConversation(item.id)}
                  className={cn(
                    'flex w-full flex-col gap-1 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/40',
                    active && 'bg-primary/10 hover:bg-primary/10',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{item.title}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{formatTime(item.lastMessageAt || item.messages?.[0]?.createdAt || null)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted-foreground">
                      {last ? `${last.direction === 'outbound' ? 'Vous : ' : ''}${last.body}` : item.phone || 'Aucun message'}
                    </span>
                    {last?.status === 'failed' && <CircleAlert className="h-3.5 w-3.5 shrink-0 text-destructive" aria-label="Échec d’envoi" />}
                    {last?.status === 'pending' && <Clock className="h-3.5 w-3.5 shrink-0 text-warning" aria-label="Envoi en cours" />}
                  </span>
                </button>
              );
            })}
          </CardContent>
        </Card>

        <Card className="flex min-h-0 flex-col overflow-hidden">
          {!selectedId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center text-muted-foreground">
              <MessageCircle className="h-10 w-10 opacity-60" />
              <p className="text-sm">Sélectionnez une conversation ou démarrez-en une nouvelle.</p>
            </div>
          ) : (
            <>
              <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border py-3">
                <div className="min-w-0">
                  <CardTitle className="truncate text-base">{selectedConversation?.title || 'Conversation'}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {selectedConversation?.phone ? `WhatsApp +${selectedConversation.phone}` : 'Pas de numéro WhatsApp — messages visibles uniquement dans l’application'}
                  </p>
                </div>
                <Badge variant="secondary" className="shrink-0">
                  {selectedConversation?.phone ? 'WhatsApp' : 'Applications uniquement'}
                </Badge>
              </CardHeader>

              <CardContent className="min-h-0 flex-1 overflow-y-auto bg-muted/20 p-4" aria-live="polite">
                {loadingMessages && messages.length === 0 && (
                  <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Chargement des messages…
                  </div>
                )}
                {!loadingMessages && messages.length === 0 && (
                  <p className="py-10 text-center text-sm text-muted-foreground">Aucun message pour le moment.</p>
                )}
                <div className="space-y-3">
                  {messages.map(message => {
                    const outbound = message.direction === 'outbound';
                    return (
                      <div key={message.id} className={cn('flex', outbound ? 'justify-end' : 'justify-start')}>
                        <div
                          className={cn(
                            'max-w-[80%] rounded-lg border px-3 py-2 text-sm shadow-sm',
                            outbound
                              ? 'border-primary/30 bg-primary text-primary-foreground'
                              : 'border-border bg-card text-foreground',
                          )}
                        >
                          {!outbound && (
                            <p className="mb-1 text-[11px] font-semibold opacity-80">{message.senderName || 'Chauffeur'}</p>
                          )}
                          {message.attachmentUrl && (
                            <button
                              type="button"
                              onClick={() => navigate(message.attachmentUrl!)}
                              className={cn(
                                'mb-1.5 flex items-center gap-1.5 rounded border px-2 py-1 text-xs underline-offset-2 hover:underline',
                                outbound ? 'border-primary-foreground/40' : 'border-border',
                              )}
                            >
                              {message.attachmentType === 'invoice' ? <Receipt className="h-3.5 w-3.5" /> : message.attachmentType === 'shipment' ? <Truck className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                              Ouvrir {message.attachmentType === 'invoice' ? 'la facture' : message.attachmentType === 'shipment' ? 'le trajet' : 'le document'}
                            </button>
                          )}
                          <p className="whitespace-pre-wrap break-words">{message.body}</p>
                          <div className={cn('mt-1 flex items-center justify-end gap-1 text-[10px]', outbound ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                            <span>{formatTime(message.createdAt)}</span>
                            {outbound && (
                              <>
                                <span>·</span>
                                <span className={cn(message.status === 'failed' && 'text-destructive')}>
                                  {STATUS_LABEL[message.status] || message.status}
                                </span>
                                {message.status === 'sent' && <Check className="h-3 w-3" aria-hidden="true" />}
                                {message.status === 'delivered' && <CheckCheck className="h-3 w-3" aria-hidden="true" />}
                                {message.status === 'read' && <CheckCheck className="h-3 w-3 text-info" aria-hidden="true" />}
                                {message.status === 'pending' && <Clock className="h-3 w-3" aria-hidden="true" />}
                                {message.status === 'failed' && <CircleAlert className="h-3 w-3" aria-hidden="true" />}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              </CardContent>

              <div className="border-t border-border p-3">
                {attachment && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2">
                      <Paperclip className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{attachment.type === 'invoice' ? 'Facture' : 'Trajet'} : {attachment.label}</span>
                    </span>
                    <button type="button" onClick={() => setAttachment(null)} aria-label="Retirer la pièce jointe" className="text-muted-foreground hover:text-foreground">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <div className="mb-2 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void openPicker('invoice')} disabled={!selectedId}>
                    <Receipt className="h-3.5 w-3.5" /> Partager une facture
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => void openPicker('shipment')} disabled={!selectedId}>
                    <Truck className="h-3.5 w-3.5" /> Partager un trajet
                  </Button>
                </div>
                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendMessage();
                      }
                    }}
                    placeholder="Écrire un message au chauffeur… (Entrée pour envoyer, Maj+Entrée pour un saut de ligne)"
                    className="flex min-h-[2.5rem] w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    aria-label="Message"
                  />
                  <Button onClick={() => void sendMessage()} disabled={sending || (!draft.trim() && !attachment)}>
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Envoyer
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      </div>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvelle conversation</DialogTitle>
            <DialogDescription>
              Une conversation par chauffeur : le message part sur son WhatsApp au lieu d’être partagé à tout le groupe.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Chauffeur</Label>
              <Select value={newDriverId} onValueChange={value => { setNewDriverId(value); if (value) setNewPhone(''); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Choisir un chauffeur" />
                </SelectTrigger>
                <SelectContent>
                  {visibleDrivers.map(driver => (
                    <SelectItem key={driver.id} value={driver.id}>
                      {driver.name}{driver.phone ? ` · ${driver.phone}` : ' · sans numéro'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Ou numéro WhatsApp</Label>
              <Input
                type="tel"
                placeholder="+212 6 00 00 00 00"
                value={newPhone}
                onChange={e => { setNewPhone(e.target.value); if (e.target.value.trim()) setNewDriverId(''); }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewOpen(false)} disabled={creating}>Annuler</Button>
            <Button onClick={() => void createConversation()} disabled={creating}>
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              Démarrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pickerKind} onOpenChange={open => { if (!open) setPickerKind(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pickerKind === 'invoice' ? 'Partager une facture' : 'Partager un trajet'}</DialogTitle>
            <DialogDescription>
              Le chauffeur recevra un lien vers {pickerKind === 'invoice' ? 'la facture' : 'le trajet'} dans le message.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto rounded-md border border-border">
            {pickerLoading && (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
              </div>
            )}
            {!pickerLoading && pickerItems.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucun élément disponible.</p>
            )}
            {!pickerLoading && pickerItems.map(item => (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                onClick={() => pickTarget(item)}
                className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-muted/40"
              >
                <span className="font-medium">{item.label}</span>
                {item.sublabel && <span className="shrink-0 text-xs text-muted-foreground">{item.sublabel}</span>}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
