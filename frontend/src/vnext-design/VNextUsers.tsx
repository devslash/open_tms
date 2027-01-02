import React, { useEffect, useState } from 'react';
import { Loader2, KeyRound, Power } from 'lucide-react';

import { API_URL } from '../api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

interface InternalUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  active: boolean;
  authProvider: string | null;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
  roles: { id: string; name: string }[];
  createdAt: string;
}

function Banner({ variant, message }: { variant: 'success' | 'error'; message: string }) {
  const tone =
    variant === 'success'
      ? 'border-success/30 bg-success/10 text-success'
      : 'border-destructive/30 bg-destructive/10 text-destructive';
  return <div className={`rounded-md border p-3 text-sm ${tone}`}>{message}</div>;
}

export default function VNextUsers() {
  const [users, setUsers] = useState<InternalUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resetTarget, setResetTarget] = useState<InternalUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/v1/users`);
      const json = await res.json();
      if (json.error) setError(json.error);
      else setUsers(json.data || []);
    } catch (err: any) {
      setError(err.message || 'Échec du chargement des utilisateurs');
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function doReset() {
    if (!resetTarget) return;
    setResetBusy(true);
    setResetError('');
    try {
      const res = await fetch(`${API_URL}/api/v1/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword }),
      });
      const json = await res.json();
      if (json.error) {
        setResetError(json.error);
      } else {
        setResetSuccess(`Mot de passe réinitialisé pour ${resetTarget.email}. Communiquez-le de façon sécurisée.`);
        setResetTarget(null);
        setNewPassword('');
        load();
      }
    } catch (err: any) {
      setResetError(err.message || 'Échec de la réinitialisation du mot de passe');
    }
    setResetBusy(false);
  }

  async function toggleActive(u: InternalUser) {
    const next = !u.active;
    try {
      await fetch(`${API_URL}/api/v1/users/${u.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: next }),
      });
      load();
    } catch {
      // swallowed - next load will show actual state
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Utilisateurs internes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gérez les comptes du personnel TMS. Réinitialisez un mot de passe en cas de blocage.
          </p>
        </div>
      </div>

      {error && <Banner variant="error" message={error} />}
      {resetSuccess && <Banner variant="success" message={resetSuccess} />}

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Rôles</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Dernière connexion</TableHead>
                  <TableHead className="w-56">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map(u => (
                  <TableRow key={u.id}>
                    <TableCell>{u.firstName} {u.lastName}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell>
                      {u.roles.length === 0 ? (
                        <span className="text-sm text-muted-foreground">Aucun rôle</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map(r => (
                            <Badge key={r.id} variant="info">{r.name}</Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.active ? 'success' : 'secondary'}>
                        {u.active ? 'Actif' : 'Désactivé'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '-'}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => setResetTarget(u)}>
                          <KeyRound className="h-3 w-3" />
                          Réinitialiser le mot de passe
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => toggleActive(u)}>
                          <Power className="h-3 w-3" />
                          {u.active ? 'Désactiver' : 'Réactiver'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {users.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">Aucun utilisateur.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!resetTarget} onOpenChange={open => !open && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Réinitialiser le mot de passe for {resetTarget?.email}</DialogTitle>
            <DialogDescription>
              Choisissez un mot de passe temporaire. Transmettez-le à l'utilisateur par un canal sécurisé ; il pourra le changer après connexion.
            </DialogDescription>
          </DialogHeader>
          {resetError && <Banner variant="error" message={resetError} />}
          <div className="space-y-2">
            <Label>Nouveau mot de passe</Label>
            <Input
              type="text"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="Au moins 8 caractères, majuscule/minuscule/chiffre"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetTarget(null)}>Annuler</Button>
            <Button variant="gradient" onClick={doReset} disabled={resetBusy || newPassword.length < 8}>
              {resetBusy ? 'Resetting...' : 'Réinitialiser le mot de passe'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
