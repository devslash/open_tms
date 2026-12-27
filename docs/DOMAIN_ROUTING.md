# Routage des domaines Fleetexia

Objectif : séparer clairement le site marketing (landing) des instances applicatives (démo / clients).

## Principe

| Domaine | Rôle | Hébergement | Source |
|---|---|---|---|
| `fleetexia.com` | Landing page publique | Firebase Hosting (`www/`) | `www/` (site marketing) |
| `www.fleetexia.com` | Alias vers la landing | Firebase Hosting | redirection/alias vers `fleetexia.com` |
| `demo.fleetexia.com` | Instance démo Fleetexia (app) | VPS + Docker Compose + Caddy | stack `docker-compose.prod.yml` |
| `<client>.fleetexia.com` (ex. `acme.fleetexia.com`) | Instance client dédiée | VPS + Docker Compose + Caddy | stack `docker-compose.prod.yml` (une instance par client) |

## Règles

- La landing page ne doit jamais héberger l'application.
- Chaque instance (démo ou client) a son propre sous-domaine, son propre déploiement et ses propres données.
- Ne pas exposer de port d'instance sur le domaine racine.
- Les liens marketing pointent vers `https://demo.fleetexia.com` pour la démo et vers `mailto:contact@fleetexia.com` pour le contact/licence.

## Configuration landing (fleetexia.com)

Le dossier `www/` est le site marketing (Vite/React), déployé sur Firebase Hosting.

```bash
cd www
npm ci
npm run build
firebase deploy --only hosting
```

Dans Firebase Hosting, connecter les domaines personnalisés :
- `fleetexia.com` (principal)
- `www.fleetexia.com` (redirection vers le domaine principal)

## Configuration instance (demo / client)

Chaque instance applicative utilise `docker-compose.prod.yml` + le profil `tls` (Caddy).

Exemple démo (`deploy/.env`) :

```env
CADDY_SITE_ADDRESS=demo.fleetexia.com
PUBLIC_URL=https://demo.fleetexia.com
CORS_ORIGINS=https://demo.fleetexia.com
VITE_API_URL=https://demo.fleetexia.com
```

Exemple client :

```env
CADDY_SITE_ADDRESS=acme.fleetexia.com
PUBLIC_URL=https://acme.fleetexia.com
CORS_ORIGINS=https://acme.fleetexia.com
VITE_API_URL=https://acme.fleetexia.com
```

Puis :

```bash
docker compose --env-file deploy/.env -f docker-compose.prod.yml --profile tls up -d --build
```

## DNS (exemple)

- `fleetexia.com` / `www` : gérés par Firebase Hosting (enregistrements fournis par Firebase).
- `demo.fleetexia.com` : `A`/`AAAA` vers l'IP du VPS démo.
- `<client>.fleetexia.com` : `A`/`AAAA` vers l'IP du VPS de l'instance client (ou du reverse proxy dédié).

## Vérifications

- `https://fleetexia.com` affiche la landing page marketing.
- `https://demo.fleetexia.com` affiche l'application Fleetexia (instance démo).
- Une instance client n'est accessible que sur son sous-domaine dédié.
- Les certificats TLS sont valides sur chaque domaine/sous-domaine.
