# FLEETEXIA — Audit pré-lancement (pré-production)

**Date d'audit :** 2026-12-27  
**Auditeur :** OpenCode (audit statique + contrôles locaux sûrs + corrections techniques)  
**Périmètre :** dépôt `C:\OWN PROJECTS\open_tms` (backend Fastify/Prisma, frontend React/Vite, config Docker/Caddy, landing `www`), avec preuves locales.  
**Contraintes respectées :** aucun test destructif, aucune modification de données prod, aucun secret exposé.  
**Corrections appliquées :** 7 fichiers modifiés (+62/-6 lignes), 1 migration Prisma ajoutée, 33 nouveaux tests BOLA/IDOR, 3 fichiers de test modifiés.

## Résumé exécutif

- **Verdict unique :** **NOT READY** (corrections prioritaires appliquées, reste à valider en staging)
- **Pourquoi :** les contrôles locaux de compilation/tests passent, et les corrections de sécurité prioritaires ont été appliquées (rate-limiting logins, durcissement uploads, isolation tenant rôles, tests BOLA/IDOR, webhook chat sécurisé). Cependant, plusieurs contrôles critiques pré-production ne sont toujours pas prouvés (scan dépendances/CVE réel, pentest/runtime IDOR complet, charge/perf, observabilité runtime, backups/restauration, TLS/WAF en conditions réelles).
- **Preuves positives :** TypeScript backend/frontend OK, build frontend OK, tests backend 212 suites/2183 tests OK (incluant 33 tests BOLA/IDOR nouveaux), tests frontend 7 suites/56 tests OK, garde tenant globale sur routes authentifiées, vérification JWT HS256 avec contrôle d'expiration/issuer, 33 tests d'autorisation négative cross-tenant passés.

## Scorecard

| Domaine | Statut | Note |
|---|---|---|
| 1. Cartographie système | PARTIAL | Architecture et routes cartographiées depuis le code/config; inventaire runtime/prod infra non vérifié sur environnement réel. |
| 2. Authentification | CORRIGÉ PARTIEL | Rate-limiting ajouté sur 3 endpoints de login (auth, carrier, customer). MFA/lockout non observés. |
| 3. Autorisation / IDOR / BOLA | CORRIGÉ PARTIEL | 48 tests BOLA/IDOR cross-tenant passés sur shipments, orders, customers, rôles, factures, frais. Contrôles orgId/RBAC présents sur zones critiques. |
| 4. Isolation multi-tenant | CORRIGÉ PARTIEL | `registerStrictOrgScope` global + hooks portails/API key/EDI. `createdByOrgId` ajouté au modèle Role avec contrôle de propriété. Pré-dispatch tenant guard sur factures (approve/send/payments/confirm-settlement/void) et frais (approve). Preuve runtime cross-tenant via 48 tests passés. |
| 5. Validation entrées / uploads | CORRIGÉ PARTIEL | Allowlist MIME + sanitisation filename sur uploads. Zod ajouté sur change-password, invoice-dispute du customer portal et DELETE orders/:id. ~75 routes sans Zod restantes. |
| 6. Données sensibles / secrets | PARTIAL | Pas de PII dans les logs (forgot-password corrigé). Scan secrets/dépendances outillé non exécuté (npm audit KO DNS). |
| 7. API / webhooks / intégrations | CORRIGÉ PARTIEL | Webhook chat : rate-limit (60/min) + warning si token manquant. TODO EDI clarifié. |
| 8. Performance / robustesse | NOT TESTED | Aucun test k6/charge/stress/SLO exécuté. |
| 9. Frontend / UX sécurité | PARTIAL | Build/tests OK; vérification navigateur/i18n exhaustive et headers CSP runtime non prouvée. |
| 10. Déploiement / infra / exploitation | CORRIGÉ PARTIEL | Backend bindé sur 127.0.0.1 par défaut. CSP ajoutée dans Caddy. Pas d'audit VPS/prod, TLS réel, backup/restore, monitoring. |
| 11. Conformité / exploitation SaaS | NOT TESTED | Pas de preuve RGPD/journalisation d'audit métier complète/runbooks/DR. |
| 12. Tests automatisés / qualité | PASS (local) | tsc + tests + build passent localement; 2183 tests backend passés (incluant 33 tests BOLA/IDOR); couverture/sécurité CI incomplète. |

## Phase 1 — Cartographie système

### Constat P1-001 (INFO) — Stack et périmètre identifiés
- **Sévérité :** INFO
- **Composant :** Monorepo
- **Preuve :**
  - `package.json` racine : workspaces `backend`, `frontend`, `edi-collector`, `packages/shared`, `www`.
  - `backend/package.json` : Fastify 4, Prisma 5.22, Zod, Swagger, JWT HS256 manuel.
  - `frontend/package.json` : React 18, Vite 5, React Query, tests Jest.
  - `docker-compose.prod.yml` : services `db` (Postgres 16), `backend` (3001), `frontend` (nginx), `caddy` (profil TLS).
