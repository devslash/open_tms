/**
 * Helpers partagés pour les messages d'erreur des appels API.
 *
 * Les routes backend renvoient `{ data: null, error: '...' }` (souvent en anglais).
 * On traduit les erreurs métier connues et on fournit toujours un message français
 * de repli, au lieu d"afficher « Échec de l'enregistrement » ou le texte brut de l"API.
 */

const KNOWN_ERRORS: Array<[RegExp, string]> = [
  [/not found/i, 'Élément introuvable.'],
  [/already exists|duplicate key|unique constraint/i, 'Cet enregistrement existe déjà.'],
  [/permission|forbidden|not allowed|insufficient/i, 'Vous n’avez pas les droits nécessaires pour effectuer cette action.'],
  [/unauthori[sz]ed|invalid token|token expired|session expired/i, 'Votre session a expiré. Veuillez vous reconnecter.'],
  [/is required|required field|must be provided/i, 'Un champ obligatoire est manquant.'],
  [/invalid|must be a|expected/i, 'Les données saisies sont invalides. Vérifiez les champs du formulaire.'],
  [/cannot be deleted|can't be deleted|is referenced|in use|assigned to|has .* assigned/i, 'Action impossible : cet élément est utilisé par d’autres données. Archivez-le plutôt que de le supprimer.'],
  [/already archived/i, 'Cet élément est déjà archivé.'],
  [/failed to fetch|network|load failed|econnrefused/i, 'Impossible de contacter le serveur. Vérifiez votre connexion puis réessayez.'],
];

function extractRawError(input: any): string {
  if (!input) return '';
  if (typeof input === 'string') return input;
  if (typeof input?.error === 'string') return input.error;
  if (typeof input?.message === 'string') return input.message;
  if (typeof input?.error?.message === 'string') return input.error.message;
  if (Array.isArray(input?.error)) {
    return input.error.map((item: any) => item?.message || String(item)).join(', ');
  }
  if (Array.isArray(input)) {
    return input.map((item: any) => item?.message || String(item)).join(', ');
  }
  return '';
}

/** Retourne un message d'erreur lisible en français à partir d'un corps JSON d'API. */
export function getApiErrorMessage(json: any, fallback: string): string {
  const raw = extractRawError(json);
  if (!raw) return fallback;
  for (const [pattern, message] of KNOWN_ERRORS) {
    if (pattern.test(raw)) return message;
  }
  return raw;
}

/** Lit le corps d'une réponse HTTP en erreur et retourne un message français. */
export async function readApiError(res: Response, fallback: string): Promise<string> {
  const json = await res.json().catch(() => null);
  return getApiErrorMessage(json, `${fallback} (code HTTP ${res.status})`);
}

/** Normalise n'importe quelle exception (fetch, network, serveur) en message français. */
export function getErrorMessage(err: any, fallback: string): string {
  const raw = extractRawError(err);
  if (!raw) return fallback;
  for (const [pattern, message] of KNOWN_ERRORS) {
    if (pattern.test(raw)) return message;
  }
  return raw;
}
