# Licence Fleetexia

Chaque instance client (serveur du client ou serveur de l'éditeur) doit être activée avec un code
d'activation à usage unique. L'application vérifie la licence hors ligne ; le serveur de licences
délivre les jetons signés et enregistre les activations.

## Principe

- **Jeton signé** : la licence est un JSON signé en Ed25519 (`v`, `licenseId`, `customer`, `plan`,
  `features`, `fingerprint`, `issuedAt`, `expiresAt`, `graceDays`). L'application ne contient que
  la **clé publique**. La clé privée ne quitte jamais le serveur de licences.
- **Empreinte d'instance** : `SHA-256(secret aléatoire de l'instance + hôte de PUBLIC_URL)`. Le
  secret est créé au premier démarrage et stocké dans la table `LicenseState`. Le fingerprint ne
  dépend pas du matériel : il survit à un redémarrage ou à un changement d'IP, mais lie la licence
  au domaine configuré.
- **Usage unique** : un code d'activation est consommé au premier usage et lié à l'empreinte.
  Le même serveur peut réessayer l'activation (idempotent) ; un autre serveur reçoit 409. Le serveur
  de licences ne stocke que le SHA-256 des codes.
- **Contrôle périodique** : l'instance envoie un heartbeat au serveur toutes les 12 h. Si le
  serveur répond `revoked`, l'écriture est bloquée au prochain contrôle. Sans réponse, l'instance
  continue de fonctionner pendant `graceDays` (14 jours par défaut) après le dernier heartbeat
  réussi.
- **Blocage** : si la licence est absente, invalide, liée à une autre instance, révoquée ou expirée
  au-delà de la grâce, les requêtes d'écriture (`POST`, `PUT`, `PATCH`, `DELETE`) sont refusées
  avec un code d'erreur stable (`LICENSE_*`) et la lecture reste disponible. Les routes de
  connexion, de mot de passe, de santé et d'activation restent joignables.

## Ce que cela protège, et ce que cela ne protège pas

Cela empêche de réutiliser une licence sur une autre instance, permet la révocation et date
l'expiration. La clé privée n'est jamais dans l'image.

Aucun logiciel n'est inviolable : quelqu'un qui contrôle l'image Docker peut modifier le code ou
bloquer le heartbeat. Les mesures complémentaires sont : images dans un registre privé, code
compilé et minifié (pas de source dans l'image), heartbeat régulier (une copie pirate cesse de
fonctionner après la période de grâce), révocation côté serveur, et le contrat de licence. En
mode `demo` (image de démonstration), la licence n'est pas exigée.

## Profils de build

| Profil | Licence | Code de démo |
|---|---|---|
| `client` (défaut) | exigée, compilée dans le bundle (l'environnement ne peut pas la désactiver) | absent de l'image |
| `demo` | non exigée | présent |

Le profil est passé au build (`--build-arg BUILD_PROFILE=client|demo`), pas au démarrage du
conteneur. En source (`tsx`, tests), la variable d'environnement `BUILD_PROFILE` s'applique et
vaut `client` par défaut.

## Variables

Backend (instance) :

| Variable | Rôle |
|---|---|
| `PUBLIC_URL` | URL publique de l'instance ; son hôte entre dans l'empreinte |
| `LICENSE_PUBLIC_KEY` | clé publique Ed25519 (base64 brute), imprimée par `keygen` |
| `LICENSE_SERVER_URL` | URL du serveur de licences (ex. `https://licences.exemple.com`) |

Serveur de licences :

| Variable | Rôle |
|---|---|
| `LICENSE_DATABASE_URL` | base PostgreSQL du serveur de licences (séparée des bases client) |
| `LICENSE_PRIVATE_KEY_FILE` | chemin de la clé privée sur le VPS, hors dépôt, mode 0600 |
| `LICENSE_PUBLIC_KEY` | optionnel : si défini, le serveur refuse de démarrer si la clé chargée ne correspond pas |
| `PORT` | port d'écoute (3100 par défaut) |
| `LICENSE_HOST` | interface d'écoute (127.0.0.1 par défaut, derrière un reverse proxy) |

## Mise en service sur le VPS

1. Base dédiée, par exemple `fleetexia_licenses`, et son utilisateur.
2. Clé de signature, générée sur le VPS uniquement (jamais sur un poste de travail) :

   ```bash
   sudo mkdir -p /etc/fleetexia-license && sudo chown root:root /etc/fleetexia-license
   sudo LICENSE_PRIVATE_KEY_FILE=/etc/fleetexia-license/signing.key npm -w license-server run keygen
   ```

   La clé privée est écrite dans le fichier (0600) et n'est jamais affichée. La commande imprime la
   clé publique à reporter dans `LICENSE_PUBLIC_KEY` des instances clientes.
3. Appliquer les migrations du serveur : `npx prisma migrate deploy --schema prisma/schema.prisma`
   avec `LICENSE_DATABASE_URL`.
4. Démarrer le serveur derrière le Caddy du VPS (`/v1/activate`, `/v1/heartbeat`, `/health`).
5. Créer la licence et le code d'activation du client :

   ```bash
   npm -w license-server run admin -- create --customer "Transports Exemple" --plan pro --months 12
   ```

   La commande affiche le code d'activation une seule fois. Le transmettre au client, qui l'entre
   dans **Paramètres → Licence** (ou `POST /api/v1/license/activate` avec un jeton administrateur).
   L'onglet Licence affiche aussi l'état courant (active, période de grâce, expirée, révoquée).

Autres commandes : `admin list`, `admin revoke <licenseId>`, `admin renew <licenseId> --months n`,
`admin rebind <licenseId>` (créer un nouveau code après un changement légitime de domaine).

## Rotation de clé

Générer une nouvelle clé, la publier (`LICENSE_PUBLIC_KEY`) sur les instances existantes, puis
signer de nouveaux jetons. Les licences en cours restent valides jusqu'à leur expiration ; pour
invalider l'ancienne clé, révoquer les licences concernées ou faire tourner `expiresAt`.