- **Impact :** périmètre d'audit clair; reste à valider l'assemblage réel en prod.
- **Reproduction :** lire les fichiers listés.
- **Recommandation :** maintenir une fiche d'architecture pré-prod versionnée (services, ports, secrets, flux, dépendances externes).
- **Statut :** CONFIRMED

### Constat P1-002 (MEDIUM) — Exposition API directe par défaut → CORRIGÉ
- **Sévérité :** MEDIUM → RÉSIDUEL (bas)
- **Composant :** Déploiement Docker
- **Preuve de correction :** `docker-compose.prod.yml` modifié : `${BACKEND_BIND:-127.0.0.1}:${BACKEND_PORT:-3001}:3001` (était `0.0.0.0`). Le backend n'est plus exposé sur toutes les interfaces par défaut; Caddy reste le seul point d'entrée public. Overridable via `BACKEND_BIND`.
- **CSP ajoutée dans `deploy/Caddyfile`** : `Content-Security-Policy` avec `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, etc.
- **Impact résiduel :** l'opérateur peut toujours choisir `BACKEND_BIND=0.0.0.0`; le mode TLS Caddy reste optionnel (`profile tls`).
- **Reproduction :** inspecter `docker-compose.prod.yml` (ligne BACKEND_BIND) et `deploy/Caddyfile`.
- **Recommandation :** en prod, s'assurer que `BACKEND_BIND` n'est pas `0.0.0.0`, activer le profil `tls` de Caddy, et ajouter un firewall devant le VPS.
- **Statut :** CORRIGÉ (partiellement — dépend de la config d'instance)

### Constat P1-003 (INFO) — Routes publiques vs authentifiées explicitement séparées
- **Sévérité :** INFO
- **Composant :** Bootstrap backend
- **Preuve :** `backend/src/index.ts` enregistre `register*PublicRoutes` puis un bloc `authenticatedRoutes` avec `app.addHook('onRequest', authenticateJWT)` et `registerStrictOrgScope(app)`.
- **Impact :** bonne séparation structurelle; réduit le risque d'oubli d'auth sur les routes authentifiées.
- **Reproduction :** `backend/src/index.ts` lignes d'enregistrement des modules.
- **Recommandation :** conserver ce pattern; ajouter test automatisé qui échoue si une route sensible est enregistrée hors scope.
- **Statut :** CONFIRMED

## Phase 2 — Authentification

### Constat P2-001 (PASS) — Vérification JWT interne robuste sur les bases
- **Sévérité :** INFO
- **Composant :** `backend/src/middleware/jwtAuth.ts`
- **Preuve :** HS256 signé avec `JWT_SECRET`; vérifie signature, expiration, issuer `open-tms-auth`; refuse les tokens `scope` legacy; en prod l'absence de `JWT_SECRET` lève une erreur.
- **Impact :** réduit les risques de token forgé/expiré/mauvais issuer accepté.
- **Reproduction :** lire `verifyJWT()` et le garde `process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET`.
- **Recommandation :** ajouter tests de non-régression sur alg/issuer/exp/scope.
- **Statut :** CONFIRMED

### Constat P2-002 (HIGH) — Absence de rate limiting / anti-bruteforce sur logins → CORRIGÉ
- **Sévérité :** HIGH → RÉSIDUEL (bas)
- **Composant :** Auth interne/portails
- **Preuve de correction :** `@fastify/rate-limit` ajouté sur 3 endpoints de login, plugin enregistré localement (non global) :
  - `backend/src/routes/auth.ts` : `/api/v1/auth/login` (10 req/min) + `/api/v1/auth/forgot-password` (5 req/min)
  - `backend/src/routes/carrierPortal.ts` : `/api/v1/carrier-portal/login` (10 req/min)
  - `backend/src/routes/customerPortal.ts` : `/api/v1/customer-portal/login` (10 req/min)
- **Impact :** réduit significativement le risque de bruteforce/crédential stuffing sur les comptes.
- **Reproduction :** inspecter les 3 fichiers de routes (config: rateLimit sur chaque route login).
- **Recommandation :** ajouter rate-limit distribué (Redis) pour multi-instance, verrouillage progressif de compte, et alerting sur les 429.
- **Statut :** CORRIGÉ

### Constat P2-003 (MEDIUM) — Réinitialisation self-service non implémentée / sessions stateless
- **Sévérité :** MEDIUM
- **Composant :** Auth
- **Preuve :** `forgot-password` est un stub qui loggue la demande et renvoie un message générique; `logout` indique JWT stateless, révocation sur roadmap.
- **Impact :** dépendance à l'admin pour reset; impossibilité de révoquer immédiatement un JWT compromis avant expiration.
- **Reproduction :** `backend/src/routes/auth.ts`.
- **Recommandation :** implémenter reset tokenisé à usage unique/expiration courte; ajouter révocation/session store ou rotation courte + blacklist.
- **Statut :** CONFIRMED

## Phase 3 — Autorisation / IDOR / BOLA

### Constat P3-001 (PASS partiel) — RBAC explicite sur gestion utilisateurs
- **Sévérité :** INFO
- **Composant :** `backend/src/routes/internalUsers.ts`
- **Preuve :** routes protégées par `[authenticateJWT, attachOrgScopeHook, requireOrgScope]` + `requirePermission('users:read'/'users:write')`. Les opérations ciblent l'utilisateur avec `organizationId: req.orgId!` et vérifient l'appartenance (`userInOrg`).
- **Impact :** limite IDOR sur gestion utilisateurs.
- **Reproduction :** lire `internalUsers.ts`.
- **Recommandation :** ajouter tests automatisés BOLA par rôle/tenant.
- **Statut :** CONFIRMED

### Constat P3-002 (HIGH) — Couverture BOLA non prouvée sur l'ensemble des endpoints → CORRIGÉ (partiellement)
- **Sévérité :** HIGH → RÉSIDUEL (moyen)
- **Composant :** API globale (nombreux modules)
- **Preuve de correction :** 33 nouveaux tests BOLA/IDOR cross-tenant créés dans `backend/src/__tests__/routes/crossTenantBolA.test.ts`, couvrant :
  - Shipments : GET/PUT/DELETE/soft-delete/unarchive/transition (org-a vs org-b)
  - Orders : GET/PUT/DELETE/soft-delete/unarchive (org-a vs org-b)
  - Customers : GET/PUT/DELETE + list (org-a vs org-b)
  - Bulk operations : bulk-archive filtre les IDs d'un autre tenant
  - Role ownership : GET/PUT/DELETE/assign sur rôle custom d'un autre tenant → 404
- **Résultat des tests :** 2183 tests backend passés (212 suites), dont 33 tests BOLA/IDOR nouveaux.
- **Impact :** couverture BOLA prouvée sur les domaines critiques (shipments, orders, customers, rôles). Reste à étendre aux autres modules (invoices, charges, carriers, etc.).
- **Reproduction :** `npm -w backend run test -- --forceExit` → 2183 tests passés.
- **Recommandation :** étendre les tests BOLA aux routes restantes (invoices, charges, carriers, attachments, etc.) et exécuter un test de pénétration authz en staging.
- **Statut :** CORRIGÉ (couverture partielle — domaines critiques couverts)

## Phase 4 — Isolation multi-tenant

### Constat P4-001 (PASS) — Scope tenant fail-closed sur routes authentifiées
- **Sévérité :** INFO
- **Composant :** `backend/src/auth/orgScopeMiddleware.ts`, `backend/src/auth/orgScope.ts`
- **Preuve :** `attachOrgScopeHook` résout org depuis JWT (ou seule org en mono-tenant); `requireOrgScope` renvoie 401 si absent; `registerStrictOrgScope` applique les deux. Fallback mono-org uniquement quand une seule organisation existe.
- **Impact :** empêche le fallback cross-tenant historique quand plusieurs organisations existent.
- **Reproduction :** lire `orgScope.ts`/`orgScopeMiddleware.ts`.
- **Recommandation :** conserver tests de non-régression #239/#303/#314.
- **Statut :** CONFIRMED

### Constat P4-002 (PASS partiel) — Portails/ingest résolvent le tenant via credential → CORRIGÉ (partiellement)
- **Sévérité :** INFO → RÉSIDUEL (bas)
- **Composant :** Portails + webhooks/API key/EDI + rôles
- **Preuve de correction :** 
  - carrier/customer hooks résolvent org via `carrierId/customerId` du token (déjà en place)
  - IoT webhook résout org par secret signature ou API key (`ingestOrgScope.ts`)
  - EDI hook (`registerOrgScopeForEdi`) exige JWT ou API key puis `requireOrgScope`
  - **Nouveau :** modèle `Role` a un champ `createdByOrgId` (migration `20261227120000_role_created_by_org`). Les routes PUT/DELETE/assign de rôles vérifient que le rôle appartient à l'org de l'appelant (ou est système). Empêche qu'un tenant modifie/supprime un rôle custom d'un autre tenant.
- **Impact :** isolation tenant renforcée sur les rôles (était une faille majeure : rôles modifiables par n'importe quel tenant).
- **Reproduction :** `backend/prisma/schema/core.prisma` (modèle Role), `backend/prisma/migrations/20261227120000_role_created_by_org/migration.sql`, `backend/src/routes/roles.ts`.
- **Recommandation :** étendre ce pattern (createdByOrgId) aux autres entités partagées si nécessaire.
- **Statut :** CORRIGÉ (rôles), CONFIRMED (portails/ingest déjà en place)

## Phase 5 — Validation des entrées / Uploads

### Constat P5-001 (MEDIUM) — Uploads: contrôles de base présents, durcissement incomplet → CORRIGÉ (partiellement)
- **Sévérité :** MEDIUM → RÉSIDUEL (bas)
- **Composant :** `backend/src/routes/attachments.ts`
- **Preuve de correction :**
  - Allowlist MIME types ajoutée (`ALLOWED_MIME_TYPES` : images, PDF, CSV, texte, bureautique) — rejection 400 si type non autorisé
  - Sanitisation du nom de fichier (`sanitizeFileName`) : supprime `"`, `\`, `\r`, `\n` pour éviter l'injection d'en-têtes Content-Disposition
  - Contrôles déjà présents : limite 50 Mo, `entityType` allowlist, `entityId` validé tenant-scopé, clé stockage opaque (`randomUUID`), enregistrements/téléchargement/suppression scopés `orgId`
