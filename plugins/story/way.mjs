/**
 * One way through the story as an ordinary film: a time line of the project (`timelines/way-<ending>`) with the scenes of that way as they stand
 * in Cut, one after the other, and for a moment what was picked at each choice. OpenFilm's export makes the video of it, or a draft for CapCut.
 * The clips themselves are laid there, not films in a film: so an editor gets pictures, voices and captions to work on, and music goes on.
 *
 * Or the fifteen seconds that lead to the first choice, for people who do not know the story yet: they end on the question with its options, the
 * title, whose it is, and where it can be played (`clip`).
 */
import { readingSeconds, routeSteps } from './core.mjs';
import { join } from 'node:path';
import { SLOWLY, cssOf, frameOf, headOf, plainOf, seconds as lengthOf } from './cut.mjs';
import { dressed } from './dress.mjs';
import { lastFrame } from './ends.mjs';
import { movedFilmText } from '../film/server/timelines.mjs';
import { by } from './speak.mjs';

const CHOICE = 2.6;
const END = 5.5;
/** Music under who speaks, and where nobody does: at a question, and over the words of the ending, with which it goes out. */
const MUSIC = { under: 0.25, alone: 0.8, up: 0.9, out: 3.2 };
/** What darkens the picture under words, as the player has it (story-player.css `.psp-shade`): a page over the pictures for as long as somebody speaks. */
const shade = (wide) => `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>html, body { margin: 0; height: 100%; } body { background: ${
  wide
    ? 'linear-gradient(rgba(0, 0, 0, 0) 45%, rgba(0, 0, 0, .82) 88%)'
    : 'linear-gradient(rgba(0, 0, 0, 0) 38%, rgba(0, 0, 0, .62) 66%, rgba(0, 0, 0, .88) 88%)'
}; }</style>
</head>
<body>
<script>window.film = { frame() {} };</script>
</body>
</html>
`;
const round = (n) => Math.round(n * 1000) / 1000;
const say = (story, text) => (typeof text === 'string' ? text : text?.[story.languages.default] ?? '');
const html = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const clock = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23);
/** A page over the picture, in the look of the player: the question with its options, of which one lights up, or the ending. */
function card([w, h], head, options = [], picked = -1, small = '', words = '') {
  const u = (w > h ? h : w) / 390;
  return `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<style>
html, body { margin: 0; height: 100%; } body { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: ${
    12 * u
  }px; box-sizing: border-box; padding: 0 ${22 * u}px ${
    h * (options.length ? 0.12 : 0.16)
  }px; background: linear-gradient(transparent 35%, rgba(0,0,0,.72) 78%); color: #fff; text-align: center; font-family: -apple-system, "PingFang SC", "Helvetica Neue", sans-serif; }
h1 { margin: 0 0 ${6 * u}px; font: 400 ${
    (options.length ? 21 : 28) * u
  }px/1.35 "Songti SC", "STSong", Georgia, serif; text-wrap: balance; text-shadow: 0 ${2 * u}px ${
    10 * u
  }px rgba(0,0,0,.7); } small { font-size: ${13 * u}px; opacity: .74; }
p { box-sizing: border-box; width: min(100%, ${346 * u}px); margin: 0; padding: ${14 * u}px ${
    24 * u
  }px; border: ${u}px solid rgba(255,255,255,.3); border-radius: ${10 * u}px; background: rgba(255,255,255,.16); font-size: ${
    15.5 * u
  }px; font-weight: 650; line-height: 1.25; } p.on { background: #fff; color: #111; } .gone p:not(.on) { opacity: .35; } blockquote { margin: 0; max-width: ${
    330 * u
  }px; font-size: ${16 * u}px; line-height: 1.6; opacity: .86; text-wrap: balance; }
</style>\n</head>\n<body>\n${small ? `<small>${html(small)}</small>\n` : ''}<h1>${html(head)}</h1>\n${
    words ? `<blockquote>${html(words)}</blockquote>\n` : ''
  }${options.map((one) => `<p>${html(one)}</p>`).join('\n')}\n<script>
const all = [...document.querySelectorAll('p')]; window.film = { frame(t) { document.body.style.opacity = Math.min(1, t / 0.25); const on = t >= 1; document.body.classList.toggle('gone', on); all.forEach((one, n) => one.classList.toggle('on', on && n === ${picked})); } };
</script>\n</body>\n</html>\n`;
}

