/** "Changed the story" under an answer in the chat, in OpenFilm's own line with its Undo: a press shows on the board what was changed, card after card (plugins/story/src/bench.tsx hears it). */
import { ChevronRight } from 'lucide-react';
import { changedCards, type Changes } from './steps.ts';
export { changedWords } from './steps.ts';

export function Changed({ words, changes }: { words: string; changes: Changes }) {
  const cards = changedCards(changes);
  if (!cards) return words;
  return (
    <button
      type="button"
      data-testid="changed-show"
      className="flex max-w-full items-center gap-0.5 truncate transition hover:text-[var(--accent)]"
      onClick={() => window.dispatchEvent(new CustomEvent('pominis:changed', { detail: cards }))}
    >
      {words}
      <ChevronRight size={14} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
    </button>
  );
}