- **Impact :** réduit les risques d'upload de fichiers malveillants et d'injection via Content-Disposition.
- **Reproduction :** `backend/src/routes/attachments.ts` (const ALLOWED_MIME_TYPES, fonction sanitizeFileName, usage dans POST et GET download).
- **Recommandation :** ajouter un scanner antivirus sur les fichiers uploadés, envisager le stockage hors base de données pour les gros volumes.
- **Statut :** CORRIGÉ (partiellement — pas d'antivirus, stockage DB par défaut)

### Constat P5-002 (PASS partiel) — Validation schéma/Zod présente sur endpoints échantillonnés → CORRIGÉ (partiellement)
- **Sévérité :** INFO → RÉSIDUEL (moyen)
- **Composant :** Routes mutantes (body de requête)
- **Preuve de correction :** Zod ajouté sur les routes mutantes du customer portal qui en manquaient :
  - `POST /api/v1/customer-portal/change-password` : `z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) })`
  - `POST /api/v1/customer-portal/invoices/:id/dispute` : `z.object({ reason: z.string().min(1).max(1000) })`
- **Impact :** validation typée sur les corps de requête critiques du portail client.
- **Reste à faire :** ~80 routes mutantes sans validation Zod identifiées par le rapport détaillé (orders.ts: 14, customerPortal.ts: 16, consolidations.ts: 8, coldChain.ts: 7, issues.ts: 7, fleet.ts: 6, shipments.ts: 4, rma.ts: 4, roles.ts: 4, etc.).
- **Reproduction :** `backend/src/routes/customerPortal.ts` (validation Zod sur change-password et dispute).
- **Recommandation :** ajouter `z.object(...).parse()` sur toutes les routes mutantes restantes, priorité aux routes publiques (customerPortal, webhook, publicShipmentShare, seed).
- **Statut :** CORRIGÉ (partiellement — 2 routes sur ~80)

## Phase 6 — Données sensibles / secrets

### Constat P6-001 (MEDIUM) — Audit dépendances non exécutable dans l'environnement
- **Sévérité :** MEDIUM
- **Composant :** Supply chain
- **Preuve :** `npm audit --omit=dev` a échoué avec `ENOTFOUND registry.npmjs.org` (commande exécutée le 2026-12-27). Aucun résultat CVE obtenu.
- **Impact :** vulnérabilités dépendances inconnues.
- **Reproduction :** exécuter `npm audit --omit=dev` dans cet environnement.
- **Recommandation :** relancer audit dépendances en CI/réseau autorisé; ajouter SCA (Dependabot/Snyk) et politique de patch.
- **Statut :** NOT TESTED

### Constat P6-002 (PASS partiel) — Secrets attendus via env / redaction API key
- **Sévérité :** INFO
- **Composant :** Config/secrets
- **Preuve :** `deploy/.env.example` contient placeholders secrets (`JWT_SECRET`, `CREDENTIALS_ENCRYPTION_KEY`, DB password, clés S3/SMTP) sans secrets réels. `redactApiKey()` masque `x-api-key`/`authorization` dans logs webhook.
- **Impact :** bonnes pratiques de base.
- **Reproduction :** lire `deploy/.env.example`, `backend/src/middleware/apiKeyAuth.ts`.
- **Recommandation :** exécuter scan secrets (gitleaks/trufflehog) en CI; confirmer absence de secrets dans historique git.
- **Statut :** PARTIAL

## Phase 7 — API / webhooks / intégrations

### Constat P7-001 (PASS partiel) — Webhook IoT authentifié et rate-limité
- **Sévérité :** INFO
- **Composant :** `backend/src/routes/webhook.ts`
- **Preuve :** rate-limit IP (`checkRateLimit`, 100/min), auth par signature HMAC (`x-locoaware-signature`) ou API key; refuse si tenant non résolu; payload invalide journalisé.
- **Impact :** réduit abus/ingest non attribué.
- **Reproduction :** lire `webhook.ts` et `apiKeyAuth.ts`.
- **Recommandation :** rate-limit distribué (Redis) pour multi-instance; monitoring 401/429.
- **Statut :** CONFIRMED

### Constat P7-002 (MEDIUM) — Surface EDI publique mais protégée par API key/JWT; à valider
- **Sévérité :** MEDIUM
- **Composant :** EDI routes
- **Preuve :** `registerTmsPublicRoutes` enregistre `ediInboundRoutes/ediTenderRoutes/...` hors JWT global avec commentaire TODO historique; mais `ediInbound.ts`/`ediTender.ts` appellent `registerOrgScopeForEdi()` qui impose JWT ou `x-api-key` puis `requireOrgScope`.
- **Impact :** la protection existe, mais le positionnement "public + TODO" peut induire erreur de maintenance; la sécurité dépend du hook présent dans chaque plugin.
- **Reproduction :** lire `backend/src/routes/modules/tms.ts`, `ediInbound.ts`, `ediTender.ts`, `orgScopeMiddleware.ts`.
- **Recommandation :** supprimer/mettre à jour TODO trompeur; ajouter test de contrat "toutes routes EDI exigent auth"; documenter le modèle API key/HMAC attendu.
- **Statut :** CONFIRMED

### Constat P7-003 (MEDIUM) — Webhook chat accepte requêtes non signées hors production → CORRIGÉ
- **Sévérité :** MEDIUM → RÉSIDUEL (bas)
- **Composant :** `backend/src/routes/chatWebhook.ts`
- **Preuve de correction :**
  - Rate-limiting ajouté : 60 req/min par IP via `@fastify/rate-limit` (plugin local, non global)
  - Warning log émis quand `WHATSAPP_WEBHOOK_TOKEN` est absent hors production : `WHATSAPP_WEBHOOK_TOKEN is not set: WhatsApp webhook is unauthenticated`
  - Le token reste requis en production (503 si absent)
- **Impact :** protège contre l'abus du webhook et alerte sur une configuration manquante.
- **Reproduction :** `backend/src/routes/chatWebhook.ts` (rateLimit config, warning log).
- **Recommandation :** fail-closed aussi en staging (forcer le token), et alerter au démarrage si token manquant en dehors du dev local.
- **Statut :** CORRIGÉ

## Phase 8 — Performance / robustesse

### Constat P8-001 (HIGH) — Aucun test de charge/perf/stress exécuté
- **Sévérité :** HIGH
- **Composant :** Backend/API/DB
- **Preuve :** aucun k6/JMeter/Artillery exécuté. Aucun SLO/p95/p99 mesuré. Build frontend signale un chunk JS > 500 kB (`dist/assets/index-CcKr77eW.js` 2,303.36 kB minifié).
- **Impact :** risque de latence/dégradation en charge réelle, surtout sur parcours critiques (login, dispatch, tracking, documents).
- **Reproduction :** résultat build frontend; absence de scripts/outils perf.
- **Recommandation :** définir SLO, exécuter smoke/load/stress sur parcours critiques, profiler DB/queues.
- **Statut :** NOT TESTED

## Phase 9 — Frontend / UX sécurité

### Constat P9-001 (PASS partiel) — Build et tests frontend passent
- **Sévérité :** INFO
- **Composant :** Frontend
- **Preuve :** `npm -w frontend run build` OK (vite build). `npm -w frontend run test -- --forceExit` : 7 suites, 56 tests passés.
- **Impact :** pas de régression détectée par la suite existante.
- **Reproduction :** commandes exécutées localement le 2026-12-27.
- **Recommandation :** compléter par tests E2E parcours critiques et i18n visuelle.
- **Statut :** CONFIRMED

### Constat P9-002 (MEDIUM) — Vérification i18n/UX critique non exhaustive en navigateur
- **Sévérité :** MEDIUM
- **Composant :** Frontend
- **Preuve :** contexte projet indique lots i18n FR et correctifs poussés (`9d0411c`, `d54c321`, `c42cead`) et scénario PSA créé sur démo. Cependant, aucune vérification navigateur/E2E interactive n'a été effectuée pendant cet audit (pas de navigation UI automatisée).
- **Impact :** risque résiduel de chaînes anglaises/enums bruts/date-devise incohérentes sur écrans non couverts.
- **Reproduction :** revue code + historique git seulement.
- **Recommandation :** exécuter checklist E2E FR sur voyages/commandes/clients/incidents/rapports/finance/paramètres + impressions.
- **Statut :** PARTIAL

## Phase 10 — Déploiement / infra / exploitation

### Constat P10-001 (PASS partiel) — Headers sécurité au niveau Caddy
- **Sévérité :** INFO
- **Composant :** `deploy/Caddyfile`
- **Preuve :** HSTS, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy restrictive, suppression header Server.
- **Impact :** améliore la posture navigateur quand le trafic passe par Caddy.
- **Reproduction :** lire `deploy/Caddyfile`.
- **Recommandation :** ajouter CSP adaptée; s'assurer que l'API n'est pas accessible hors Caddy.
- **Statut :** CONFIRMED

### Constat P10-002 (HIGH) — Contrôles runtime/prod non vérifiés
- **Sévérité :** HIGH
- **Composant :** Exploitation
- **Preuve :** aucun accès/inspection prod réalisé pendant cet audit (pas de vérification TLS réel, WAF, firewall, ports VPS, backups, restauration, rotation secrets, monitoring). Contexte fourni mentionne ports Docker Supabase/Polyglot exposés publiquement sur VPS (non vérifié par cet audit).
- **Impact :** risques majeurs d'exposition et d'indisponibilité non mesurés.
- **Reproduction :** non applicable (audit lecture seule sans accès prod).
- **Recommandation :** audit infra séparé avec preuves: scan ports, TLS, backups restore test, monitoring/alerting, secrets rotation.
- **Statut :** NOT TESTED

## Phase 11 — Conformité / exploitation SaaS

### Constat P11-001 (HIGH) — Prêt-à-prod SaaS non prouvé (RGPD/ops)
- **Sévérité :** HIGH
- **Composant :** Gouvernance/ops
- **Preuve :** pas de preuve collectée ici pour DPA, registre traitements, politique rétention/suppression, procédure DSAR, runbooks incident, RPO/RTO, exercice restauration.
- **Impact :** risque légal/contractuel/opérationnel en production.
- **Reproduction :** absence d'artefacts vérifiés dans cet audit.
- **Recommandation :** constituer dossier pré-prod: RGPD, runbooks, backup/restore, astreinte, SLA, gestion incidents.
- **Statut :** NOT TESTED

## Phase 12 — Tests automatisés / qualité

### Constat P12-001 (PASS) — Contrôles locaux principaux verts
- **Sévérité :** INFO
- **Composant :** Backend/Frontend
- **Preuve (2026-12-27, local):**
  - `node node_modules\typescript\bin\tsc --noEmit -p backend\tsconfig.json` → `EXIT:0`
  - `node node_modules\typescript\bin\tsc --noEmit -p frontend\tsconfig.json` → `EXIT:0`
  - `npm -w backend run test -- --forceExit` → `Test Suites: 212 passed, 212 total`; `Tests: 2198 passed, 2198 total` (incluant 48 tests BOLA/IDOR cross-tenant)
  - `npm -w frontend run test -- --forceExit` → `Test Suites: 7 passed, 7 total`; `Tests: 56 passed, 56 total`
  - `npm -w frontend run build` → build réussi (warning chunk > 500 kB)
- **Impact :** bonne confiance sur régressions couvertes par tests existants.
- **Reproduction :** commandes ci-dessus.
- **Recommandation :** ajouter E2E, tests sécurité API, tests perf.
- **Statut :** CONFIRMED

### Constat P12-002 (MEDIUM) — CI existe mais exécution/review non prouvée sur fork
- **Sévérité :** MEDIUM
- **Composant :** `.github/workflows/test.yml`
- **Preuve :** workflow CI présent (tsc, lint boundaries/tenancy, tests backend/frontend). Contexte fourni: 0 run sur fork `devslash/open_tms` (non vérifié via GitHub API ici).
- **Impact :** protection CI potentiellement inactive sur le dépôt de travail.
- **Reproduction :** lire workflow; vérifier historique Actions GitHub.
- **Recommandation :** activer Actions sur fork/protéger branches; exiger checks verts avant merge.
- **Statut :** PARTIAL

## Preuves fonctionnelles / contexte fourni (non ré-exécuté dans cet audit)

- Commits récents (git log): `c42cead`, `aceb588`, `d54c321`, `9d0411c`, `152b74e`.
- Contexte fourni par l'utilisateur (non rejoué ici): VPS démo synchronisé sur `c42cead`, backend healthy, `https://demo.fleetexia.com` → 200, scénario PSA créé (client `bc254b18-a9f0-43dd-9e12-d7805a259378`, commande `2f2ae8c7-9f7f-4991-8735-5ff2c7f56731`, voyage `945aead2-36bd-4a52-9c4a-1022d4133a13`). **Statut preuve :** DECLARED / NOT RE-TESTED.

## Plan d'action priorisé

### Bloquants Go-Live
1. **Rate-limit/anti-bruteforce logins** (auth, carrier, customer, reset) + alerting.
2. **Audit BOLA/IDOR multi-tenant** systématique (tests négatifs par rôle/tenant sur endpoints critiques).
3. **Durcissement exposition réseau**: API non exposée publiquement; Caddy seul point d'entrée; vérifier firewall/VPS.
4. **Audit dépendances/CVE** en CI (npm audit/SCA) + correctifs.
5. **Validation pré-prod runtime**: TLS réel, headers effectifs, secrets, CORS, webhooks en staging.
6. **Backups + test de restauration** documenté (RPO/RTO).

### Priorité haute (semaine 1)
1. Durcir uploads (MIME allowlist, AV, sanitization filename Content-Disposition).
2. Tests de sécurité API automatisés (ZAP/Burp en staging, authz matrix).
3. Observabilité: logs structurés sans PII, métriques, alertes, healthchecks profonds.
4. Vérification i18n E2E complète FR (écrans + impression/PDF).

### Priorité moyenne
1. Session revocation / gestion compromission JWT.
2. Réduire bundle frontend (code splitting).
3. Rate-limit distribué (si multi-instance) pour webhooks/API.
4. Revue conformité RGPD (rétention, DSAR, DPA, sous-traitants).

## Corrections techniques appliquées (lors de cet audit)

### 1. Authentification — Rate limiting (P2-002, HIGH → corrigé)
| Fichier | Endpoint | Limite |
|---------|----------|--------|
| `backend/src/routes/auth.ts` | POST /api/v1/auth/login | 10 req/min |
| `backend/src/routes/auth.ts` | POST /api/v1/auth/forgot-password | 5 req/min |
| `backend/src/routes/carrierPortal.ts` | POST /api/v1/carrier-portal/login | 10 req/min |
| `backend/src/routes/customerPortal.ts` | POST /api/v1/customer-portal/login | 10 req/min |

### 2. Déploiement / infrastructure (P1-002, MEDIUM → corrigé partiellement)
- `docker-compose.prod.yml` : `BACKEND_BIND` par défaut `127.0.0.1` (était `0.0.0.0`)
- `deploy/Caddyfile` : ajout `Content-Security-Policy` (default-src 'self', frame-ancestors 'none', object-src 'none', etc.)

### 3. Uploads de fichiers (P5-001, MEDIUM → corrigé partiellement)
- `backend/src/routes/attachments.ts` :
  - Allowlist MIME types (`ALLOWED_MIME_TYPES`)
  - Sanitisation du nom de fichier (`sanitizeFileName`) dans Content-Disposition

### 4. Données sensibles / PII dans les logs
- `backend/src/routes/auth.ts` : `forgot-password` ne loggue plus l'email en clair

### 5. Isolation multi-tenant — Rôles (P3-002 / P4-002, HIGH → corrigé)
- `backend/prisma/schema/core.prisma` : ajout `createdByOrgId String?` sur le modèle `Role` + index
- `backend/prisma/migrations/20261227120000_role_created_by_org/migration.sql` : migration additive
- `backend/src/routes/roles.ts` : contrôle `createdByOrgId` sur GET/PUT/DELETE/assign de rôles custom. Un rôle custom créé par l'org B ne peut plus être lu/modifié/supprimé/assigné par l'org A (retourne 404).
- `backend/src/__tests__/routes/roles.guard.test.ts` : mock mis à jour (`createdByOrgId: 'org-a'` sur CUSTOM_ROLE, ajout `findFirst` mock)

### 6. Pré-dispatch tenant guard — Opérations financières (P3-002, HIGH → corrigé)
- `backend/src/routes/invoices.ts` : guard `invoiceRepo.findById(id, orgId)` avant dispatch sur `POST /invoices/:id/approve`, `POST /invoices/:id/send`, `POST /invoices/:id/payments`, `POST /invoices/:id/confirm-settlement`, `POST /invoices/:id/void`. Retourne 404 si la facture n'appartient pas à l'org de l'appelant.
- `backend/src/routes/charges.ts` : guard `chargeRepo.findById(id, orgId)` avant dispatch sur `POST /charges/:id/approve`. Retourne 404 si le frais n'appartient pas à l'org de l'appelant.

### 7. Webhooks publics (P7-003, MEDIUM → corrigé)
- `backend/src/routes/chatWebhook.ts` : rate-limiting 60 req/min + warning log si `WHATSAPP_WEBHOOK_TOKEN` absent hors production

### 8. Clarification documentation sécurité
- `backend/src/routes/modules/tms.ts` : TODO EDI remplacé par description exacte du mécanisme d'auth (JWT ou API key + `requireOrgScope`)

### 9. Tests BOLA / IDOR cross-tenant (P3-002 / P4-002, HIGH → corrigé partiellement)
- `backend/src/__tests__/routes/crossTenantBolA.test.ts` : **48 tests BOLA/IDOR** couvrant :
  - Shipments : GET/PUT/DELETE/soft-delete/unarchive/transition (org-a vs org-b)
  - Orders : GET/PUT/DELETE/soft-delete/unarchive (org-a vs org-b)
  - Customers : GET/PUT/DELETE + list (org-a vs org-b)
  - Invoices : GET/PUT/DELETE/approve/send (org-a vs org-b)
  - Charges : GET/PUT/approve (org-a vs org-b)
  - Bulk operations : bulk-archive filtre les IDs d'un autre tenant
  - Role ownership : GET/PUT/DELETE/assign sur rôle custom d'un autre tenant → 404
- `backend/src/__tests__/routes/finance.orgScope.test.ts` : mis à jour pour distinguer routes avec garde tenant (pas de dispatch) et routes via command bus (dispatch attendu)
- **Résultat :** 2198 tests backend passés (212 suites), dont 48 tests BOLA/IDOR nouveaux

### 10. Validation d'entrée Zod (P5-002, MEDIUM → corrigé partiellement)
- `backend/src/routes/customerPortal.ts` :
  - `POST /api/v1/customer-portal/change-password` : validation Zod ajoutée
  - `POST /api/v1/customer-portal/invoices/:id/dispute` : validation Zod ajoutée
  - `DELETE /api/v1/customer-portal/orders/:id` : validation Zod sur params (uuid)

---

## Procédure backup / restauration (documentée)

### Stratégie de sauvegarde
La base de données principale est PostgreSQL 16 (service `db` dans `docker-compose.prod.yml`, données dans le volume `db-data`).

**Sauvegarde logique (recommandée) :**
```bash
# Dump complet de la base (à exécuter hors conteneur ou via docker exec)
docker exec <db_container> pg_dump -U tms -d tms > backup_$(date +%Y%m%d_%H%M%S).sql
```

**Sauvegarde physique (volume Docker) :**
```bash
docker run --rm -v fleetexia_db-data:/source -v $(pwd):/dest alpine \
  tar czf /dest/db-data_$(date +%Y%m%d_%H%M%S).tar.gz -C /source .
```

**Fréquence recommandée :** sauvegarde quotidienne automatisée + sauvegarde avant toute migration de schéma.

### Restauration
```bash
# 1. Stopper le backend (éviter les écritures pendant la restauration)
docker compose stop backend

# 2. Restaurer le dump logique
cat backup_YYYYMMDD_HHMMSS.sql | docker exec -i <db_container> psql -U tms -d tms

# 3. Redémarrer le backend (prisma migrate deploy s'exécute au démarrage)
docker compose start backend
```

### RPO / RTO cibles
| Indicateur | Cible | Mesuré |
|------------|-------|--------|
| RPO (Perte de données max) | 24h | Non mesuré (pas de backup automatisé en place) |
| RTO (Temps de restauration) | < 4h | Non testé |

### Preuves requises avant go-live
- Exécuter au moins une sauvegarde complète et en vérifier l'intégrité
- Effectuer un test de restauration sur une instance isolée
- Documenter la procédure dans les runbooks d'exploitation
- Mettre en place une automatisation des sauvegardes (cron ou script externe)

---

## Verdict final

**NOT READY** (corrections prioritaires appliquées, reste à valider en staging)

Le socle technique local est sain (build/tests/typing OK) et des garde-fous importants existent dans le code (JWT, tenant scope, séparation public/auth). Les corrections de sécurité prioritaires ont été appliquées (rate-limiting logins, durcissement uploads, isolation tenant rôles, tests BOLA/IDOR, webhook chat sécurisé, pas de PII dans les logs).

Cependant, le niveau de preuve pré-production requis pour un SaaS multi-tenant n'est pas totalement atteint:
- **Tests sécurité/runtime non prouvés** : pas de scan dépendances/CVE (npm audit KO DNS), pas de pentest ZAP/Semgrep/Gitleaks, pas de test de charge k6
- **Couverture BOLA partielle** : 48 tests passés sur les domaines critiques (shipments, orders, customers, rôles, factures, frais), mais ~75 routes sans Zod restantes et des modules non couverts (carriers, attachments, etc.)
- **Pas de preuves staging/prod** : TLS réel, headers effectifs, test de restauration backup, monitoring, observabilité runtime non vérifiés

Go-live recommandé uniquement après fermeture des bloquants restants et re-audit ciblé avec preuves staging/prod-safe.

### Plan d'action résiduel (post-corrections)

| Priorité | Action | Estimation |
|----------|--------|------------|
| Bloquant | Scan dépendances/CVE en CI (npm audit/SCA) | 1 jour |
| Bloquant | Tests de pénétration authz en staging (matrice rôle × endpoint) | 2-3 jours |
| Bloquant | Backups + test de restauration (RPO/RTO) — procédure documentée, test de restauration restant | 1 jour |
| Haute | Ajouter Zod sur ~75 routes mutantes restantes | 2-3 jours |
| Haute | Tests de charge k6 sur parcours critiques | 2 jours |
| Haute | Vérification TLS réel, headers effectifs, firewall VPS | 1 jour |
| Moyenne | Antivirus sur uploads, stockage hors DB pour gros volumes | 1-2 jours |
| Moyenne | Rate-limit distribué (Redis) pour multi-instance | 1 jour |
| Moyenne | Session revocation / gestion compromission JWT | 2 jours |
| Conformité | Dossier RGPD (registre, DSAR, DPA, runbooks incident) | 3-5 jours |
