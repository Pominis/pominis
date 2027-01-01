/**
 * The captions of a time line as a viewer gets them (core/look.ts): what each says and when, and how it looks where that is another look than the lines
 * of the story have. The look is read by OpenFilm's own readers of a caption file. What a viewer's page cannot show is named, before anybody presses.
 */
import { cssRules, cueLayout, cuePlain, readVtt, regionBox } from '../film/lib/captions.mjs';
import { safeLook } from './core.mjs';
import { varsOf } from './theirs.mjs';

const said = (rules, prelude) =>
  Object.fromEntries(
    rules
      .filter((one) => one.prelude.replace(/\s+/g, '') === prelude)
      .flatMap(({ block }) =>
        block.split(';').flatMap((part) => {
          const at = part.indexOf(':');
          return at > 0 ? [[part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim()]] : [];
        }),
      ),
  );
const number = (text) => {
  const n = Number.parseFloat(text);
  return Number.isFinite(n) ? n : null;
};
const three = (n) => Math.round(n * 1000) / 1000;
/** Families that every telephone and computer has, or something that stands in for them. */
const COMMON =
  /^(?:-apple-system|system-ui|sans-serif|serif|monospace|ui-[a-z-]+|PingFang (?:SC|TC|HK)|Helvetica(?: Neue)?|Arial|Georgia|Times(?: New Roman)?|Songti SC|STSong|Heiti SC|Kaiti SC|STKaiti|Hiragino Sans GB|Microsoft YaHei|Noto Sans(?: SC)?|Roboto|Verdana|Courier New)$/i;

/** Everything a cue is drawn by, in one measure: sizes as shares of the frame's short side. `wide`: the frame lies on its side. */
function lookOf(cue, base, own, regions, wide) {
  const vars = { ...varsOf(base), ...varsOf(own) };
  const css = { ...base, ...own };
  const size = /cqh|vh/.test(vars['--size'] ?? '') ? number(vars['--size']) * (wide ? 1 : 16 / 9) : number(vars['--size'] ?? '5');
  const at = cueLayout(cue.settings, new Set(regions.keys()));
  const box = at.mode === 'region' ? regions.get(at.region) : null;
  const place = box
    ? { left: box.left / 100, width: box.width / 100, bottom: three(1 - (box.top + box.height) / 100) }
    : {
        left: at.left / 100,
        width: at.width / 100,
        ...(at.top !== undefined
          ? { top: three(at.top / 100), ...(at.shift ? { middle: true } : {}) }
          : { bottom: three((at.bottom ?? 4) / 100) }),
      };
  const none = (value, but = /^(?:none|transparent|0|normal)$/) => (value === undefined || but.test(value) ? undefined : value);
  const family = vars['--font'];
  const edge = number(vars['--stroke']);
  return {
    size,
    color: vars['--color'],
    fill: none(vars['--fill']),
    font: family,
    weight: number(vars['--weight'] ?? '400'),
    italic: vars['--italic'] === 'italic' || /italic|oblique/.test(css['font-style'] ?? ''),
    underline: /underline/.test(css['text-decoration'] ?? ''),
    spacing: number(vars['--spacing']) ?? 0,
    leading: number(css['line-height']) ?? number(/\/([\d.]+)/.exec(css.font ?? '')?.[1]) ?? 1.25,
    align: at.align,
    edge: edge ? [edge, vars['--stroke-color'] ?? '#000000'] : undefined,
    box: none(vars['--box']),
    shadow: vars['--shadow'] ?? 'none',
    place,
    moves: ['--in', '--loop', '--out'].some((name) => none(vars[name])) || Boolean(none(css.animation)),
    other: Boolean(none(vars['--glow']) || none(css.rotate) || none(css.transform) || none(css.scale) || none(css.opacity, /^1$/)),
  };
}
/** `base`: the look the captions had when the time line was made. Only what is different is carried. */
const KEYS = ['color', 'fill', 'font', 'weight', 'italic', 'underline', 'spacing', 'leading', 'align', 'edge', 'box', 'shadow', 'place'];
function different(look, base, line = base.size) {
  const out = {};
  if (Math.abs(look.size - base.size) > 0.01) out.scale = three(look.size / line);
  for (const key of KEYS) if (look[key] !== undefined && JSON.stringify(look[key]) !== JSON.stringify(base[key])) out[key] = look[key];
  return safeLook(out);
}

