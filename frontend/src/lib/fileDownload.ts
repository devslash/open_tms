import { API_URL } from '../api';
import { readApiError } from './apiFeedback';

/**
 * Télécharge un fichier depuis l'API en passant par le fetch intercepté
 * (authFetch) afin que le jeton d'authentification soit envoyé. Un simple
 * window.open ou <a href> contourne l'intercepteur et reçoit un 401.
 */
export async function downloadApiFile(path: string, fallbackFileName: string): Promise<void> {
  const url = path.startsWith('http') ? path : `${API_URL}${path}`;
  const res = await fetch(url);

  if (!res.ok) {
    const message = await readApiError(res, 'Téléchargement impossible');
    throw new Error(message);
  }

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const utf8Name = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  const plainName = disposition.match(/filename="?([^";]+)"?/i);
  const fileName = utf8Name ? decodeURIComponent(utf8Name[1]) : plainName?.[1] || fallbackFileName;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
