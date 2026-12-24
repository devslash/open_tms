/**
 * Base URL de l'API.
 *
 * - En développement local (localhost), on garde l'appel direct au backend sur
 *   le port 3001.
 * - Derrière un tunnel / un reverse proxy (hôte distant), on utilise des URLs
 *   relatives `/api/...` : Vite (ou le reverse proxy en production) relaie vers
 *   le backend. Sans cela, le navigateur distant appellerait son propre
 *   localhost:3001 et la connexion échouerait avec une erreur réseau.
 * - VITE_API_URL force explicitement une URL (déploiements séparés).
 */
const configuredApiUrl = (import.meta.env.VITE_API_URL || '').trim();
const isLocalHost =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1', '[::1]', '::1'].includes(window.location.hostname);

export const API_URL = configuredApiUrl || (isLocalHost ? 'http://localhost:3001' : '');
