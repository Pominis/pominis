/**
 * The finished story that lies on the shelf from the first start on (plugins/story/sample.mjs), a project like any other: marked as an example,
 * opened to be played, with its board in the tab beside it. In the bin it stays away; the menu beside "New project" has it still.
 */
import { studioHost } from '../../packages/openfilm/studio/ui/src/lib/host.ts';
import { openNext } from './doors.ts';
import { guest } from './online.ts';
import { by, tongue } from './tongue.ts';

const asked = async (language: string, first: boolean) => {
  const answer = await fetch('/api/plugins/story/sample', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ language, first }),
  });
  const said = await answer.json().catch(() => null);
  if (!answer.ok) throw new Error(said?.error ?? String(answer.status));
  return said as { project: { id: string } | null; made: boolean };
};
let told = '';
/** Lays it on the shelf once, told in the language of the page; the lists are read again when that has changed something. A guest who changes the language sees another one of those that lie there. */
export async function laySample(language: string): Promise<void> {
  const page = document.documentElement;
  page.toggleAttribute('data-laying', true);
  const said = await asked(language, true).catch(() => null);
  if (said?.made || (guest() && told && told !== language)) document.dispatchEvent(new Event('visibilitychange'));
  told = language;
  setTimeout(() => page.toggleAttribute('data-laying', false), 500);
}
export async function openSample(at: 'play' | 'story' = 'play'): Promise<void> {
  const { project } = await asked(tongue(), false);
  if (!project) return;
  openNext(project.id, at);
  studioHost?.tabs?.open(project.id);
}
/** What its card says it is. */
export const exampleSaid = () => by({ zh: '示例', en: 'Example', ja: '見本', ko: '예제', es: 'Ejemplo' });
/** A press on a card of the shelf opens it, the example to be played and everybody's own as they left it; with ⌘, Ctrl or ⇧ it is chosen, as OpenFilm has it. */
export function pressed(project: object | null, event: Pick<MouseEvent, 'target' | 'metaKey' | 'ctrlKey' | 'shiftKey'>): boolean {
  const { example, id, missing } = (project ?? {}) as { example?: boolean; id?: string; missing?: boolean };
  if (!id || missing || event.metaKey || event.ctrlKey || event.shiftKey || (event.target as Element).closest('button,input')) return false;
  if (example) openNext(id, 'play');
  return true;
}
