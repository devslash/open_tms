import { ExternalLink } from 'lucide-react';

export const SOLUTION_PRESENTATION_URL =
  'https://open-tms-marketing.web.app/presentations/tms-presentation.html';

/**
 * The commercial presentation belongs to demo instances only. Client builds hide the link;
 * local dev defaults to the demo profile so the link is visible while working on the app.
 */
export function isSolutionPresentationLinkVisible(): boolean {
  const profile = (import.meta.env.VITE_BUILD_PROFILE || '').trim().toLowerCase();
  if (profile === 'demo') return true;
  if (profile === 'client') return false;
  return import.meta.env.DEV !== false;
}

export function SolutionPresentationLink({ className = '' }: { className?: string }) {
  if (!isSolutionPresentationLinkVisible()) return null;

  return (
    <a
      href={SOLUTION_PRESENTATION_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:underline ${className}`}
    >
      Présentation de la solution
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}
