/** A scene, what somebody does to it in Cut, and what happens to it elsewhere: the two sides of the table in join.test.mjs and cuts.test.mjs. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { cueSettings } from '../../../film/lib/captions.mjs';

const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
export const LINES = [
  '（夜里的天台，风很大）',
  '阿青：你来了。',
  '老陈：东西带来了吗？',
  '阿青：钱呢？',
  '（老陈把箱子放在地上）',
  '老陈：你先说，她在哪。',
];
export const story = {
  languages: { default: 'zh' },
  episode: { aspect: '9:16' },
  start: 's1',
  nodes: { s1: { kind: 'scene', title: '天台', text: LINES.join('\n'), music: 'night' } },
  studio: {
    clips: {
      s1: {
        pictures: [
          { item: 'assets/image/s1-p1-aaaaaaaa.png' },
          { item: 'assets/image/s1-p2-aaaaaaaa.png', from: 2, area: [0.2, 0.1, 0.5] },
          { item: 'assets/image/s1-p3-aaaaaaaa.png', from: 3 },
          { item: 'assets/image/s1-p4-aaaaaaaa.png', from: 5, dissolve: true },
          { item: 'assets/image/s1-p5-aaaaaaaa.png', from: 6 },
        ],
        voices: {
          zh: {
            [LINES[1]]: 'assets/audio/v2.wav',
            [LINES[2]]: 'assets/audio/v3.wav',
            [LINES[3]]: 'assets/audio/v4.wav',
            [LINES[5]]: 'assets/audio/v6.wav',
          },
        },
        sounds: [
          { item: 'assets/audio/wind.wav', loop: true },
          { item: 'assets/audio/box.wav', from: 5 },
        ],
      },
    },
    music: { night: { item: 'assets/audio/night.wav' }, day: { item: 'assets/audio/day.wav' } },
  },
};
export async function files() {
  const root = await mkdtemp(path(tmpdir(), 'join-'));
  for (const folder of ['assets/image', 'assets/audio', 'assets/video']) await mkdir(path(root, folder), { recursive: true });
  const stills = ['s1-p1-aaaaaaaa', 's1-p2-aaaaaaaa', 's1-p3-aaaaaaaa', 's1-p4-aaaaaaaa', 's1-p5-aaaaaaaa', 's1-p3-bbbbbbbb', 'mine'];
  for (const name of stills) ff('-f', 'lavfi', '-i', 'testsrc2=s=90x160:d=0.1', '-frames:v', '1', path(root, `assets/image/${name}.png`));
  for (const [name, long] of [
    ['v2', 1.2],
    ['v3', 1.6],
    ['v3b', 2.6],
    ['v4', 0.9],
    ['v6', 2],
    ['wind', 5],
    ['box', 0.7],
    ['night', 40],
    ['day', 30],
    ['mine', 3],
  ])
    ff('-f', 'lavfi', '-i', `sine=f=300:d=${long}`, path(root, `assets/audio/${name}.wav`));
  ff('-f', 'lavfi', '-i', 'testsrc2=s=90x160:d=4', '-pix_fmt', 'yuv420p', path(root, 'assets/video/move.mp4'));
  return root;
}

/** A look of its own for one caption, as their inspector writes it. */
const setCueRuleOf = (vtt, id, css) => vtt.replace(/\n\n(?=l1\n)/, `\n::cue(#${id}) { ${css}; }\n\n`);
const clip = (now) => now.studio.clips.s1;
const text = (now, change) => {
  now.nodes.s1.text = change(now.nodes.s1.text.split('\n')).join('\n');
};
/** What happens to the scene elsewhere. `gone`: old lines and pictures that are not there any more. */
export const CHANGES = {
  'words of another line': { do: (now) => text(now, (all) => all.with(1, '阿青：你终于来了。')), gone: [] },
  'words of the same line': { do: (now) => text(now, (all) => all.with(2, '老陈：东西呢，带来了吗？')), other: [3] },
  'a line written anew': { do: (now) => text(now, (all) => all.with(2, '老陈：少废话，先数一数。')), other: [3] },
  'its voice said again, longer': {
    do: (now) => {
      clip(now).voices.zh[LINES[2]] = 'assets/audio/v3b.wav';
    },
  },
  'a line put in before': {
    do: (now) => {
      text(now, (all) => all.toSpliced(1, 0, '老陈：谁在那儿？'));
      for (const one of [...clip(now).pictures, ...clip(now).sounds]) if ((one.from ?? 1) > 1) one.from += 1;
    },
  },
  'a line taken out before': {
    do: (now) => {
      text(now, (all) => all.toSpliced(1, 1));
      clip(now).pictures.splice(1, 1);
      for (const one of [...clip(now).pictures, ...clip(now).sounds]) if ((one.from ?? 1) > 1) one.from -= 1;
    },
  },
  'the line itself taken out': {
    do: (now) => {
      text(now, (all) => all.toSpliced(2, 1));
      clip(now).pictures.splice(2, 1);
      for (const one of [...clip(now).pictures, ...clip(now).sounds]) if ((one.from ?? 1) > 3) one.from -= 1;
    },
    gone: [3],
  },
  'two lines change places': {
    do: (now) => {
      text(now, (all) => all.with(1, LINES[2]).with(2, LINES[1]));
      const [, a, b] = clip(now).pictures;
      clip(now).pictures.splice(1, 2, { ...b, from: 2 }, { ...a, from: 3 });
    },
  },
  'the picture drawn again': {
    do: (now) => {
      clip(now).pictures[2].item = 'assets/image/s1-p3-bbbbbbbb.png';
    },
  },
  'another picture there': {
    do: (now) => {
      clip(now).pictures[2].item = 'assets/image/mine.png';
    },
    another: true,
  },
  'the picture moves': {
    do: (now) => {
      clip(now).pictures[2].video = 'assets/video/move.mp4';
    },
  },
  'the picture taken away': {
    do: (now) => {
      clip(now).pictures.splice(2, 1);
    },
    unseen: true,
  },
  'a crop by hand': {
    do: (now) => {
      clip(now).pictures[2].area = [0.1, 0.1, 0.6];
    },
  },
  'other music': {
    do: (now) => {
      now.nodes.s1.music = 'day';
    },
  },
  'one more sound': {
    do: (now) => {
      clip(now).sounds.unshift({ item: 'assets/audio/mine.wav', from: 2 });
    },
  },
};
export const tagOf = (film, id) => new RegExp(`<(?:img|video|audio|iframe)\\b[^>]*\\bid="${id}"[^>]*>`).exec(film)?.[0];
const change = (film, id, to) => {
  const was = tagOf(film, id);
  assert.ok(was, id);
  return film.replace(was, to(was));
};
const later = (film, by, from) =>
  film.replace(/(<(?:img|video|audio)\b[^>]*\bat=")([\d.]+)"/g, (all, head, at) =>
    Number(at) >= from ? `${head}${Math.round((Number(at) + by) * 1000) / 1000}"` : all,
  );
/** Their time line moves the captions along with everything else. */
const laterWords = (vtt, by, from) =>
  vtt.replace(/^(\d\d:\d\d:)(\d\d\.\d{3}) --> (\d\d:\d\d:)(\d\d\.\d{3})/gm, (all, a, start, b, end) =>
    Number(start) >= from
      ? `${a}${(Number(start) + by).toFixed(3).padStart(6, '0')} --> ${b}${(Number(end) + by).toFixed(3).padStart(6, '0')}`
      : all,
  );
const cue = (vtt, id, to) => vtt.replace(new RegExp(`(^|\\n)(${id}\\n[^\\n]+\\n[^\\n]+)`), (_all, before_, block) => before_ + to(block));
const own = (film, section) => film.replace('</body>', `${section}\n</body>`);
const styled = (tag, more) => tag.replace(/style="/, `style="${more}; `);
/** What somebody does there, at line 3 and its picture, and how it is known again. `see`: { film, vtt, id(old name), cue(old line) } */
export const WORK = {
  'words of a caption': {
    do: ({ film, vtt }) => ({ film, vtt: cue(vtt, 'l3', (one) => one.replace('东西带来了吗？', '货带来了？')) }),
    see: ({ cue: at }) => at(3)?.text === '货带来了？',
    words: true,
  },
  'look of all captions': {
    do: ({ film, vtt }) => ({ film, vtt: vtt.replace('::cue {', '::cue { --color: #ffe100; --size: 7cqmin;') }),
    see: ({ vtt }) => /::cue \{[^}]*--color: #ffe100/.test(vtt.styles.join('\n')),
  },
  'look of one caption': {
    do: ({ film, vtt }) => ({ film, vtt: setCueRuleOf(vtt, 'l3', '--color: #ff2d55') }),
    see: ({ vtt, cue: at }) => at(3) && new RegExp(`::cue\\(#${at(3).id}\\) \\{[^}]*#ff2d55`).test(vtt.styles.join('\n')),
  },
  'place of the captions': {
    do: ({ film, vtt }) => ({ film, vtt: vtt.replaceAll('region:words align:left', 'line:20%') }),
    see: ({ vtt }) => vtt.cues.every((one) => cueSettings(one.settings).line === '20%'),
  },
  'a caption divided': {
    do: ({ film, vtt }) => ({
      film,
      vtt: cue(vtt, 'l3', (one) => {
        const [, id, from, to] = /^(l3)\n(\S+) --> (\S+)/.exec(one);
        const half = from.replace(/\d{3}$/, '900');
        return `${id}\n${from} --> ${half} region:words align:left\n东西\n\nc9\n${half} --> ${to} region:words align:left\n带来了吗？`;
      }),
    }),
    see: ({ vtt }) => vtt.cues.some((one) => one.id === 'c9' && one.text === '带来了吗？'),
    words: true,
  },
  'a caption taken away': {
    do: ({ film, vtt }) => ({ film, vtt: cue(vtt, 'l3', () => '').replace(/\n{3,}/g, '\n\n') }),
    see: ({ cue: at }) => !at(3),
  },
  'a caption added': {
    do: ({ film, vtt }) => ({ film, vtt: `${vtt}\nc7\n00:00:00.200 --> 00:00:01.500 line:10%\n三天前\n` }),
    see: ({ vtt }) => vtt.cues.some((one) => one.text === '三天前' && Math.abs(one.start - 0.2) < 0.02),
  },
  'a colour on the picture': {
    do: ({ film, vtt }) => ({ film: change(film, 'pic-3', (tag) => styled(tag, 'filter: sepia(.6)')), vtt }),
    see: ({ clip: at }) => /sepia\(\.6\)/.test(at('pic-3')?.style ?? ''),
    picture: true,
  },
  'the picture laid larger': {
    do: ({ film, vtt }) => ({ film: change(film, 'pic-3', (tag) => tag.replace('left: 0px', 'left: -200px')), vtt }),
    see: ({ clip: at }) => at('pic-3')?.box?.x === -200,
    picture: true,
    crop: true,
  },
  'the order of two pictures': {
    do: ({ film, vtt }) => {
      const [, a, long] = /id="pic-2"[^>]*#t=0,([\d.]+)" at="([\d.]+)"/.exec(film).map(Number);
      const [, b] = /id="pic-3"[^>]*#t=0,([\d.]+)"/.exec(film).map(Number);
      return {
        film: change(
          change(film, 'pic-2', (tag) => tag.replace(/ at="[^"]*"/, ` at="${Math.round((long + b) * 1000) / 1000}"`)),
          'pic-3',
          (tag) => tag.replace(/ at="[^"]*"/, ` at="${long}"`),
        ),
        vtt,
        a,
      };
    },
    see: ({ clip: at }) => !at('pic-2') || !at('pic-3') || at('pic-3').at < at('pic-2').at,
    order: true,
  },
  'a picture cut shorter, all after it earlier': {
    do: ({ film, vtt }) => {
      const at = Number(/id="pic-3"[^>]* at="([\d.]+)"/.exec(film)[1]);
      return {
        film: change(later(film, -0.6, at + 0.01), 'pic-3', (tag) =>
          tag.replace(/#t=0,([\d.]+)/, (_all, to) => `#t=0,${Math.round((Number(to) - 0.6) * 1000) / 1000}`),
        ),
        vtt: laterWords(vtt, -0.6, at + 0.01),
      };
    },
    see: ({ clip: at, was, today }) =>
      !at('pic-3') ||
      Math.abs(
        (at('pic-3').time[1] - at('pic-3').time[0]) / (at('pic-3').speed ?? 1) -
          (today('pic-3').time[1] / (today('pic-3').speed ?? 1) - 0.6),
      ) < 0.05 ||
      void was,
  },
  'a picture switched off': {
    do: ({ film, vtt }) => ({ film: change(film, 'pic-3', (tag) => tag.replace('<img ', '<img disabled ')), vtt }),
    see: ({ clip: at }) => at('pic-3')?.disabled === true,
    picture: true,
  },
  'a clip of their own, everything after it later': {
    do: ({ film, vtt }) => {
      const at = Number(/id="pic-4"[^>]* at="([\d.]+)"/.exec(film)[1]);
      return {
        film: later(film, 3, at).replace(
          /( *<img id="pic-4")/,
          `  <video id="mine" src="../../assets/video/move.mp4#t=0,3" at="${at}" style="left: 0px; top: 0px; width: 1080px; height: 1920px"></video>\n$1`,
        ),
        vtt: laterWords(vtt, 3, at),
      };
    },
    see: ({ clip: at, row }) => at('mine')?.time[1] === 3 && Math.abs(row('mine').after - (at('mine').at + 3)) < 0.03,
  },
  'a title over it': {
    do: ({ film, vtt }) => ({
      film: film.replace(
        '<section title="Picture">',
        '<section>\n  <iframe id="title" src="titles/a.html#t=0,2" at="0.5"></iframe>\n</section>\n<section title="Picture">',
      ),
      vtt,
    }),
    see: ({ clip: at }) => Math.abs((at('title')?.at ?? 9) - 0.5) < 0.02,
  },
  'a sound of their own at the line': {
    do: ({ film, vtt }) => {
      const at = Number(/id="line-3"[^>]* at="([\d.]+)"/.exec(film)[1]);
      return {
        film: own(film, `<section>\n  <audio id="bang" src="../../assets/audio/mine.wav#t=0,1" at="${at + 0.3}"></audio>\n</section>`),
        vtt,
      };
    },
    see: ({ clip: at }) => at('bang') && (!at('line-3') || Math.abs(at('bang').at - at('line-3').at - 0.3) < 0.03),
  },
  'a sound louder': {
    do: ({ film, vtt }) => ({ film: change(film, 'sound-2', (tag) => tag.replace('volume="0.8"', 'volume="1.6"')), vtt }),
    see: ({ clip: at }) => at('sound-2')?.volume === 1.6,
  },
  'a voice quieter': {
    do: ({ film, vtt }) => ({ film: change(film, 'line-3', (tag) => tag.replace(/>$/, ' volume="0.5">')), vtt }),
    see: ({ clip: at }) => at('line-3')?.volume === 0.5,
    voice: true,
  },
  'a voice taken away': {
    do: ({ film, vtt }) => ({ film: film.replace(tagOf(film, 'line-3'), '').replace(/\n *<\/audio>/, ''), vtt }),
    see: ({ clip: at }) => !at('line-3'),
  },
  'the music quieter, with a fade': {
    do: ({ film, vtt }) => ({
      film: change(film, 'music', (tag) => tag.replace('volume="0.25"', `volume="0.1" overrides='[{"fade":[2,2]}]'`)),
      vtt,
    }),
    see: ({ clip: at }) => at('music')?.volume === 0.1 && at('music').overrides?.[0].fade[0] === 2,
  },
  'the music taken away': {
    do: ({ film, vtt }) => ({
      film: film.replace(/ *<audio id="music[^>]*><\/audio>\n/g, '').replace(/<section title="Music">\s*<\/section>\n?/, ''),
      vtt,
    }),
    see: ({ clip: at }) => !at('music'),
  },
  'a track silenced': {
    do: ({ film, vtt }) => ({ film: film.replace('<section title="Voice">', '<section title="Voice" muted>'), vtt }),
    see: ({ film }) => /<section title="Voice" muted>/.test(film),
  },
};
export const long = (src) => ({ '../../assets/video/move.mp4': 4 }[src] ?? null);
