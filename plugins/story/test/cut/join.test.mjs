/**
 * What somebody has done in Cut and a scene that changes elsewhere: every kind of work there with every kind of change here. After each pair the
 * work is still on the time line, at the thing it was done to, or it is handed back by name (`lost`), and the change is there as well.
 */
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import test, { after, before } from 'node:test';
import { cuePlain, readVtt } from '../../../film/lib/captions.mjs';
import { readFilmFile } from '../../../film/lib/film-core.mjs';
import { sceneToCut } from '../../cut.mjs';
import { join, linesTo } from '../../join.mjs';
import { CHANGES, WORK, files, long, story, tagOf } from './cutwork.mjs';

let root;
before(async () => {
  root = await files();
});
after(() => rm(root, { recursive: true, force: true }));

test('each kind of work in 剪辑 lives on through each kind of change of its scene elsewhere, or is handed back by name', async () => {
  const made = await sceneToCut(root, story, 's1');
  const wrong = [];
  let pairs = 0;
  for (const [what, { do: go, gone = [], other = [], another, unseen }] of Object.entries(CHANGES)) {
    const changed = structuredClone(story);
    go(changed);
    const now = await sceneToCut(root, changed, 's1');
    const names = new Map();
    const nowClips = new Map(readFilmFile(now.film).value.tracks.flatMap((track) => track.clips.map((one) => [one.id, one])));
    const lines = linesTo(made.of.lines, now.of.lines);
    const pictureOf = (n) => {
      const one = story.studio.clips.s1.pictures[n - 1];
      let at = changed.studio.clips.s1.pictures.findIndex(
        (two) => two.item.replace(/-\w{8}\.png/, '') === one.item.replace(/-\w{8}\.png/, ''),
      );
      if (at < 0 && another) at = n - 1;
      return at;
    };
    const nameOf = (id) => {
      if (!names.has(id)) {
        const [, kind, n] = /^(pic|line|sound)-(\d+)$/.exec(id) ?? [];
        const at =
          kind === 'line'
            ? lines.get(n - 1)
            : kind === 'pic'
            ? pictureOf(Number(n))
            : kind === 'sound'
            ? changed.studio.clips.s1.sounds.findIndex((one) => one.item === story.studio.clips.s1.sounds[n - 1].item)
            : null;
        names.set(id, kind ? (at === undefined || at < 0 ? null : `${kind}-${at + 1}`) : id);
      }
      return names.get(id);
    };
    for (const [work, { do: done, see, words, picture, crop, voice }] of Object.entries(WORK)) {
      pairs += 1;
      const cut = done({ film: made.film, vtt: made.captions });
      const said = join({
        made: { film: made.film, vtt: made.captions, of: made.of },
        cut,
        now: { film: now.film, vtt: now.captions, of: now.of },
        long,
      });
      if (!said) {
        wrong.push(`${work} × ${what}: could not be joined`);
        continue;
      }
      const film = readFilmFile(said.film);
      const vtt = readVtt(said.vtt);
      if (film.problems.length) {
        wrong.push(`${work} × ${what}: ${film.problems[0]}`);
        continue;
      }
      const clips = new Map(film.value.tracks.flatMap((track) => track.clips.map((one) => [one.id, one])));
      const row = (id) => {
        const track = film.value.tracks.find((one) => one.clips.some((two) => two.id === id));
        const at = track.clips.findIndex((one) => one.id === id);
        return { after: track.clips[at + 1]?.at };
      };
      const there = see({
        film: said.film,
        vtt,
        clip: (id) => clips.get(nameOf(id)),
        cue: (n) => vtt.cues.find((one) => one.id === `l${(lines.get(n - 1) ?? 98) + 1}`),
        row,
        today: (id) => nowClips.get(nameOf(id)),
      });
      // what cannot be there: words for a line that says something else or is gone, what was done to a picture or a voice that is gone, a crop of another picture
      const no =
        (words && (other.includes(3) || gone.includes(3))) ||
        (picture && (gone.includes(3) || unseen)) ||
        (crop && another) ||
        (voice && (gone.includes(3) || other.includes(3))) ||
        (work === 'look of one caption' && gone.includes(3));
      const lost = said.lost.length > 0;
      if (no ? !lost : !there || lost)
        wrong.push(
          `${work} × ${what}: ${there ? 'there' : 'not there'}${lost ? `, handed back: ${JSON.stringify(said.lost).slice(0, 160)}` : ''}`,
        );
      // the change is there as well: the same lines, pictures and voices as the story has, but for those somebody has taken away
      if (!/taken away|divided/.test(work))
        assert.deepEqual(
          vtt.cues.filter((one) => /^l\d+$/.test(one.id)).map((one) => one.id),
          now.of.lines.map((_line, n) => `l${n + 1}`),
          `${work} × ${what}`,
        );
      if (!/words|divided|taken away/.test(work))
        assert.deepEqual(
          vtt.cues.filter((one) => /^l\d+$/.test(one.id)).map((one) => cuePlain(one.text)),
          readVtt(now.captions).cues.map((one) => cuePlain(one.text)),
          `${work} × ${what}`,
        );
      for (const id of nowClips.keys()) if (!clips.has(id) && !/taken away/.test(work)) wrong.push(`${work} × ${what}: ${id} is missing`);
      const seen = film.value.tracks
        .find((track) => track.clips.some((one) => one.id.startsWith('pic-')))
        .clips.filter((one) => !one.disabled);
      if (!/switched off|order/.test(work))
        for (let n = 1; n < seen.length; n += 1) {
          const end = (seen[n - 1].at ?? 0) + (seen[n - 1].time[1] - seen[n - 1].time[0]) / (seen[n - 1].speed ?? 1);
          if (Math.abs(end - seen[n].at) > 0.05)
            wrong.push(`${work} × ${what}: ${seen[n - 1].id} ends at ${end}, ${seen[n].id} begins at ${seen[n].at}`);
        }
    }
  }
  assert.deepEqual(wrong, []);
  assert.equal(pairs, Object.keys(CHANGES).length * Object.keys(WORK).length);
});

