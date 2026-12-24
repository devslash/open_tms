/**
 * Upload a file into the documents registry (POST /api/v1/documents/upload).
 *
 * The file is stored as a GeneratedDocument of type "attachment" and can be
 * linked to a shipment, order, carrier or customer. Entity options are loaded
 * by the parent so the dialog and the documents table share one fetch.
 */

import { useEffect, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL } from '../api';
import { readApiError } from '@/lib/apiFeedback';
import { Button } from '@/components/ui/button';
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

export interface EntityOption {
  id: string;
  label: string;
}

export interface EntityOptions {
  shipment: EntityOption[];
  order: EntityOption[];
  carrier: EntityOption[];
  customer: EntityOption[];
}

export interface InitialEntity {
  kind: 'shipment' | 'order' | 'carrier' | 'customer';
  id: string;
  label: string;
}

type EntityKind = 'none' | 'shipment' | 'order' | 'carrier' | 'customer';

const ENTITY_LABELS: Record<Exclude<EntityKind, 'none'>, string> = {
  shipment: 'Voyage',
  order: 'Commande',
  carrier: 'Transporteur',
  customer: 'Client',
};

// Multipart field name expected by the backend for each association.
const ENTITY_FIELDS: Record<Exclude<EntityKind, 'none'>, string> = {
  shipment: 'shipmentId',
  order: 'orderId',
  carrier: 'carrierId',
  customer: 'customerId',
};

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export function UploadDocumentDialog({
  open,
  onOpenChange,
  onUploaded,
  entityOptions,
  initialEntity,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploaded: () => void;
  entityOptions: EntityOptions;
  /** Pre-selected association (e.g. the shipment when opened from a shipment page). */
  initialEntity?: InitialEntity;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [entityKind, setEntityKind] = useState<EntityKind>('none');
  const [entityId, setEntityId] = useState('');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  // Start from a clean form every time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setFile(null);
    setEntityKind(initialEntity?.kind ?? 'none');
    setEntityId(initialEntity?.id ?? '');
    setNotes('');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const baseOptions = entityKind === 'none' ? [] : entityOptions[entityKind];
  const options =
    entityKind !== 'none' && initialEntity?.kind === entityKind && !baseOptions.some((o) => o.id === initialEntity.id)
      ? [{ id: initialEntity.id, label: initialEntity.label }, ...baseOptions]
      : baseOptions;
  const needsEntity = entityKind !== 'none' && !entityId;
  const canSubmit = !!file && !needsEntity && !uploading;

  const submit = async () => {
    if (!file || uploading) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('Le fichier dépasse la taille maximale de 50 Mo.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      if (entityKind !== 'none' && entityId) {
        form.append(ENTITY_FIELDS[entityKind], entityId);
      }
      if (notes.trim()) form.append('notes', notes.trim());

      const res = await fetch(`${API_URL}/api/v1/documents/upload`, { method: 'POST', body: form });
      if (!res.ok) {
        setError(await readApiError(res, 'Impossible de téléverser le document'));
        return;
      }
      toast.success('Document téléversé');
      onUploaded();
      onOpenChange(false);
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion puis réessayez.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!uploading) onOpenChange(next); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Téléverser un document</DialogTitle>
          <DialogDescription>
            Ajoutez un document au registre (PDF, image, tableau…). Vous pouvez le rattacher à un
            voyage, une commande, un transporteur ou un client.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="doc-upload-file">Fichier</Label>
            <Input
              id="doc-upload-file"
              type="file"
              disabled={uploading}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setError('');
              }}
            />
            <p className="text-xs text-muted-foreground">Taille maximale : 50 Mo.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="doc-upload-entity">Rattacher à</Label>
              <Select
                value={entityKind}
                onValueChange={(value) => {
                  setEntityKind(value as EntityKind);
                  setEntityId('');
                }}
                disabled={uploading}
              >
                <SelectTrigger id="doc-upload-entity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Aucune entité</SelectItem>
                  <SelectItem value="shipment">Voyage</SelectItem>
                  <SelectItem value="order">Commande</SelectItem>
                  <SelectItem value="carrier">Transporteur</SelectItem>
                  <SelectItem value="customer">Client</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {entityKind !== 'none' && (
              <div className="space-y-2">
                <Label htmlFor="doc-upload-entity-id">{ENTITY_LABELS[entityKind]}</Label>
                <Select value={entityId} onValueChange={setEntityId} disabled={uploading || options.length === 0}>
                  <SelectTrigger id="doc-upload-entity-id">
                    <SelectValue placeholder={options.length === 0 ? 'Aucun élément disponible' : 'Sélectionner…'} />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="doc-upload-notes">Note (facultatif)</Label>
            <Input
              id="doc-upload-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex. : CMR signé, facture fournisseur…"
              disabled={uploading}
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={uploading}>
            Annuler
          </Button>
          <Button variant="gradient" onClick={submit} disabled={!canSubmit}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? 'Téléversement…' : 'Téléverser'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