const CLIP = { all: 15, card: 3.6, most: 6 }; // seconds: of the whole, and of its last picture, at least and at most
/** The last picture of the fifteen seconds: the question as the player asks it, nothing picked; then the title above it and the address below. */
function invitation([w, h], { prompt, options, title, by, address }) {
  const u = (w > h ? h : w) / 390;
  return `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<style>
html, body { margin: 0; height: 100%; } body { display: flex; flex-direction: column; justify-content: space-between; align-items: center; box-sizing: border-box; padding: ${
    h * 0.13
  }px ${26 * u}px ${
    h * 0.17
  }px; background: linear-gradient(rgba(0,0,0,.72), rgba(0,0,0,.18) 40%, rgba(0,0,0,.2) 50%, rgba(0,0,0,.8) 82%); color: #fff; text-align: center; font-family: -apple-system, "PingFang SC", "Helvetica Neue", sans-serif; }
h1, h2 { margin: 0; font-family: "Songti SC", "STSong", Georgia, serif; font-weight: 400; line-height: 1.3; text-wrap: balance; text-shadow: 0 ${
    2 * u
  }px ${12 * u}px rgba(0,0,0,.7); } h1 { font-size: ${38 * u}px; } h2 { margin-bottom: ${6 * u}px; font-size: ${
    22 * u
  }px; } small { display: block; margin-top: ${8 * u}px; font-size: ${13 * u}px; opacity: .8; }
main { display: flex; flex-direction: column; align-items: center; gap: ${
    11 * u
  }px; width: 100%; } p { box-sizing: border-box; width: min(100%, ${338 * u}px); margin: 0; padding: ${13 * u}px ${
    22 * u
  }px; border: ${u}px solid rgba(255,255,255,.34); border-radius: ${10 * u}px; background: rgba(255,255,255,.18); font-size: ${
    16 * u
  }px; font-weight: 650; line-height: 1.25; } b { margin-top: ${10 * u}px; font-size: ${
    17 * u
  }px; font-weight: 650; letter-spacing: .01em; overflow-wrap: anywhere; }
</style>\n</head>\n<body>\n<header class="late"><h1>${html(title)}</h1>${by ? `<small>${html(by)}</small>` : ''}</header>\n<main>${
    prompt ? `<h2>${html(prompt)}</h2>` : ''
  }${options.map((one) => `<p>${html(one)}</p>`).join('')}${address ? `<b class="late">${html(address)}</b>` : ''}</main>\n<script>
const all = [...document.querySelectorAll('p')]; const late = [...document.querySelectorAll('.late')]; const since = (t, from) => Math.max(0, Math.min(1, (t - from) / 0.35)); window.film = { frame(t) { document.body.style.opacity = since(t, 0); all.forEach((one, n) => { one.style.opacity = since(t, 0.15 + n * 0.12); }); late.forEach((one) => { one.style.opacity = since(t, 1); }); } };
</script>\n</body>\n</html>\n`;
}
/** A clip of a time line whose first `from` seconds are cut off: gone, begun later in its file, or earlier on the line; its slow movement stands where it would. */
function beheaded(tag, from) {
  const at = Number(/\sat="([\d.]+)"/.exec(tag)?.[1] ?? 0);
  const part = /#t=([\d.]+),([\d.]+)/.exec(tag);
  if (at >= from - 0.01) return attribute(tag, 'at', () => Math.max(0, round(at - from)));
  if (!part) return null; // a voice or a sound that has begun before
  const speed = Number(/\sspeed="([\d.]+)"/.exec(tag)?.[1] ?? 1);
  const gone = from - at;
  const begins = round(Number(part[1]) + gone * speed);
  if (begins > Number(part[2]) - 0.05) return null;
  return attribute(tag, 'at', () => 0)
    .replace(part[0], `#t=${begins},${part[2]}`)
    .replace(/\soverrides='[^']*"fade"[^']*'/, '')
    .replace(/(animation: \w+ [\d.]+s )(?:(-?[\d.]+)s )?both/, (_all, name, had) => `${name}${round(Number(had ?? 0) - gone)}s both`);
}
const attribute = (tag, name, change) =>
  new RegExp(`\\s${name}="[^"]*"`).test(tag)
    ? tag.replace(new RegExp(`(\\s${name}=")([^"]*)"`), (_all, before, value) => `${before}${change(value)}"`)
    : tag.replace(/>/, ` ${name}="${change('0')}">`);
