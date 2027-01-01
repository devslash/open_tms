import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Home } from 'lucide-react';

import { Button } from '@/components/ui/button';

/** Fallback inside the authenticated layout so unknown URLs never render a blank page. */
export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Compass className="h-7 w-7" />
      </span>
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Page introuvable</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          L’adresse demandée n’existe pas ou a été déplacée. Utilisez le menu pour rejoindre une section de
          l’application.
        </p>
      </div>
      <Button asChild variant="gradient">
        <Link to="/">
          <Home className="h-4 w-4" />
          Retour au tableau de bord
        </Link>
      </Button>
    </div>
  );
}
