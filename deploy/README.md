# Deploy / Ops (one-shot)

Objectif : **dev -> push tag -> update instances en 1 commande**.

## Flux recommandé (léger, rapide)

1. **Développer / merger sur `main`**.
2. **Créer un tag release** (publie les images GHCR via GitHub Actions) :
   ```powershell
   ./deploy/release-tag.ps1 v1.2.3
   ```
3. **Mettre à jour toutes les instances clientes** (one-shot, pull des images pré-buildées) :
   ```powershell
   ./deploy/update-all.ps1 v1.2.3
   ```
   Inventaire : copier `deploy/instances.example.txt` vers `deploy/instances.txt` (non commité).

Mise à jour d'une seule instance :
```bash
./deploy/update-remote.sh user@client-vps /opt/fleetexia v1.2.3 --pull
```

## Installation one-shot (nouveau client)

Sur le VPS client :
```bash
git clone https://github.com/devslash/open_tms.git fleetexia
cd fleetexia
./deploy/install-instance.sh
```
Puis éditer `deploy/.env` (URLs publiques), redémarrer si besoin, créer l'admin.

Mode le plus léger en prod : utiliser les images GHCR pré-buildées (`BACKEND_IMAGE`/`FRONTEND_IMAGE`/`IMAGE_TAG` dans `deploy/.env`) + `update-instance.sh --pull`.

Regle instance : **client = BUILD_PROFILE=client (defaut, instance vide + bootstrap-admin)** ; **demo = BUILD_PROFILE=demo + seed explicite destructif**. Le profil est fige au build (rebuild image pour changer).

## Mise à jour locale sur le serveur

```bash
./deploy/update-instance.sh --pull v1.2.3   # rapide (pull images)
./deploy/update-instance.sh v1.2.3          # fallback (build sur serveur)
```

Le script fait : preflight -> backup DB -> checkout tag -> pull/build -> restart -> healthcheck -> message de rollback si échec.

## Check avant update

```bash
./deploy/check-instance.sh --pull --ref v1.2.3
```

## Backup / restore / status

```bash
./deploy/backup-db.sh [output-dir]      # dump custom .dump (vérifié)
./deploy/restore-db.sh --yes path/to/backup.dump
./deploy/status-instance.sh
./deploy/logs-instance.sh
```

Planifier les backups (voir `backup.cron.example`). Guide privé admin : `internal/PRIVATE_OPS.md`.

## Notes

- Garder `deploy/.env` privé (`chmod 600`), jamais commité.
- Une instance = un dossier + un `.env` + un `COMPOSE_PROJECT_NAME` + des ports uniques.
- Pour TLS/Caddy : `TRUST_PROXY=true`, profil `tls` (voir `docs/DEPLOY_VPS.md`).
- Rollback : `./deploy/update-instance.sh --pull <tag-precedent>` (ou restore dump si migration destructive).
