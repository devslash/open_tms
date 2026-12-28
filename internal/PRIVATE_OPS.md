# PRIVATE OPS — Fleetexia (admin/dev)

> Document privé (ne pas partager au client). À garder dans `internal/`.

## 1) Flux one-shot (objectif)

### Release (dev -> images)
```powershell
./deploy/release-tag.ps1 vX.Y.Z
```
- crée le tag git et le push
- GitHub Actions (`publish-images.yml`) build/push les images GHCR :
  - `ghcr.io/<owner>/open_tms-backend:vX.Y.Z`
  - `ghcr.io/<owner>/open_tms-frontend:vX.Y.Z`

### Mise à jour flotte (admin -> clients)
```powershell
./deploy/update-all.ps1 vX.Y.Z
```
- lit `deploy/instances.txt` (non commité)
- SSH sur chaque instance
- exécute le update one-shot distant (`--pull` recommandé)

### Mise à jour une seule instance
```bash
./deploy/update-remote.sh user@client-vps /opt/fleetexia vX.Y.Z --pull
```

## 2) Sécurité avant update (obligatoire)

Le script `update-instance.sh` exécute automatiquement `preflight-instance.sh` avant toute mise à jour.

Contrôles bloquants :
- Docker / Docker Compose v2 disponibles
- `deploy/.env` présent
- secrets/vars requis présents (`POSTGRES_PASSWORD`, `JWT_SECRET`, `CREDENTIALS_ENCRYPTION_KEY`, `PUBLIC_URL`, `CORS_ORIGINS`, `VITE_API_URL`)
- DB joignable (si stack déjà en place)
- ref git cible existante
- en mode `--pull` : `BACKEND_IMAGE` et `FRONTEND_IMAGE` configurés

Contrôles d’alerte :
- working tree git sale (tracked changes)
- espace disque faible
- backend pas healthy avant update
- statut migrations Prisma affiché (informatif)

Check manuel (sans update) :
```bash
./deploy/check-instance.sh --pull --ref vX.Y.Z
```
Check flotte (poste admin) :
```powershell
./deploy/check-all.ps1 vX.Y.Z
```

## 3) Sécurité migrations / updates

### Règles migrations (non négociables)
- Migrations **additives** uniquement en prod (expand/contract).
- Pas de suppression/rename destructive dans la même release que le code qui dépend encore de l’ancien schéma.
- Ordre sûr : ajouter colonne/table/index -> déployer code compatible -> backfill -> supprimer ancien schéma plus tard.
- Toute migration doit passer en staging sur dump réel avant flotte.

### Séquence update (ce que fait le script)
1. Preflight
2. Backup DB (format custom `.dump`, vérifié par `pg_restore --list`)
3. Fetch + checkout du tag/ref
4. Pull images (`--pull`) ou build local
5. `docker compose up -d --remove-orphans`
6. Healthcheck `/health` (échec => message rollback)

### Rollback
- Code/images : relancer `./deploy/update-instance.sh --pull <tag_precedent>`
- Si migration destructive/état incohérent : restore DB
  ```bash
  ./deploy/restore-db.sh --yes /path/to/backup-YYYYMMDD-HHMMSS.dump
  ```

## 4) Backups client (politique)

### Format
- Backup PostgreSQL en **custom format** (`pg_dump -Fc`) : `backup-*.dump`
- Vérification intégrité automatique (`pg_restore --list`) avant validation
- Rétention locale : `BACKUP_KEEP` (défaut 14)

### Commandes
```bash
./deploy/backup-db.sh /var/backups/fleetexia
./deploy/restore-db.sh --yes /var/backups/fleetexia/backup-YYYYMMDD-HHMMSS.dump
```

### Planification (VPS)
Cron exemple : `deploy/backup.cron.example`
```cron
30 3 * * * cd /opt/fleetexia && ./deploy/backup-db.sh /var/backups/fleetexia >> /var/log/fleetexia-backup.log 2>&1
```

### Règles
- Tester une restauration sur environnement de contrôle régulièrement.
- Copier les backups hors VPS (stockage externe/chiffré) pour reprise après sinistre.
- Ne jamais partager un dump entre clients.
- Avant update sensible : backup frais + confirmation restore possible.

## 5) Checklist avant update client

- [ ] Tag release créé et images GHCR publiées (CI verte)
- [ ] Notes de migration lues (pas de breaking DB)
- [ ] `check-instance.sh` / `check-all.ps1` OK
- [ ] Backup récent confirmé
- [ ] Fenêtre de changement communiquée si nécessaire
- [ ] Mode `--pull` prêt (GHCR login/token lecture packages si privé)
- [ ] Commande rollback connue (`tag_precedent`)

## 6) Checklist après update

- [ ] `deploy/status-instance.sh` OK
- [ ] `/health` = ok, `/ready` = ready
- [ ] backend + worker stables (logs)
- [ ] test métier rapide (login, création/modif, document)
- [ ] pas d’erreurs queue/DLQ en hausse anormale

## 7) Installation nouveau client (one-shot)

```bash
git clone https://github.com/devslash/open_tms.git fleetexia
cd fleetexia
./deploy/install-instance.sh
# éditer deploy/.env (PUBLIC_URL/CORS_ORIGINS/VITE_API_URL, TLS)
# redémarrer si .env modifié
# bootstrap admin + activation licence
```

Pour les updates suivantes : toujours `--pull` (léger).

## 8) Inventaire instances (privé)

`deploy/instances.txt` (non commité) :
```txt
# ssh_target<TAB>remote_dir<TAB>mode_flag
root@client-a-vps	/opt/fleetexia-client-a	--pull
root@client-b-vps	/opt/fleetexia-client-b	--pull
```

## 9) Sécurité minimum à garder

- Secrets forts générés (install script) ; jamais de secrets par défaut en prod.
- `TRUST_PROXY=true` derrière Caddy/proxy.
- CORS strict (origine exacte).
- Pas d’exposition DB publique.
- Accès SSH par clé, user dédié, pas de password partagé.
- GHCR token en lecture seule pour pull sur VPS client.
- Sauvegardes + test de restore.
- Migrations additives seulement.
