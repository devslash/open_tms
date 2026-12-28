# Déploiement Fleetexia sur un VPS (démo)

Guide pas à pas pour installer la stack complète (PostgreSQL, API, frontend) sur un VPS
Linux avec Docker. Trois modes sont possibles :

- **Mode direct (sans TLS)** : accès par IP, ports 8080 (interface) et 3001 (API). Le plus
  rapide pour une démo. Le navigateur affiche « non sécurisé » et certains navigateurs
  désactivent le presse-papiers ou la géolocalisation en HTTP ; suffisant pour une démo.
- **Mode TLS (recommandé dès qu'un nom de domaine pointe sur le VPS)** : Caddy termine
  TLS sur les ports 80/443, l'interface et l'API partagent la même origine, et les
  certificats sont automatiques (Let's Encrypt).
- **Derrière un Caddy déjà présent sur l'hôte** (VPS mutualisé) : le compose n'expose que
  des ports locaux et le Caddy existant fait le reverse proxy du sous-domaine (voir étape 8).

## Prérequis

| | |
|---|---|
| VPS | Linux x64, 2 vCPU et 4 Go de RAM minimum (4 vCPU / 8 Go plus confortable pour le build sur la machine) |
| Disque | 20 Go libres |
| Réseau | Accès sortant HTTPS vers Docker Hub et le registre npm |
| Ports | 22 (SSH) ; 8080 et 3001 en mode direct ; 80 et 443 en mode TLS |
| Code | Le dépôt de l'application (branche `main`, ou un tag de version) cloné sur le VPS |

Installer Docker et le plugin Compose sur le VPS (Ubuntu/Debian) :

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker "$USER"   # puis se reconnecter en SSH
```

## Étapes

### 1. Récupérer le code

```bash
git clone https://github.com/devslash/open_tms.git fleetexia
cd fleetexia
```

La branche de livraison est `main`. Pour figer une version, déployer un tag (`git fetch --tags` puis
`git checkout vX.Y.Z`) plutôt que la pointe de `main`.

### 2. Créer le fichier d'environnement

```bash
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
```

Éditer `deploy/.env` :

- `POSTGRES_PASSWORD` : mot de passe solide, **sans caractères spéciaux** (il est injecté
  dans `DATABASE_URL`, utiliser lettres et chiffres).
- `JWT_SECRET` et `CREDENTIALS_ENCRYPTION_KEY` : générer chacun avec `openssl rand -hex 48`.
  Le second chiffre les identifiants transporteurs stockés en base : le perdre rend ces
  identifiants irrécupérables.
- `PUBLIC_URL`, `CORS_ORIGINS`, `VITE_API_URL` :

| Mode | PUBLIC_URL | CORS_ORIGINS | VITE_API_URL |
|---|---|---|---|
| Direct (`203.0.113.10` = IP du VPS) | `http://203.0.113.10:8080` | `http://203.0.113.10:8080` | `http://203.0.113.10:3001` |
| TLS (`demo.example.com`) | `https://demo.example.com` | `https://demo.example.com` | `https://demo.example.com` |

En mode TLS, ajouter aussi `CADDY_SITE_ADDRESS=demo.example.com` et `BACKEND_BIND=127.0.0.1`
(l'API n'est alors joignable que via Caddy). En mode direct, ne pas définir
`CADDY_SITE_ADDRESS`.

Pour le profil `client`, renseigner aussi `LICENSE_PUBLIC_KEY` (clé publique imprimée par le
serveur de licences) et `LICENSE_SERVER_URL` ; sans elles, l'instance refuse les modifications
jusqu'à l'activation de la licence. Voir `docs/LICENCE.md`.

Les options e-mail, IA, WhatsApp et S3/MinIO sont commentées : sans elles, les e-mails
sont écrits dans les logs et les fichiers sont stockés dans PostgreSQL (suffisant pour une
démo).

### 3. Construire et démarrer

**Option one-shot (recommandée pour une première installation)** :

```bash
./deploy/install-instance.sh
```

Le script vérifie Docker/Compose, crée `deploy/.env` si absent, génère les secrets manquants,
construit les images, démarre la stack et attend que `/health` réponde.

Mode direct (manuel) :

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build
```

Mode TLS (profil `tls`) :

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env --profile tls up -d --build
```

Le premier build télécharge les images et installe les dépendances : compter 5 à 15
minutes selon le VPS. Le conteneur `backend` applique automatiquement `prisma migrate
deploy` à son démarrage (`backend/entrypoint.sh`). La stack lance aussi un conteneur `worker`
dédié (queues, événements, cron) ; l'API tourne avec `DISABLE_EMBEDDED_WORKERS=true` par défaut.

### 4. Choisir le profil de build

Le profil est figé dans le bundle au moment de la construction de l'image, via
`BUILD_PROFILE` dans `deploy/.env` :

| Profil | Usage | Contenu |
|---|---|---|
| `client` (défaut) | instance vendue à un client | code de démo et route `/api/v1/seed` absents |
| `demo` | démonstration pour un prospect | jeu de données et scripts de démo inclus |

Après un changement de profil : `docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build`.

### 5. Initialiser la base

Il n'y a pas d'inscription publique. Sur une base neuve :

**Instance client** - créer l'organisation et le premier administrateur :

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env exec backend \
  node dist/scripts/bootstrap-admin.js --email admin@exemple.fr \
  --password 'MotDePasseSolide1' --org 'Transports Exemple' --type shipper
```

Le mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un
chiffre. La commande refuse de s'exécuter si un utilisateur existe déjà. Se connecter ensuite
et activer la licence dans **Paramètres → Licence** (voir `docs/LICENCE.md`).

**Image démo** - générer le jeu de démonstration dans le conteneur (efface les données
existantes, à réserver à une instance de démonstration sans données à conserver) :

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env exec backend \
  node dist/scripts/comprehensive-seed.js
```

Le jeu de démonstration est purement Maroc et Europe : 17 voyages (8 terminés,
5 en cours, 2 prêts, 2 brouillons), 17 commandes liées, 5 clients, 5 transporteurs,
14 lieux (dont Kénitra, Tanger Med et Marseille), 5 factures et 3 incidents actifs.
Il couvre aussi les cas de facturation (EUR/MAD, conversion, partiel/impayé/payé, KM réels par étape, cas devise mixte à refuser).
Le même jeu est servi en développement par `POST /api/v1/seed` ; la source unique est
`backend/src/scripts/demo/moroccanDemoDataset.ts`.

Pour réinitialiser la démo sur le VPS à partir de la dernière image déployée :

```bash
cd /opt/fleetexia
git pull --ff-only
docker compose -f docker-compose.prod.yml --env-file deploy/.env build backend
docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d backend
docker compose -f docker-compose.prod.yml --env-file deploy/.env exec backend \
  node dist/scripts/comprehensive-seed.js
```

Le script affiche les identifiants de démo en terminant (compte admin :
`admin@meridian-tms.demo` / `Password1!`). Changer ce mot de passe après la démo.

**Alternative** - restaurer un dump de la base locale (les données de démo déjà validées) :

```bash
./deploy/restore-db.sh --yes ./sauvegarde.dump
```

### 6. Vérifier

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env ps
curl -fsS http://<IP>:3001/health    # ou https://demo.example.com/health
curl -I http://<IP>:8080             # ou https://demo.example.com
```

- `/health` répond `{"status":"ok"}`.
- L'interface se connecte et affiche « Fleetexia ».
- `/docs` reste masqué en production (404), c'est normal.

### 7. Après la démo

- Changer le mot de passe administrateur.
- Sauvegarder `deploy/.env` (hors du VPS si possible) et la base :

```bash
./deploy/backup-db.sh /var/backups/fleetexia
# ou manuellement (format custom, recommandé)
docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-privileges' > sauvegarde-$(date +%F).dump
```

- Mettre à jour l'application :

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build
```

### 8. Variante : Caddy déjà présent sur l'hôte

Si un Caddy de l'hôte occupe déjà les ports 80/443 (plusieurs sites sur le même VPS), ne pas
lancer le profil `tls` du compose (il ne pourrait pas prendre les ports). Dans `deploy/.env` :

- `FRONTEND_BIND=127.0.0.1` et `FRONTEND_PORT=8080`
- `BACKEND_BIND=127.0.0.1` et `BACKEND_PORT=3001`
- `PUBLIC_URL`, `CORS_ORIGINS` et `VITE_API_URL` = `https://<domaine>` (même origine pour
  l'interface et l'API)

Lancer la stack sans `--profile tls` :

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build
```

Puis ajouter le site dans le Caddyfile de l'hôte :

```caddyfile
demo.example.com {
    @api path /api/* /health /metrics /docs /docs/*
    handle @api {
        reverse_proxy 127.0.0.1:3001
    }
    handle {
        reverse_proxy 127.0.0.1:8080
    }
}
```

Recharger Caddy (`sudo systemctl reload caddy` ou `caddy reload --config /etc/caddy/Caddyfile`).
Le certificat du sous-domaine est géré par ce Caddy ; le domaine doit déjà pointer vers le VPS.

Quand un reverse proxy est utilisé, binder les ports du compose sur `127.0.0.1`. Docker publie les
ports via iptables et peut contourner UFW : ne pas compter sur UFW pour restreindre un port publié
par un conteneur.

### 9. Mettre à jour une instance déjà livrée

Pour livrer un correctif ou une évolution après installation chez le client, il n'est pas
nécessaire de recréer le projet : on remplace le code et les images sur le serveur en conservant
la base et `deploy/.env`.

**Flux recommandé (léger / one-shot)** :
- côté dev : `./deploy/release-tag.ps1 vX.Y.Z` (push tag -> GitHub Actions publie les images GHCR)
- côté admin : `./deploy/update-all.ps1 vX.Y.Z` (met à jour toutes les instances listées dans `deploy/instances.txt`)

Pour une seule instance (depuis votre poste) :
```bash
./deploy/update-remote.sh user@client-vps /opt/fleetexia vX.Y.Z --pull
```

Sur le serveur (manuellement), mode rapide avec images pré-buildées :
```bash
./deploy/update-instance.sh --pull vX.Y.Z
```

Mode fallback (build sur le serveur, plus lent/lourd) :
```bash
./deploy/update-instance.sh vX.Y.Z
```

Le script one-shot sauvegarde la base, récupère le tag, pull/build, redémarre, puis attend `/health`.
Si les images GHCR sont privées, faire une fois `docker login ghcr.io` sur le VPS avec un token lecture `packages`.

   Ou manuellement :

   ```bash
   git fetch --tags origin
   git checkout v1.0.1
   docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build
   ```

   Le conteneur `backend` applique `prisma migrate deploy` à son démarrage. Les migrations doivent
   rester additives et sans perte pour préserver les données du client (méthode expand/contract :
   ajouter colonne/table et code compatible dans une release, supprimer l'ancien schéma dans une
   release ultérieure). En déploiement par image privée : construire l'image `client` en CI, la
   pousser dans un registre privé, puis `docker compose pull && docker compose up -d`.

4. Vérifier : `docker compose ... ps`, `curl -fsS https://<domaine>/health`, puis l'interface et
   la checklist de recette (section 12).

Points d'attention :

- Les volumes Docker (`db-data`) et `deploy/.env` ne sont pas recréés par `up -d --build`.
- Une mise à jour ne casse pas la licence tant que le volume de base (qui contient le secret
  d'instance) et l'hôte de `PUBLIC_URL` restent les mêmes. Changer de domaine nécessite un
  `admin rebind` sur le serveur de licences (voir `docs/LICENCE.md`).
- Ne pas modifier les fichiers directement sur le serveur : les changements restent dans git
  (commit ou tag déployé). Pour un besoin propre à un client, préférer une variable d'environnement
  ou un réglage d'organisation ; sinon une branche par-dessus la branche principale, fusionnée
  régulièrement, plutôt qu'une copie divergente du projet.
- Retour arrière : `git checkout <tag précédent>` puis
  `docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build` ; si une
  migration a modifié le schéma, restaurer la sauvegarde SQL produite par `backup-db.sh`.

### 10. Shared hosting, VPS ou PaaS

- **Shared hosting (cPanel, hébergement mutualisé)** : non compatible. Fleetexia a besoin de
  processus Node persistants (API + workers), de PostgreSQL avec les files `pg-boss`, et de
  Docker. Un hébergement mutualisé classique n'exécute que PHP ou des fichiers statiques et ne
  fournit ni PostgreSQL ni ports applicatifs. Seule l'interface peut être servie en statique,
  mais l'API, les workers et la base restent sur un VPS ou une plateforme managée.
- **VPS (recommandé)** : Linux x64 avec Docker et Compose, 2 vCPU / 4 Go minimum (4 vCPU / 8 Go
  conseillé pour le build), 20 Go libres, accès root/sudo. Voir les prérequis en début de guide.
- **PaaS compatible Docker** (conteneurs + PostgreSQL managé) : possible en déployant backend,
  frontend (build statique) et worker séparément, avec `DATABASE_URL` vers la base managée. Sur
  une image `client`, renseigner aussi `LICENSE_PUBLIC_KEY` et `LICENSE_SERVER_URL`.

### 11. Plusieurs instances sur le même VPS

Chaque instance garde son propre dossier, son `deploy/.env`, sa base et ses volumes. Pour éviter
les collisions :

- Dossier distinct par instance : `/opt/fleetexia-<client>`.
- `COMPOSE_PROJECT_NAME` unique dans chaque `deploy/.env` (ex. `fleetexia-client-a`) : réseau,
  conteneurs et volume `db-data` sont préfixés par ce nom.
- Ports distincts par instance dans `deploy/.env` (ex. `127.0.0.1:8081` / `127.0.0.1:3002`),
  chacun derrière son sous-domaine dans le Caddy de l'hôte.
- Ne jamais partager `deploy/.env`, volume de base ou dump entre deux instances.
- Déployer une mise à jour sur une instance pilote, vérifier, puis dérouler instance par instance.
- Sauvegardes par instance : `./deploy/backup-db.sh /var/backups/fleetexia-<client>`.

### 12. Checklist de recette (avant livraison et après mise à jour)

1. `docker compose -f docker-compose.prod.yml --env-file deploy/.env ps` : `db`, `backend` et `worker`
   `healthy`/`running`.
2. `curl -fsS https://<domaine>/health` (ou `http://<IP>:3001/health`) répond `{"status":"ok"}` ; `/ready` répond `{"status":"ready"}`.
3. Connexion avec l'administrateur ; l'interface affiche Fleetexia sans erreur console.
4. Instance client : onglet **Paramètres → Licence** actif, écritures autorisées ; instance démo :
   données de démonstration présentes.
5. Créer puis modifier un enregistrement test, télécharger un document, vérifier les logs backend/worker
   (`docker compose ... logs --since=10m backend worker`).
6. Redémarrer la stack (`docker compose ... restart`) et vérifier que les données persistent.
7. Vérifier qu'un dump récent existe et que la procédure de rollback est connue (tag précédent).

## Dépannage

| Symptôme | Piste |
|---|---|
| Le build échoue sur `npm install` | Vérifier l'accès sortant vers le registre npm ; relancer `docker compose ... build --no-cache` |
| `backend` redémarre en boucle | `docker compose ... logs backend` : le plus souvent `DATABASE_URL` invalide (mot de passe avec un caractère réservé dans une URL) |
| Page blanche ou erreurs CORS | `CORS_ORIGINS` et `VITE_API_URL` doivent correspondre exactement à l'origine affichée dans la barre d'adresse du navigateur (http/https, port compris) ; après modification de `VITE_API_URL`, relancer `up -d --build` |
| Certificat TLS impossible | Le domaine doit déjà pointer (enregistrement DNS A) vers l'IP du VPS et les ports 80/443 doivent être ouverts |
| Fichiers/uploads en erreur | En mode démo, laisser `S3_*` vide (stockage en base). Sinon renseigner un MinIO/S3 joignable |

## Ce que le compose ne couvre pas

- **EDI collector** : service séparé optionnel (`edi-collector/`), inutile pour la démo.
- **Sauvegardes automatiques** : script `deploy/backup-db.sh` fourni ; le planifier hors compose
  (ex. cron quotidien : `30 3 * * * /opt/fleetexia/deploy/backup-db.sh /var/backups/fleetexia`).
- **Supervision** : `/metrics` est exposé par le backend ; aucun Prometheus/Grafana n'est
  inclus dans cette stack.
