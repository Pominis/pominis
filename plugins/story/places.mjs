// Which file stands behind a name our page imports: the build (build.mjs) and the type check (pominis/dev/types.mjs) ask the same list.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const WEB = join(here, 'studio');
const S = join(WEB, 'features/story');
const src = (f) => join(here, 'src', f);
export const OURS = {
  page: join(S, 'StoryPage.tsx'),
  nav: join(S, 'storyNav.ts'),
  status: join(S, 'status.ts'),
  core: join(S, 'core/index.ts'),
  document: join(S, 'useStoryDocument.ts'),
  player: join(S, 'player/index.ts'),
  playtest: join(S, 'StoryPlaytest.tsx'),
  clips: join(S, 'usePlaytestClips.ts'),
  'model-clips': join(S, 'model/clips.ts'),
  items: join(S, 'useCanvasItems.ts'),
  'model-playtest': join(S, 'model/playtest.ts'),
  'by-hand': join(S, 'model/byHand.ts'),
  places: join(S, 'board/places.ts'),
  takes: join(S, 'model/takes.ts'),
  messages: join(WEB, 'i18n/messages.ts'),
};
/** What this folder's adapter puts in place of a file of the page. */
export function inPlace(path, importer) {
  if (/\/host\/project\.ts$/.test(path)) return src('project.ts');
  if (path === '@xyflow/react') return src('flow.ts'); // the canvas's own copy
  if (!importer.startsWith(S)) return null;
  return /\/host\.ts$/.test(path) ? src('host.ts') : /\/useStoryDocument\.ts$/.test(path) ? src('document.ts') : null;
}
