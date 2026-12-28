# Internal (owner-only)

Ce dossier contient les fichiers privés / marketing / notes internes.

## À supprimer sur un VPS client (clone instance)

```bash
rm -rf internal
```

Cela retire :
- landing page marketing (`internal/www`)
- notes/archives internes (`internal/archive`, `internal/roadmap.md`)
- docs ops privés (`internal/PRIVATE_OPS.md`)

Le TMS (backend/frontend/deploy) fonctionne sans ce dossier.

Nettoyage complet (optionnel) sur VPS client :
```bash
./deploy/prepare-client-clone.sh --yes
```
