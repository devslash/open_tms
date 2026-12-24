/**
 * Issue a public share link for a shipment.
 *
 * Two steps. Pick what the recipient can see and how long the link lasts, then read back the URL
 * and the access code. The access code is only ever shown on that second step: the server keeps a
 * hash of it, so once this dialog closes it cannot be retrieved, only replaced.
 */

import { useState } from 'react';
import { Check, Copy, Link2, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import {
  SHIPMENT_SHARE_SECTIONS,
  SHIPMENT_SHARE_SECTION_LABELS,
  SHIPMENT_SHARE_SECTION_DESCRIPTIONS,
  ShipmentShareSection,
} from '@open-tms/shared';
import { API_URL } from '../api';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';

const DURATION_OPTIONS = [
  { value: '7', label: '7 jours' },
  { value: '14', label: '14 jours' },
  { value: '30', label: '30 jours' },
  { value: '90', label: '90 jours' },
];

const DEFAULT_SECTIONS: ShipmentShareSection[] = ['overview', 'events'];

interface IssuedLink {
  url: string;
  accessCode: string;
}

interface ShareShipmentDialogProps {
  shipmentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a link is issued so the Shared links tab can refresh. */
  onIssued?: () => void;
}

export function ShareShipmentDialog({
  shipmentId,
  open,
  onOpenChange,
  onIssued,
}: ShareShipmentDialogProps) {
  const [sections, setSections] = useState<ShipmentShareSection[]>(DEFAULT_SECTIONS);
  const [days, setDays] = useState('14');
  const [label, setLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [issued, setIssued] = useState<IssuedLink | null>(null);

  const toggleSection = (section: ShipmentShareSection, checked: boolean) => {
    setSections((current) =>
      checked ? [...current, section] : current.filter((s) => s !== section)
    );
  };

  const reset = () => {
    setSections(DEFAULT_SECTIONS);
    setDays('14');
    setLabel('');
    setIssued(null);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const expiresAt = new Date(Date.now() + Number(days) * 86_400_000).toISOString();
      const res = await fetch(`${API_URL}/api/v1/shipments/${shipmentId}/share-links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sections, expiresAt, label: label.trim() || null }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        toast.error(json.error || 'Impossible de créer le lien de partage');
        return;
      }
      setIssued({ url: json.data.url, accessCode: json.data.accessCode });
      onIssued?.();
    } catch {
      toast.error('Impossible de créer le lien de partage');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        {issued ? (
          <IssuedLinkPanel issued={issued} onDone={() => handleOpenChange(false)} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Partager ce voyage</DialogTitle>
              <DialogDescription>
                Toute personne disposant du lien et du code d’accès peut voir les sections
                sélectionnées. Les finances, les documents douaniers et l’activité interne ne sont
                jamais partagés.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6">
              <div className="space-y-3">
                <Label>Ce que le destinataire peut voir</Label>
                <div className="space-y-3">
                  {SHIPMENT_SHARE_SECTIONS.map((section) => (
                    <div key={section} className="flex items-start gap-3">
                      <Checkbox
                        id={`share-section-${section}`}
                        checked={sections.includes(section)}
                        onCheckedChange={(checked) => toggleSection(section, checked === true)}
                        className="mt-1"
                      />
                      <div className="space-y-0.5">
                        <Label
                          htmlFor={`share-section-${section}`}
                          className="cursor-pointer font-medium"
                        >
                          {SHIPMENT_SHARE_SECTION_LABELS[section]}
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          {SHIPMENT_SHARE_SECTION_DESCRIPTIONS[section]}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                {sections.length === 0 && (
                  <p className="text-xs text-destructive">Sélectionnez au moins une section à partager.</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="share-duration">Le lien expire après</Label>
                  <Select value={days} onValueChange={setDays}>
                    <SelectTrigger id="share-duration">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DURATION_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="share-label">Note (facultatif)</Label>
                  <Input
                    id="share-label"
                    value={label}
                    maxLength={120}
                    placeholder="Pour qui"
                    onChange={(e) => setLabel(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                Annuler
              </Button>
              <Button onClick={handleSubmit} disabled={submitting || sections.length === 0}>
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Link2 className="h-4 w-4" />
                )}
                Créer le lien
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function IssuedLinkPanel({ issued, onDone }: { issued: IssuedLink; onDone: () => void }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Lien prêt</DialogTitle>
        <DialogDescription>
          Envoyez le lien et le code d’accès séparément. Le code n’est affiché qu’une seule fois et
          ne peut pas être consulté à nouveau.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <CopyableField label="Lien" value={issued.url} />
        <Separator />
        <CopyableField label="Code d’accès" value={issued.accessCode} mono />
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Le destinataire saisit son adresse e-mail avec le code, et chaque tentative est enregistrée
          sur le voyage.
        </p>
      </div>

      <DialogFooter>
        <Button onClick={onDone}>Terminé</Button>
      </DialogFooter>
    </>
  );
}

function CopyableField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Impossible de copier dans le presse-papiers');
    }
  };

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input readOnly value={value} className={mono ? 'font-mono tracking-widest' : undefined} />
        <Button variant="outline" size="icon" onClick={copy} aria-label={`Copier ${label}`}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}
