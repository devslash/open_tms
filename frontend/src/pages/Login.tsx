import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { BRAND } from '@open-tms/shared';

import { API_URL } from '../api';
import { useTheme } from '../ThemeProvider';
import { Logo } from '@/components/brand/Logo';
import { SolutionPresentationLink } from '@/components/SolutionPresentationLink';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo') || '/';
  const { hasLogo, logoUrl, systemName } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();

      if (json.error || !json.data?.token) {
        setError(json.error || 'Échec de la connexion. Veuillez réessayer.');
      } else {
        localStorage.setItem('auth_token', json.data.token);
        localStorage.setItem('auth_user', JSON.stringify(json.data.user));
        navigate(returnTo, { replace: true });
      }
    } catch {
      setError('Erreur réseau. Veuillez réessayer.');
    }
    setLoading(false);
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background bg-shell-gradient px-4 py-12 font-sans text-foreground">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[720px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-[120px]" />
      <Card className="relative w-full max-w-md border-border/50 bg-card/80 backdrop-blur-xl shadow-2xl">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex flex-col items-center gap-4">
            {hasLogo && logoUrl ? (
              <>
                <img src={logoUrl} alt={systemName} className="h-12 w-auto" />
                <h1 className="text-2xl font-bold tracking-tight">{systemName || BRAND.name}</h1>
              </>
            ) : (
              <>
                <Logo size="lg" />
                <h1 className="sr-only">{BRAND.name}</h1>
                {systemName && systemName !== BRAND.name && (
                  <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-3 py-1 text-xs font-medium text-muted-foreground">
                    {systemName}
                  </span>
                )}
              </>
            )}
            <p className="text-sm text-muted-foreground">{BRAND.signature}</p>
          </div>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="on" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
                autoComplete="username"
                placeholder="you@company.com"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="login-password">Mot de passe</Label>
              <Input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Saisissez votre mot de passe"
              />
            </div>
            <Button
              type="submit"
              variant="gradient"
              className="w-full"
              size="lg"
              disabled={loading || !email || !password}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? 'Connexion…' : 'Se connecter'}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm">
            <Link
              to="/forgot-password"
              className="text-muted-foreground transition-colors hover:text-primary"
            >
Mot de passe oublié ?
            </Link>
          </div>

          <div className="mt-4 border-t border-border pt-4 text-center">
            <SolutionPresentationLink />
          </div>
        </CardContent>
      </Card>
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-xs text-muted-foreground">
        <Link to="/carrier-portal/login" className="transition-colors hover:text-primary">
          Espace transporteur
        </Link>
        <span className="mx-2 opacity-50">·</span>
        <Link to="/customer-portal/login" className="transition-colors hover:text-primary">
          Espace client
        </Link>
      </div>
    </div>
  );
}
