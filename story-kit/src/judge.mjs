/**
 * What is to be said of a story: section 7 of the format, by the checker the Studio uses. Without files and without Node, so that the commands (check.mjs) and the
 * page in a browser (try.mjs) say the same.
 */
import {
  AFTER_VOICE_SECONDS,
  checkShape,
  linesOf,
  packageGaps,
  storyStats,
  unknownSpeakers,
  walkStory,
  weigh,
  whoSpeaks,
} from '../../plugins/story/core.mjs';
import { readPlaces } from './lines.mjs';
import { sentence } from './say.mjs';

/** How long the voices of a package are, by scene, language and line; a picture that `stays` holds its line as long. */
function voicesOf({ nodes, voices = {}, pictures = {}, files = [], languages }) {
  const long = new Map(files.map(({ path, seconds }) => [path, seconds]));
  const out = {};
  const hold = (id, tag, line, seconds) => {
    const text = nodes[id]?.text;
    const { whole } = linesOf((typeof text === 'object' ? text[tag] : text) ?? '')[line] ?? {};
    if (whole === undefined || !(seconds > 0)) return;
    const own = ((out[id] ??= {})[tag] ??= {});
    own[whole] = Math.max(own[whole] ?? 0, seconds);
  };
  for (const [id, tags] of Object.entries(voices))
    for (const [tag, list] of Object.entries(tags)) list.forEach((path, line) => hold(id, tag, line, long.get(path)));
  for (const [id, list] of Object.entries(pictures))
    for (const { stays, from = 1 } of list) hold(id, languages.default, from - 1, stays - AFTER_VOICE_SECONDS);
  return out;
}

/**
 * { findings: [{ code, level, place, text, params?, fix?, line? }], stats, speaks, choices, sameLast }. Once nothing is wrong with its shape: `stats`; `speaks`, the names of who
 * speaks; `choices`, what each choice makes a difference for, and `sameLast`, the endings that end with the same clip or picture as another one (section 7 of the format).
 * `text`: the file as it is written, whose lines are told where `lines` is not false. `language`: of the sentences, English or Chinese. `more`: findings to be added once the shape is right.
 */
export async function judge({ story, text, draft = true, lines = true }, language = 'en', more = async () => []) {
  const shape = checkShape(story, { published: !draft, bytes: new TextEncoder().encode(text).length });
  const whole = !shape.some((one) => one.level === 'error');
  const { lineOf, twice } = lines ? readPlaces(text) : { lineOf: null, twice: [] };
  const found = [
    ...twice.map(({ place, line, first }) => ({
      code: 'shape_name_twice',
      level: 'error',
      place,
      params: { name: place.split('/').at(-1).replaceAll('~1', '/').replaceAll('~0', '~'), first },
      line,
    })),
    ...shape,
    ...(whole ? [...walkStory(story).findings, ...packageGaps(story), ...unknownSpeakers(story), ...(await more())] : []),
  ];
  const findings = found.map(({ code, level, place, params, fix, line = code === 'file' ? undefined : lineOf?.(place) }) => ({
    code,
    level,
    place,
    text: sentence({ code, params }, language, story),
    ...(params && { params }),
    ...(fix && { fix }),
    ...(line && { line }),
  }));
  return {
    findings,
    stats: whole ? storyStats(story, story.clips ?? {}) : null,
    speaks: whole ? [...whoSpeaks(story).keys()] : [],
    ...(whole ? weigh(story, story.clips ?? {}, voicesOf(story)) : { choices: [], sameLast: [] }),
  };
}
