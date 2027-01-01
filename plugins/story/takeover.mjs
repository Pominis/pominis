/**
 * What somebody has edited in Cut is what a viewer sees, without a press for it: as soon as they leave the time line, or have left it alone for a while, the
 * scene is drawn (drawn.mjs). So is a scene of several clips, which a viewer can only see as one film, and before a story plays or goes out every cut,
 * also one whose scene has gone on in the story since. When nothing is left of a cut the scene is what it was. Whoever has said that a cut is not to be used
 * (`left` in .openfilm/cuts.json) is not asked again until they cut there anew.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cutState } from './core.mjs';
import { cutsOf, hash, noteCut, openCut, sameAs, textOf, touched } from './cuts.mjs';
import { looked } from './drawn.mjs';
import { noRoom } from './room.mjs';

const SOON = 900;
/** What a time line is now, in a few letters; null: there is none. */
async function markOf(root, id) {
  const [film, vtt] = await Promise.all(['film.html', 'lines.vtt'].map((name) => textOf(join(root, 'timelines', id, name))));
  return film === null ? null : hash([film, vtt]);
}
/** The cut of this scene is not to be used, as it stands. */
export async function leaveCut(root, id) {
  const was = (await cutsOf(root))[id];
  if (was) await noteCut(root, id, { ...was, left: await markOf(root, id) });
}
/** `storyOf(root)`; `put(root, ops)`: into the story; `opened(root, story, id)`: its time line, made or brought up to today's scene. */
export function takeOver({ drawings, storyOf, put, opened = openCut }) {
  const waits = new Map();
  const drawn = new Map(); // by scene, what its time line was when it was last given to be drawn
  /** One scene: true, when it is being drawn now. */
  const one = async (project, root, story, id) => {
    const clip = story.studio.clips[id] ?? {};
    const several = Boolean(clip.source?.more?.length);
    const state = cutState(story, id);
    const there = existsSync(join(root, 'timelines', id, 'film.html'));
    if (!there && !several) return false;
    const before = (await cutsOf(root))[id];
    if (!there || (before && !sameAs(before, story, id))) await opened(root, story, id);
    const [was, mark] = [(await cutsOf(root))[id], await markOf(root, id)];
    const job = drawings.told(root, id)?.state;
    if (was?.left === mark) return false;
    if (drawn.get(`${root} ${id}`) === mark && ['making', 'failed'].includes(job)) return job === 'making'; // what could not be drawn is not tried again by itself while it is the same
    if (job === 'making') {
      drawings.stop(root, id); // somebody has gone on cutting
      await drawings.ended(root, id);
    }
    const cut = touched(was, ...(await Promise.all(['film.html', 'lines.vtt'].map((name) => textOf(join(root, 'timelines', id, name))))));
    if (!several && !clip.cut && cut === false) return false; // only looked at
    const now = await looked(root, story, id, was);
    if (state === 'now' && now.drawn) return false;
    if (several || (now.more.length && cut !== false)) {
      drawn.set(`${root} ${id}`, mark);
      drawings.draw(project, root, id, { burnt: clip.cut?.burnt === true });
      return true;
    }
    if (was && clip.cut && !now.more.length) await put(root, [{ op: 'setCut', node: id, cut: null }]); // taken back there, all of it
    return false;
  };
  /** `scenes`: those whose time lines were open; those of several clips always. `all`: whatever anybody has cut. True: something is drawn now. */
  const now = async (project, root, { scenes = [], all = false } = {}) => {
    const story = await storyOf(root);
    if (!story || (await noRoom(root))) return false;
    let draws = false;
    for (const id of Object.keys(story.nodes)) {
      if (story.nodes[id].kind !== 'scene') continue;
      if (all || scenes.includes(id) || story.studio.clips[id]?.source?.more?.length)
        draws = (await one(project, root, story, id).catch((error) => console.error(`the cut of ${id}: ${error.message}`))) || draws;
    }
    return draws;
  };
  return {
    now,
    /** The story has changed: in a moment, when nothing more comes. */
    soon(project, root) {
      clearTimeout(waits.get(root));
      const wait = setTimeout(() => {
        waits.delete(root);
        void now(project, root).catch(() => {});
      }, SOON);
      wait.unref?.();
      waits.set(root, wait);
    },
    /** Before a story goes out: every cut is drawn. `tell(part)`: how far that is, 0 to 1. Gives the story as it stands then. */
    async whole(project, root, { tell = () => {}, signal } = {}) {
      clearTimeout(waits.get(root));
      waits.delete(root);
      for (const key of drawn.keys()) if (key.startsWith(`${root} `)) drawn.delete(key); // also what did not work before
      // once more, when a scene was changed while it was drawn
      for (let turn = 0; turn < 3 && (await now(project, root, { all: true })); turn += 1)
        for (;;) {
          const all = Object.values(drawings.all(root));
          const making = all.filter(({ state }) => state === 'making');
          if (!making.length) break;
          signal?.throwIfAborted();
          tell(making.reduce((sum, { part }) => sum + part, all.length - making.length) / all.length);
          await new Promise((done) => setTimeout(done, 300));
        }
      const story = await storyOf(root);
      const lacks = Object.keys(story.nodes).find((id) => story.studio.clips[id]?.source?.more?.length && cutState(story, id) !== 'now');
      const no = Object.entries(drawings.all(root)).find(
        ([id, { state }]) => state === 'failed' && (id === lacks || drawn.has(`${root} ${id}`)),
      );
      if (lacks || no) throw new Error(`${lacks ?? no[0]}: ${no?.[1].said || 'the scene could not be cut together'}`); // nobody gets half a scene
      return story;
    },
  };
}