test('what was handed back is there again when its thing is: the line has its old words, or a new voice, the picture is back', async () => {
  const made = await sceneToCut(root, story, 's1');
  const as = ({ film, captions, of }) => ({ film, vtt: captions, of });
  let cut = { film: made.film, vtt: made.captions };
  for (const work of ['words of a caption', 'a voice quieter', 'a colour on the picture']) cut = WORK[work].do(cut);
  const other = structuredClone(story);
  CHANGES['a line written anew'].do(other);
  other.studio.clips.s1.pictures.splice(2, 1);
  const now = await sceneToCut(root, other, 's1');
  const first = join({ made: as(made), cut, now: as(now), long });
  assert.deepEqual(
    first.lost.map((one) => [one.kind, one.words ?? one.name, one.line]),
    [
      ['clip', '第 3 张图', 3],
      ['clip', '老陈：东西带来了吗？', 3],
      ['words', '货带来了？', 3],
    ],
  );
  const spoken = structuredClone(other);
  spoken.studio.clips.s1.voices.zh['老陈：少废话，先数一数。'] = 'assets/audio/v3b.wav';
  const heard = await sceneToCut(root, spoken, 's1');
  const second = join({ made: as(now), cut: first, now: as(heard), aside: first.lost, long });
  assert.match(tagOf(second.film, 'line-3'), /v3b\.wav.*volume="0\.5"/);
  assert.deepEqual(
    second.lost.map((one) => one.kind),
    ['clip', 'words'],
  );
  const third = join({ made: as(heard), cut: second, now: as(made), aside: second.lost, long });
  assert.deepEqual(third.lost, []);
  assert.match(tagOf(third.film, 'pic-3'), /sepia/);
  assert.match(third.vtt, /\n货带来了？\n/);
  assert.match(tagOf(third.film, 'line-3'), /v3\.wav.*volume="0\.5"/);
});

test('a time line of which nobody noted what it was made of is read from itself', async () => {
  const { madeOf } = await import('../../join.mjs');
  const made = await sceneToCut(root, story, 's1');
  const of = madeOf(made.film, made.captions);
  assert.deepEqual(
    of.pictures.map((one) => [one.item, one.from]),
    made.of.pictures.map((one) => [one.item, one.from]),
  );
  assert.deepEqual(
    of.sounds.map((one) => one.item),
    made.of.sounds.map((one) => one.item),
  );
  const later_ = structuredClone(story);
  CHANGES['a line put in before'].do(later_);
  const now = await sceneToCut(root, later_, 's1');
  const said = join({
    made: { film: made.film, vtt: made.captions, of },
    cut: WORK['a colour on the picture'].do({ film: made.film, vtt: made.captions }),
    now: { film: now.film, vtt: now.captions, of: now.of },
    long,
  });
  assert.deepEqual(said.lost, []);
  assert.match(tagOf(said.film, 'pic-3'), /sepia/);
});