const share = (n) => `${Math.round(n * 1000) / 10}%`;
/**
 * The other way round: a look as a caption file says it. `size`: how large a line is without one, in cqmin. Gives { rule, settings }: what stands in
 * `::cue`, and behind the time of a cue (null: where the lines of a story stand).
 */
export function asCss(look, size) {
  const one = look ?? {};
  const says = {
    'font-size': one.scale && `${Math.round(one.scale * size * 1e4) / 1e4}cqmin`,
    color: one.color,
    '--fill': one.fill,
    'font-family': one.font,
    'font-weight': one.weight,
    'font-style': one.italic === undefined ? undefined : one.italic ? 'italic' : 'normal',
    'text-decoration': one.underline === undefined ? undefined : one.underline ? 'underline' : 'none',
    'letter-spacing': one.spacing === undefined ? undefined : `${one.spacing}em`,
    'line-height': one.leading,
    '-webkit-text-stroke': one.edge && `${one.edge[0]}em ${one.edge[1]}`,
    'paint-order': one.edge && 'stroke fill',
    background: one.box,
    'text-shadow': one.shadow,
  };
  const rule = Object.entries(says)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ');
  const { place, align = 'left' } = one;
  if (!place) return { rule, settings: one.align ? `region:words align:${align}` : null };
  const at = align === 'left' ? place.left : align === 'right' ? place.left + place.width : place.left + place.width / 2;
  const line = place.top === undefined ? `${share(1 - place.bottom)},end` : `${share(place.top)}${place.middle ? ',center' : ''}`;
  return { rule, settings: `line:${line} position:${share(at)} size:${share(place.width)} align:${align}` };
}

/**
 * `vtt`: the captions as somebody has them now; `made`: as the time line was made. Gives { captions: [{ start, end, text, look? }], look, changed,
 * cannot }: `look`: of all of them (`ruled`: as the file says it for all, so that captions in other languages can wear it, too); `changed`: whether anything about their look is another; `cannot`: 'font' (a viewer may not have it), 'motion',
 * 'effect': what is seen in Cut only.
 */
export function dressed(vtt, made, wide, ruled = false) {
  const [now, was] = [vtt, made].map(readVtt);
  const [rules, before] = [now, was].map((one) => cssRules(one.styles.join('\n')));
  const regions = new Map(now.regions.map(regionBox).map((box) => [box.id, box]));
  const old = new Map(was.regions.map(regionBox).map((box) => [box.id, box]));
  const base = lookOf(was.cues[0] ?? { settings: '' }, said(before, '::cue'), {}, old, wide);
  const every = said(rules, '::cue');
  const cannot = new Set();
  const looks = now.cues.map((cue) => lookOf(cue, every, said(rules, `::cue(#${cue.id})`), regions, wide));
  const often = (list) => list.toSorted((a, b) => list.filter((one) => one === b).length - list.filter((one) => one === a).length)[0];
  const all = ruled ? lookOf({ settings: often(now.cues.map((cue) => cue.settings)) ?? '' }, every, {}, regions, wide) : null;
  const each = looks.map((look) => (all ? different(look, all, base.size) : different(look, base)));
  if (rules.some(({ prelude }) => /:(?:past|future)\b/.test(prelude) && /::cue/.test(prelude))) cannot.add('motion');
  for (const look of looks) {
    if (look.moves) cannot.add('motion');
    if (look.other) cannot.add('effect');
    if (look.font && look.font !== base.font && !COMMON.test(look.font.split(',')[0].replace(/["']/g, '').trim())) cannot.add('font');
  }
  const shared = all
    ? different(all, base) ?? {}
    : each.length && each.every(Boolean)
    ? Object.fromEntries(
        Object.entries(each[0]).filter(([key, value]) => each.every((one) => JSON.stringify(one[key]) === JSON.stringify(value))),
      )
    : {};
  const look = Object.keys(shared).length ? shared : null;
  const captions = now.cues
    .flatMap((cue, n) => {
      const text = cuePlain(cue.text)
        .replace(/[ \t\u00a0]+/g, ' ')
        .split('\n')
        .map((one) => one.trim())
        .filter(Boolean)
        .join('\n');
      if (!text) return [];
      const own = Object.fromEntries(Object.entries(each[n] ?? {}).filter(([key]) => all || !(key in shared)));
      return [{ start: three(cue.start), end: three(cue.end), text, ...(Object.keys(own).length ? { look: own } : {}) }];
    })
    .sort((a, b) => a.start - b.start);
  return { captions, look, changed: each.some(Boolean) || Boolean(look) || cannot.size > 0, cannot: [...cannot] };
}
