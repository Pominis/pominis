/**
 * A scene as somebody has edited it in Cut becomes a video, drawn by OpenFilm's own export, and that is what a viewer sees of it
 * (`studio.clips[id].cut`, the core's cut.ts). The times go home to the story as before, so its pictures stay right for other spoken languages.
 *
 * What is drawn is a copy of the time line, without its captions (the player shows them, in every language, with the look they have there: dress.mjs; or
 * they are drawn in, where a viewer's page could not show them) and without the story's own music, which goes on from scene to scene; music somebody has changed is drawn with it. The copy goes when the video is there.
 */
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { writeAtomic } from 'openfilm/plugin-server';
import { ensureStudio } from 'openfilm/plugin-command';
import { applyOps, clipsIn, cutMark, cutState } from './core.mjs';
import { backFromCut, beyond, broughtWords, lineRows, musicTouched, plainOf, rateOf, rowsOf, sceneToCut, seconds, toDraw } from './cut.mjs';
import { movedFilmText } from '../film/server/timelines.mjs';
import { dressed } from './dress.mjs';
import { cuePlain, readVtt } from '../film/lib/captions.mjs';

const text = (file) => readFile(file, 'utf8').catch(() => null);
const PLACE = 'assets/story/cuts';
/** Which film a cut was drawn from: another one, and it is not what a viewer sees. What lies beside the film belongs to it: a clip's colours are a file of their own there. */
async function filmMark(at, film, vtt) {
  const beside = [
    ...new Set(
      [...film.matchAll(/url\(\s*['"]?([^'")]+)|\ssrc="([^"#?]+)/g)]
        .map((one) => decodeURI(one[1] ?? one[2]))
        .filter((src) => !/^(\.\.|\/|[a-z]+:|#)/.test(src)),
    ),
  ];
  const hash = createHash('sha256').update(`${film}\n${vtt}`);
  for (const src of beside) hash.update(await readFile(join(at, src)).catch(() => src));
  return hash.digest('hex').slice(0, 10);
}

/** The time line as the story made it: kept, in an older story made again (without what it had not then). */
async function asMade(root, story, id, note, film) {
  if (note?.made) return { film: note.made, vtt: note.lines };
  const { film: made, captions } = await sceneToCut(root, story, id);
  return {
    film: /@keyframes nearer/.test(film)
      ? made
      : made
          .replace(/; (?:--fx-a[xy]|animation): [^;"]*/g, '')
          .replace(
            /left: [^;"]*; top: [^;"]*; width: [^;"]*; height: [^;"]*;/g,
            /left: 0px; top: 0px; [^"]*object-fit/.exec(film)?.[0].replace(/ object-fit$/, '') ?? '',
          ),
    vtt: captions,
  };
}
/** What is drawn of a time line: its pictures and sounds. Another caption is no other film: the player shows them, unless they are to be in the picture (`burnt`). */
const picMark = (at, film, vtt, burnt) => filmMark(at, toDraw(film, true).replace(/\sid="[^"]*"/g, ''), burnt ? vtt : '');
const wideOf = (story) => story.episode.aspect === '16:9';
/** What a viewer gets of its captions, as the story keeps it with the cut. */
const captionsOf = (story, id, vtt, made) => {
  const brought = broughtWords(story, id);
  const { captions, look } = dressed(vtt, brought ? plainOf(story) : made, wideOf(story), Boolean(brought));
  return {
    captions,
    ...(look ? { look } : {}),
    ...(brought ? alongWith(story.studio.clips[id].source.said, brought.language, vtt, made) : {}),
  };
};
/** The captions of a clip in the languages that are only read go where those that are spoken went: away with one that was taken out, and longer with one that is. */
export function alongWith(said, spoken, vtt, made) {
  const was = rowsOf(made);
  const now = lineRows(vtt, was.length);
  const there = was.map((_one, n) => new RegExp(`(?:^|\\n)l${n + 1}\\n`).test(vtt));
  const three = (n) => Math.round(n * 1000) / 1000;
  const moved = ({ start, end, ...cue }) => {
    const over = was.map((one) => Math.min(end, one.to) - Math.max(start, one.from));
    const n = over.indexOf(Math.max(...over));
    if (n < 0) return [{ start, end, ...cue }];
    if (!there[n]) return [];
    const long = was[n].to - was[n].from;
    const by = long > 0 && over[n] > 0 ? (now[n].to - now[n].from) / long : 1;
    const place = (at) => three(Math.max(0, now[n].from + (at - was[n].from) * by));
    return [{ start: place(start), end: place(end), ...cue }];
  };
  const others = Object.entries(said).filter(([tag]) => tag !== spoken);
  return others.length ? { said: Object.fromEntries(others.map(([tag, cues]) => [tag, cues.flatMap(moved)])) } : {};
}
/** Words of a clip that was brought, changed there, are its words from now on, also where it is not cut: { source } with them; null: none is another. */
function wordsHome(source, spoken, vtt) {
  if (!source?.said?.[spoken]) return null;
  const by = new Map(readVtt(vtt).cues.map((cue) => [cue.id, cuePlain(cue.text).trim()]));
  const cues = source.said[spoken].map((cue, n) => (by.get(`l${n + 1}`) ? { ...cue, text: by.get(`l${n + 1}`) } : cue));
  return cues.some((cue, n) => cue.text !== source.said[spoken][n].text) ? { ...source, said: { ...source.said, [spoken]: cues } } : null;
}
/** Only the captions of a clip that was brought are others: the clip itself is what a viewer sees, and nothing is drawn. */
const onlyWords = (story, id, made, film, vtt) => {
  const { source, sounds } = story.studio.clips[id] ?? {};
  return (
    source &&
    !source.more?.length &&
    !sounds?.length &&
    beyond(made.film, made.vtt, film, vtt).every((one) => ['words', 'dress', 'place'].includes(one))
  );
};
/**
 * { more: what was done there beyond times, by kind; state: whether a viewer sees a cut of it (`now`, `old`, null); drawn: it is this very one; others: languages
 * that are spoken in the pictures only; cannot: what of the captions a viewer's page does not show; burnt: they are in the picture; burn: they could be }.
 */
export async function looked(root, story, id, note) {
  const [film, vtt] = await Promise.all(['film.html', 'lines.vtt'].map((name) => text(join(root, 'timelines', id, name))));
  const clip = story.studio.clips[id] ?? {};
  const own = story.languages.default;
  const state = cutState(story, id);
  const others = Object.keys(clip.voices ?? {}).filter((tag) => tag !== own && Object.keys(clip.voices[tag]).length);
  if (film === null || vtt === null) return { more: [], state, drawn: false, others, cannot: [] };
  const at = join(root, 'timelines', id);
  const { cut } = clip;
  const made = await asMade(root, story, id, note, film);
  const { cannot } = dressed(vtt, made.vtt, wideOf(story));
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const now = cut && !cut.captions && !cut.burnt ? null : captionsOf(story, id, vtt, made.vtt);
  const drawn =
    Boolean(cut) &&
    (now === null
      ? cut.item.endsWith(`-${await filmMark(at, film, vtt)}.mp4`)
      : (cut.item === clip.source?.item
          ? onlyWords(story, id, made, film, vtt)
          : cut.item.endsWith(`-${await picMark(at, film, vtt, cut.burnt)}.mp4`)) &&
        (cut.burnt || ['captions', 'look', 'said'].every((one) => same(cut[one], now[one]))));
  return {
    more: beyond(made.film, made.vtt, film, vtt),
    state,
    drawn,
    others,
    cannot,
    ...(cut?.burnt ? { burnt: true } : {}),
    burn: cannot.length > 0 && !others.length && (story.languages.text ?? [own]).length < 2,
  };
}

/** OpenFilm's export as its own page asks for it, at this very Studio. */
async function film(path, method = 'GET', body) {
  const run = await ensureStudio(() => {});
  const said = await fetch(`${run.origin}/api/plugins/film/${path}`, {
    method,
    headers: { 'x-studio-key': run.key, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const answer = await said.json().catch(() => ({}));
  if (!said.ok) throw new Error(answer.error ?? String(said.status));
  return answer;
}
/** Draws a time line's folder of the project into the folder `to`, tells how far it is (0 to 1), and gives the file. `ask`: more of their export's own words. */
export async function drawFolder(project, folder, to, ask, { signal, progress = () => {}, ours = film } = {}) {
  const page = (await ours(`projects/${project}/timelines`)).timelines.find((one) => one.folder === folder);
  if (!page) throw new Error('the time line is not there');
  let {
    exports: [job],
  } = await ours(`projects/${page.id}/exports`, 'POST', { jobs: [{ kind: 'video', ...ask }], folder: to });
  for (;;) {
    if (job.status === 'done') return job.outputs[0];
    if (job.status === 'failed' || job.status === 'cancelled') throw new Error(job.error ?? job.status);
    if (signal?.aborted) {
      await ours(`projects/${page.id}/exports/${job.id}`, 'DELETE').catch(() => {});
      throw signal.reason;
    }
    progress(job.progress ?? 0);
    await new Promise((done) => setTimeout(done, 350));
    job = (await ours(`projects/${page.id}/exports?view=queue`)).exports.find((one) => one.id === job.id) ?? {
      status: 'failed',
      error: 'the export is gone',
    };
  }
}

/** As many pictures a second as its clips have, when all have the same: drawn at another rate their movement would limp. */
async function rateIn(at, film) {
  const files = [...new Set([...film.matchAll(/<video\b[^>]*\ssrc="([^"#]+)/g)].map((one) => plainText(one[1])))];
  const rates = new Set(
    await Promise.all(files.map(async (file) => Math.round((await rateOf(join(at, file)).catch(() => 0)) * 1000) / 1000)),
  );
  const [fps] = rates;
  return rates.size === 1 && fps >= 12 && fps <= 60 ? { fps } : {};
}
const plainText = (text) =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
/** The videos of the project that lie on its time line and that the story does not name anywhere else: { takes }. */
function othersIn(film, clip = {}) {
  const known = new Set([...clipsIn(clip.source), ...(clip.pictures ?? []).flatMap(({ item, video }) => [item, video])]);
  const all = [...film.matchAll(/<video\b[^>]*\ssrc="(?:\.\.\/)+([^"#]+)/g)].map((one) => plainText(one[1])); // prettier-ignore
  const takes = [...new Set(all)].filter((item) => !known.has(item));
  return takes.length ? { takes } : {};
}

class Changed extends Error {}
/** All that a scene is in the story, but for its cut. */
const sceneIs = (story, id) => JSON.stringify([story?.nodes[id]?.text, story?.nodes[id]?.music, { ...story?.studio.clips[id], cut: null }]);

export class Drawings {
  /** `storyOf(root)`, `noteOf(root, scene)`: the story, and what its time line was made of; `put(root, ops)`: into the story; `taken(root, scene)`: its times are the story's. */
  constructor({ storyOf, noteOf, put, taken, ours = film }) {
    Object.assign(this, { storyOf, noteOf, put, taken, ours });
    this.jobs = new Map();
    this.last = Promise.resolve(); // one after the other: a whole list of scenes may be asked for at once
  }
  told(root, id) {
    const job = this.jobs.get(`${root} ${id}`);
    return job ? { state: job.state, part: job.part, said: job.said } : null;
  }
  /** How the drawing of a scene ended: made, stopped, failed. */
  async ended(root, id) {
    const job = this.jobs.get(`${root} ${id}`);
    await job?.done;
    return job?.state ?? null;
  }
  /** Every scene of a project that was asked for since the Studio began. */
  all(root) {
    const ids = [...this.jobs.keys()].filter((key) => key.startsWith(`${root} `)).map((key) => key.slice(root.length + 1));
    return Object.fromEntries(ids.map((id) => [id, this.told(root, id)]));
  }
  stop(root, id) {
    const job = this.jobs.get(`${root} ${id}`);
    if (job?.state === 'making') job.state = 'stopped'; // also one whose turn has not come yet
    job?.stop.abort(new Error('stopped'));
    return {};
  }
  /** `burnt`: with the captions in the picture, just as they are there. */
  draw(project, root, id, { burnt = false } = {}) {
    const key = `${root} ${id}`;
    if (this.jobs.get(key)?.state === 'making') return { job: this.told(root, id) };
    const job = { state: 'making', part: 0, said: '', stop: new AbortController() };
    this.jobs.set(key, job);
    const turn = this.last.then(() => {
      job.stop.signal.throwIfAborted();
      return this.make(project, root, id, job, burnt);
    });
    job.done = this.last = turn.then(
      () => {
        job.state = 'made';
      },
      (error) => {
        job.state = job.stop.signal.aborted || error instanceof Changed ? 'stopped' : 'failed';
        job.said = String(error.message ?? error).slice(0, 300);
      },
    );
    return { job: this.told(root, id) };
  }
  async make(project, root, id, job, burnt) {
    const at = join(root, 'timelines', id);
    const [cut, vtt] = await Promise.all(['film.html', 'lines.vtt'].map((name) => readFile(join(at, name), 'utf8')));
    const story = await this.storyOf(root);
    const made = await asMade(root, story, id, await this.noteOf(root, id), cut);
    const music = musicTouched(made.film, cut);
    const copy = `timelines/${id}-drawn`;
    const here = join(root, copy);
    try {
      const mark = `${id}-${await picMark(at, cut, vtt, burnt)}`;
      const { source } = story.studio.clips[id] ?? {};
      const item = !burnt && onlyWords(story, id, made, cut, vtt) ? source.item : `${PLACE}/${mark}.mp4`;
      const there = existsSync(join(root, item)); // the very same was drawn before
      if (!there) await mkdir(join(here, '.openfilm'), { recursive: true });
      if (!there && existsSync(join(at, '.openfilm/settings.json')))
        await cp(join(at, '.openfilm/settings.json'), join(here, '.openfilm/settings.json'));
      if (!there) {
        await writeAtomic(join(here, 'film.html'), movedFilmText(toDraw(cut, music, burnt), `timelines/${id}`, copy));
        if (burnt) await writeAtomic(join(here, 'lines.vtt'), vtt);
        await mkdir(join(root, PLACE), { recursive: true });
        await drawFolder(
          project,
          copy,
          join(root, PLACE),
          { name: mark, captions: burnt, ...(await rateIn(at, cut)) },
          {
            signal: job.stop.signal,
            progress: (part) => {
              job.part = part;
            },
            ours: this.ours,
          },
        );
      }
      // somebody has gone on with the scene in the story meanwhile: what was drawn is not what it is now, and its times would undo what they did
      if (sceneIs(await this.storyOf(root), id) !== sceneIs(story, id)) {
        if (!there && item !== story.studio.clips[id]?.cut?.item) await rm(join(root, item), { force: true });
        throw new Changed();
      }
      const { ops, order } = backFromCut(story, id, cut, vtt);
      const rows = lineRows(vtt, rowsOf(made.vtt).length);
      const old = story.studio.clips[id]?.cut?.item;
      const now = applyOps(await this.storyOf(root), ops);
      const language = broughtWords(story, id)?.language ?? story.languages.default;
      const words = wordsHome(source, language, vtt);
      const put = await this.put(root, [
        ...ops,
        ...(words ? [{ op: 'bindScene', node: id, source: words }] : []),
        {
          op: 'setCut',
          node: id,
          cut: {
            item,
            of: cutMark(now.ok ? now.story : story, id, { language, music }),
            language,
            seconds: await seconds(join(root, item)),
            times: rows.map((row) => [row.from, row.to]),
            ...(burnt ? { burnt } : captionsOf(story, id, vtt, made.vtt)),
            ...(music || source?.music ? { music: true } : {}),
            ...othersIn(cut, story.studio.clips[id]),
          },
        },
      ]);
      if (put?.refused) throw new Error(put.refused.message);
      await this.taken(root, id, order);
      if (old && old !== item && old.startsWith(PLACE)) await rm(join(root, old), { force: true });
    } finally {
      if (existsSync(here))
        await this.ours(`projects/${project}/timelines?folder=${encodeURIComponent(copy)}`, 'DELETE')
          .catch(() => {})
          .then(() => rm(here, { recursive: true, force: true })); // theirs leaves the empty folder
    }
  }
}
