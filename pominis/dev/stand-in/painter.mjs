/**
 * What the stand-in for a picture service draws, so that one can see who was meant: a sheet for a person or a place by the words that describe
 * them, and a scene put together out of the very reference pictures that were sent. A person whose reference was not sent, or another's
 * was, is not in the picture, or is the other one. Drawn figures, no model (art/).
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PEOPLE = {
  bride: /新娘|婚纱|bride/i,
  groom: /新郎|groom/i,
  brother: /弟弟|brother/i,
  cleaner: /清洁工|cleaner/i,
  mother: /母亲|珍珠|pearls/i,
  tuner: /调音|tuner/i,
  girl: /女孩|十岁|girl|\bten\b/i,
  father: /父亲|father|眼镜|glasses/i,
  woman2: /女人|woman/i,
  man2: /男人|\bman\b/i,
};
const PLACES = {
  dressing: /化妆|dressing/i,
  lockers: /更衣|柜|locker/i,
  stairs: /楼梯|stair/i,
  hall: /大厅|宴会|hall|主桌/i,
  parlour: /客厅|钢琴|parlour|piano|living/i,
  street: /街|路边|street|outside/i,
};
const number = (text) => parseInt(createHash('sha256').update(text).digest('hex').slice(0, 8), 16);
const ffmpeg = (args) =>
  new Promise((done, fail) => {
    const run = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
    let said = '';
    run.stderr.on('data', (d) => {
      said += d;
    });
    run.on('error', fail);
    run.on('close', (code) => (code ? fail(new Error(said)) : done()));
  });
const art = (name) => join(import.meta.dirname, 'art', `${name}.png`);
const best = (table, words, skip) => {
  const names = Object.keys(table);
  return (
    names.find((one) => one !== skip && table[one].test(words)) ??
    names.filter((one) => one !== skip)[number(words) % (names.length - (skip ? 1 : 0))]
  );
};

/** `wrong`: the first person of the picture comes out as somebody else, as a real service does now and then. */
export async function paint({ prompt, references, ratio, wrong = false }) {
  const dir = mkdtempSync(join(tmpdir(), 'stand-in-'));
  const out = join(dir, 'out.png');
  const files = references.map((url, n) => {
    const file = join(dir, `ref-${n}`);
    writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    return file;
  });
  try {
    const sheet = /一张人物设定图|A character sheet/.test(prompt);
    const thing = /一件东西，单独|One thing, alone/.test(prompt);
    const place = /一个空的地方|An empty place/.test(prompt);
    if (sheet || place || thing) {
      // who they are stands in the last lines; a wish begins from the picture that is there
      const words = prompt
        .split('\n')
        .filter((line) => !/^(一张人物|A character|一个空的|An empty|一件东西|One thing|画风|Look \()/.test(line))
        .join(' ');
      const table = sheet ? PEOPLE : PLACES;
      const first = best(table, words);
      const other = /请画成另一个人|Make it another person/.test(prompt);
      await ffmpeg([
        '-i',
        files[0] ??
          art(
            `${sheet ? 'person' : 'place'}-${
              other
                ? best(
                    table,
                    `${words}${Date.now()}`.replace(/./gu, (sign) => (table[first].test(sign) ? '' : sign)),
                    first,
                  )
                : first
            }`,
          ),
        '-vf',
        files[0] ? 'eq=saturation=0.6:brightness=0.05' : thing ? 'crop=480:360:240:200,scale=960:720' : 'null',
        '-frames:v',
        '1',
        out,
      ]);
      return readFileSync(out);
    }
    const [w, h] = ratio === '16:9' ? [1024, 576] : [576, 1024];
    const seed = number(prompt);
    const roles = references.map((_, n) => {
      const said = new RegExp(`(?:参考图 ${n + 1} 是|Reference picture ${n + 1} is )([^。.]*)`).exec(prompt)?.[1] ?? '';
      return /前一张画面|picture before/.test(said) ? 'before' : /脸和全身|face and the whole figure/.test(said) ? 'person' : 'place';
    });
    const before = roles.indexOf('before');
    const ground = before >= 0 ? before : roles.indexOf('place');
    const people = before >= 0 ? [] : roles.flatMap((role, n) => (role === 'person' ? [n] : [])).slice(0, 3);
    const inputs = [];
    const input = (file) => {
      inputs.push('-i', file);
      return inputs.length / 2 - 1;
    };
    const back = input(ground >= 0 ? files[ground] : art(`place-${best(PLACES, prompt)}`));
    const zoom = before >= 0 ? 1.07 : 1 + (seed % 40) / 100;
    const graph = [
      `[${back}:v]scale=${Math.ceil(w * zoom)}:${Math.ceil(h * zoom)}:force_original_aspect_ratio=increase,crop=${w}:${h}:(iw-${w})*${
        ((seed >> 6) % 100) / 100
      }:(ih-${h})/2${before >= 0 ? ',eq=brightness=-0.05:saturation=1.15' : ',gblur=2,eq=brightness=-0.08'}[b0]`,
    ];
    let now = 'b0';
    const wide = /全身|远景|远处|全景|full body|wide|far/i.test(prompt.split('\n')[0]);
    const close = /特写|脸|close|face/i.test(prompt.split('\n')[0]);
    for (const [at, n] of people.entries()) {
      const figure = input(wrong && at === 0 ? art(`person-${Object.keys(PEOPLE)[seed % 10]}`) : files[n]);
      const size = people.length > 1 ? 0.62 : close ? 1.05 : 0.8;
      const tall = Math.round(h * (wide ? 0.66 : Math.min(1.1, (size * w * 1.5) / h)));
      const room = w / people.length;
      const middle = Math.round(room * (at + 0.5) + (people.length === 1 ? (((seed >> 3) % 5) - 2) * w * 0.05 : 0));
      graph.push(
        `[${figure}:v]${wide ? 'crop=480:720:480:0' : 'crop=480:720:0:0'},colorkey=0xd9d9dc:0.03:0.02,scale=-2:${tall}[p${at}]`,
        `[${now}][p${at}]overlay=${middle}-w/2:${wide ? `H-h-${Math.round(h * 0.06)}` : 'H-h'}[b${at + 1}]`,
      );
      now = `b${at + 1}`;
    }
    // something one is to tap in the picture: "the coat (0.28, 0.4, 0.34)", drawn as a pale thing at that place
    for (const [n, [, x, y, wide_]] of [...prompt.split('\n')[0].matchAll(/\((0\.\d+), (0\.\d+), (0\.\d+)\)/g)].entries()) {
      const [bw, bh] = [Math.round(wide_ * w), Math.round(wide_ * w * 0.8)];
      const at = `x=${Math.round(x * w - bw / 2)}:y=${Math.round(y * h - bh / 2)}:w=${bw}:h=${bh}`;
      graph.push(`[${now}]drawbox=${at}:color=0xe8dcc0:t=fill,drawbox=${at}:color=0x6b4f2a:t=6[t${n}]`);
      now = `t${n}`;
    }
    await ffmpeg([...inputs, '-filter_complex', graph.join(';'), '-map', `[${now}]`, '-frames:v', '1', out]);
    return readFileSync(out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