/** `scenes(id)`: { film, vtt, music }: the scene's time line, and whether its music is the story's own and goes on into the next. `clip`: { by, address }, only the fifteen seconds up to the first choice. Gives { files, seconds, ending }; null: there is no such way, or no choice on it. */
export async function wayOf(root, story, route, scenes, clip = null) {
  const steps = routeSteps(story, route);
  if (!steps) return null;
  const said = (words) => by(story.languages.default, words);
  const frame = frameOf(story);
  const rows = new Map();
  const head = new Set();
  const cues = [];
  const pages = {};
  const runs = [];
  let at = 0;
  let last = null;
  const put = (key, order, tag) => {
    if (!rows.has(key)) rows.set(key, { order, tags: [] });
    rows.get(key).tags.push(tag);
  };
  let waits = 0;
  let beds = [];
  const lines = [];
  let cut = null; // where each line begins, and where the fifteen seconds do
  const alone = []; // from when to when nobody speaks: a question, the ending
  /** What goes on under the cards that came since the last scene: its last picture, and the sound of its place. One that moves goes on as in the player, to its end, and then stands on its last frame. */
  const held = async () => {
    const long = round(waits);
    waits = 0;
    if (!long) return;
    if (last?.img)
      last.row[last.n] = last.row[last.n].replace(/#t=([\d.]+),([\d.]+)/, (_all, from, to) => `#t=${from},${round(Number(to) + long)}`);
    else if (last) {
      const tag = attribute(last.row[last.n].replace(/\s(?:overrides='[^']*'|speed="[^"]*")/g, ''), 'id', (id) => `${id}-on`);
      const [, src, to] = /src="([^"#]+)#t=[\d.]+,([\d.]+)"/.exec(tag) ?? [];
      const file = src && join('timelines/way', src);
      const whole = file ? await lengthOf(join(root, file)).catch(() => 0) : 0;
      const more = Math.min(long, Math.max(0, round(whole - Number(to) - 0.04)));
      const on = more > 0.1 ? more : 0;
      if (on)
        last.row.push(attribute(tag.replace(/#t=[\d.]+,[\d.]+/, `#t=${to},${round(Number(to) + on)}`), 'at', () => round(last.stops)));
      const still = long - on > 0.02 && whole ? await lastFrame(root, file) : null;
      if (still) head.add(/<style>([\s\S]*?)<\/style>/.exec(SLOWLY)[1]);
      if (still)
        last.row.push(
          `<img id="${/\sid="([^"]*)-on"/.exec(tag)[1]}-end" src="../../${html(still)}#t=0,${round(long - on)}" at="${round(
            last.stops + on,
          )}" style="${/\sstyle="([^"]*)"/.exec(tag)?.[1] ?? 'object-fit: cover'}; animation: nearer 18s both">`, // it lives on, as in the player
        );
    }
    for (const bed of beds) {
      const all = await lengthOf(join(root, 'timelines/way', bed.src)).catch(() => 0);
      if (all < 1) continue;
      let from = bed.stops;
      for (let n = bed.to % all, k = 1; from < at - 0.05; n = 0, k += 1) {
        const part = Math.min(all - n, at - from);
        if (part > 0.05)
          bed.row.push(
            attribute(
              attribute(bed.tag.replace(/#t=[\d.]+(?:,[\d.]+)?/, `#t=${round(n)},${round(n + part)}`), 'id', (id) => `${id}-on${k}`),
              'at',
              () => round(from),
            ),
          );
        from += Math.max(part, 0.01);
      }
    }
  };
  const over = (name, page, long, called = '') => {
    waits += long;
    pages[name] = page;
    put(
      'cards',
      1,
      `<iframe id="${name.replace('.html', '')}"${called && ` data-name="${called}"`} src="${name}#t=0,${long}" at="${round(
        at,
      )}"></iframe>`,
    );
    if (runs.length) runs.at(-1).to = at + long;
    if (alone.at(-1)?.to === at) alone.at(-1).to = round(at + long);
    else alone.push({ from: at, to: round(at + long) });
    at = round(at + long);
  };
  /** A question with a clip of its own behind it: that goes on under the card, in place of the last picture. */
  const ground = async (node, long) => {
    const item = story.studio.clips[node]?.source?.item;
    const whole = item ? await lengthOf(join(root, item)).catch(() => 0) : 0;
    if (!whole) return;
    await held();
    const [w, h] = frame;
    const part = round(Math.min(whole, long));
    const style = `left: 0px; top: 0px; width: ${w}px; height: ${h}px; object-fit: cover`;
    put('pictures', 100, `<video id="${node}-ground" src="../../${html(item)}#t=0,${part}" at="${round(at)}" style="${style}"></video>`);
    const row = rows.get('pictures').tags;
    last = { img: false, row, n: row.length - 1, stops: at + part };
    waits -= part;
  };
  for (const { node, option, only } of steps) {
    const one = story.nodes[node];
    if (one.kind === 'choice' && !only && clip) {
      cut = lines.find((from) => at - from <= CLIP.all - CLIP.card) ?? Math.max(0, at - CLIP.all + CLIP.card);
      const long = round(Math.min(CLIP.most, CLIP.all - (at - cut)));
      await ground(node, long);
      over(
        'to-choice.html',
        invitation(frame, {
          prompt: say(story, one.prompt),
          options: one.options.filter((it) => !it.if).map(({ label }) => say(story, label)),
          title: say(story, story.episode.title),
          ...clip,
        }),
        long,
        said({ zh: '第一个选择', en: 'The first choice', ja: '最初の選択', ko: '첫 선택', es: 'La primera decisión' }),
      );
      break;
    }
    if (one.kind === 'choice' && !only) {
      await ground(node, CHOICE);
      over(
        `${node}.html`,
        card(
          frame,
          say(story, one.prompt),
          one.options.map(({ label }) => say(story, label)),
          one.options.findIndex(({ id }) => id === option),
        ),
        CHOICE,
      );
      continue;
    }
    if (one.kind === 'ending') {
      const words = say(story, one.summary).trim();
      over(
        `${node}.html`,
        card(frame, say(story, one.title), [], -1, said({ zh: '结局', en: 'Ending', ja: 'エンディング', ko: '엔딩', es: 'Final' }), words),
        words ? Math.min(11, round(END + readingSeconds(words) - 1)) : END,
      );
      continue;
    }
    if (one.kind !== 'scene') continue;
    await held();
    const { film, vtt, music } = await scenes(node);
    const text = movedFilmText(film, `timelines/${node}`, 'timelines/way');
    let end = at;
    for (const [, style] of text.matchAll(/<style>([\s\S]*?)<\/style>/g)) head.add(style);
    const called = /<audio id="music"[^>]*\sdata-name="([^"]*)"/.exec(film)?.[1] ?? '';
    const tracks = [...text.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)];
    const main = tracks.findIndex(([, , body]) => /\bid="(?:pic-\d|ground"|film["-])/.test(body));
    last = null;
    beds = [];
    tracks.forEach(([, says, body], n) => {
      const flags = (says.match(/\s(hidden|muted)(?==|\s|$)/g) ?? []).join('');
      const title = /title="([^"]*)"/.exec(says)?.[1];
      for (const [tag, kind] of body.matchAll(/<(img|video|audio|iframe)\b[^>]*>(?:<\/\1>)?/g)) {
        const id = /\sid="([^"]*)"/.exec(tag)?.[1] ?? `clip-${n}`;
        if (music !== null && /^music/.test(id)) continue;
        const starts = Number(/\sat="([\d.]+)"/.exec(tag)?.[1] ?? 0);
        const [, from = 0, to = 0] = (/#t=([\d.]+)(?:,([\d.]+))?/.exec(tag) ?? []).map(Number);
        const speed = Number(/\sspeed="([\d.]+)"/.exec(tag)?.[1] ?? 1);
        const key = `${n < main ? `over ${main - n}` : n === main ? 'pictures' : title ?? `under ${n - main}`}${flags}`;
        put(
          key,
          n < main ? 1 + main - n : 100 + n,
          attribute(
            attribute(tag, 'id', () => `${node}-${id}`),
            'at',
            (was) => round(Number(was) + at),
          ),
        );
        rows.get(key).flags = flags;
        if (to) {
          const stops = at + starts + (to - from) / speed;
          if (stops > end) {
            end = stops;
          }
          if (n === main && (!last || stops >= last.stops))
            last = { img: kind !== 'video', row: rows.get(key).tags, n: rows.get(key).tags.length - 1, stops };
          if (/^bed-/.test(id) && !/\s(?:disabled|muted)(?=[\s=>])/.test(tag)) {
            const row = rows.get(key).tags;
            const mine = { tag: row.at(-1), src: /src="([^"#]+)/.exec(tag)[1], row, to, stops };
            const had = beds.findIndex((one) => one.src === mine.src);
            if (had < 0) beds.push(mine);
            else if (stops > beds[had].stops) beds[had] = mine;
          }
        }
      }
    });
    const worn = dressed(vtt, plainOf(story), frame[0] > frame[1]);
    const looks = new Map(worn.captions.map((one) => [one.start, { ...worn.look, ...one.look }]));
    for (const [, from, to, words] of vtt.matchAll(/([\d:.]+) --> ([\d:.]+)[^\n]*\n([^\n]+(?:\n[^\n]+)*)/g)) {
      const [a, b] = [from, to].map((s) => s.split(':').reduce((sum, part) => sum * 60 + Number(part), 0));
      end = Math.max(end, at + b);
      lines.push(at + a);
      if (words !== '\u00a0') cues.push([at + a, at + b, words, cssOf(story, looks.get(round(a)))]);
    }
    /* left out, whatever is playing goes on (section 4 of the format): taken for silence, a film had its train in the first scene only, and was mute from the first question on */
    if (music === undefined && runs.length) runs.at(-1).to = end;
    else if (music) {
      if (runs.at(-1)?.item === music && Math.abs(runs.at(-1).to - at) < 0.01) runs.at(-1).to = end;
      else runs.push({ item: music, called, from: at, to: end });
    } else if (runs.length) runs.push({ item: null, from: at, to: end });
    at = end;
    beds = beds.filter((one) => one.stops > end - 0.3); // one that was cut short there has ended
  }
  if (clip && cut === null) return null;
  await held();
  /** How loud the music is at this moment of the film. */
  const level = (t) => {
    const near = ({ from, to }) => Math.min(1, Math.max(0, Math.min((t - from) / MUSIC.up + 0.3, (to - t) / MUSIC.up + 0.3)));
    const up = clip || !alone.length ? 0 : Math.max(...alone.map((one) => (one.to === at && t > one.from + MUSIC.up ? 1 : near(one))));
    const out = clip ? 1 : Math.min(1, Math.max(0, (at - t) / MUSIC.out));
    return round((MUSIC.under + (MUSIC.alone - MUSIC.under) * up) * out);
  };
  const turns = [
    ...alone.flatMap(({ from, to }) => [from - 0.3 * MUSIC.up, from + 0.7 * MUSIC.up, to - 0.7 * MUSIC.up, to + 0.3 * MUSIC.up]),
    at - MUSIC.out,
  ].map(round);
  for (const { item, called, from, to } of runs.filter((run) => run.item)) {
    const long = await lengthOf(join(root, item)).catch(() => 0);
    for (let n = from; long > 1 && n < to - 0.05; n += long) {
      const stops = round(Math.min(n + long, to));
      const points = [...new Set([round(n), ...turns.filter((t) => t > n + 0.02 && t < stops - 0.02).sort((a, b) => a - b), stops])];
      put(
        'music',
        999,
        `<audio id="music-${rows.get('music')?.tags.length ?? 0}" data-name="${called}" src="../../${html(item)}#t=0,${round(
          stops - n,
        )}" at="${round(n)}" overrides='${JSON.stringify([{ volume: points.map((t) => [round(t - n), level(t)]) }])}'></audio>`,
      );
    }
  }
  const spoken = [];
  for (const [from, to] of cues)
    if (spoken.length && from - spoken.at(-1).to < 1.6) spoken.at(-1).to = Math.max(to, spoken.at(-1).to);
    else spoken.push({ from, to });
  if (spoken.length) pages['shade.html'] = shade(frame[0] > frame[1]);
  spoken.forEach(({ from, to }, n) =>
    put(
      'shade',
      60,
      `<iframe id="shade${n ? `-${n + 1}` : ''}" data-name="${said({
        zh: '字幕底',
        en: 'Shade',
        ja: '字幕の下地',
        ko: '자막 배경',
        es: 'Sombra',
      })}" src="shade.html#t=0,${round(to - from)}" at="${round(from)}" overrides='[{"fade":[0.24,0.4]}]'></iframe>`,
    ),
  );
  if (cut) {
    for (const row of rows.values()) row.tags = row.tags.flatMap((tag) => beheaded(tag, cut) ?? []);
    for (const cue of cues) {
      cue[0] -= cut;
      cue[1] -= cut;
    }
    at -= cut;
  }
  const [w, h] = frame;
  const kept = cues.filter(([a]) => a > -0.01);
  const own = kept.flatMap(([, , , { rule }], n) => (rule ? [`::cue(#l${n + 1}) { ${rule} }\n`] : [])).join('');
  const body = [...rows.values()]
    .filter(({ tags }) => tags.length)
    .sort((a, b) => a.order - b.order)
    .map(({ tags, flags = '' }) => `<section${flags}>\n  ${tags.join('\n  ')}\n</section>`);
  return {
    seconds: round(at),
    ending: clip ? null : steps.at(-1).node,
    files: {
      ...pages,
      'lines.vtt': `${headOf(story).replace(/\n\n$/, `\n${own}\n`)}${kept
        .map(
          ([a, b, words, { settings }], n) => `l${n + 1}\n${clock(a)} --> ${clock(b)} ${settings ?? 'region:words align:left'}\n${words}\n`,
        )
        .join('\n')}`,
      'film.html': `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=${w}, height=${h}">\n${[
        ...head,
      ]
        .map((style) => `<style>${style}</style>\n`)
        .join('')}</head>\n<body>\n<section title="Lines">\n  <track kind="captions" src="lines.vtt" srclang="${
        story.languages.default
      }" label="Lines">\n</section>\n${body.join('\n')}\n</body>\n</html>\n`,
    },
  };
}
