/**
 * What an assistant has changed has its way back. A real Studio, a finished story, and the app's own handlers around each turn (apps/desktop
 * chat-ipc.mjs), while the Studio does what it does by itself: pictures take their places, one moves because its line was changed. On 12fdc242
 * half of these turns had no Undo, and a story the assistant had written alone was torn. On 2af94ee2 a turn that was broken off had no way back
 * and took it from every later one in that project.   pominis/dev/test.sh back
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { registerChatIpc } from '../../../apps/desktop/src/chat-ipc.mjs';
import { looksFor, outlineFor, planFor, soundFor, textOf, wanted } from '../../dev/stand-in/stories.mjs';
import { OUTLINE, STORY, agree, check } from '../../../plugins/story/plan.mjs';
import { turnsEnd } from '../../web/turns.mjs';
import { harness, pause, until } from './harness.mjs';

const LONG = { timeout: 240_000 };
let h;
let p;
let undoable;
const handlers = new Map();
const page = { sender: { id: 1, live: () => {} } };
const app = (name, given, event = page) => handlers.get(`desktop:chat:${name}`)(event, given);
let turns;
const at = (dir) => `projects/${dir.split('/').at(-1)}`;
let ids = {};
/** The part of the Studio the page talks to (web/server.mjs), as it is after each start. */
function startApp() {
  const route = async (dir, turn, what, body) => {
    const said = await h.call(`projects/${ids[dir]}/history/turns/${turn}${what}`, body);
    if (said.status >= 400) throw Object.assign(new Error(said.error), { code: said.code });
    return said;
  };
  turns = turnsEnd({ log: (said) => console.log(said), wait: { here: 600, gone: 60 } });
  /** The assistant at work: `work` is what it does, and it may end in an error. */
  handlers.set(
    'desktop:local-agents:prompt',
    turns.around('desktop:local-agents:prompt', (_event, { work }) => work()),
  );
  registerChatIpc(
    { handle: (name, work) => handlers.set(name, turns.around(name, work)) },
    {
      trusted: () => true,
      projects: async () => Object.keys(ids),
      dataDir: join(h.root, 'app'),
      reveal() {},
      trash() {},
      tell() {},
      log: (said) => console.log(said),
      turns: {
        keep: (dir, turn, body) => route(dir, turn, '', body),
        undo: (dir, turn) => route(dir, turn, '/undo', {}),
        list: async () => [],
        start: (dir, turn, session) => route(dir, turn, '/start', { session }),
        end: (dir, turn) => route(dir, turn, '/end', {}),
      },
    },
  );
}
before(async () => {
  h = await harness();
  startApp();
  p = await h.project();
  ids[p.folder] = p.id;
  await p.begun();
  await p.press('all');
  await p.done('all');
  await calm(p);
}, LONG);
after(() => h.close());

/** Everything the story is made of, without the program's own notes on its faces. */
const files = (dir = p.folder) =>
  Object.fromEntries(
    readdirSync(join(dir, 'story'), { recursive: true })
      .filter((one) => /\.(json|txt)$/.test(one) && one !== 'cast.json')
      .sort()
      .map((one) => [one, readFileSync(join(dir, 'story', one), 'utf8')]),
  );
/** Where two states differ, in few words. */
const differ = (a, b, at = '') => {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const open = (one) => (typeof one === 'string' && one.startsWith('{') ? JSON.parse(one) : one);
  const [x, y] = [open(a), open(b)];
  if (![x, y].every((one) => one && typeof one === 'object'))
    return [`${at}: ${JSON.stringify(x)?.slice(0, 200)} was ${JSON.stringify(y)?.slice(0, 200)}`];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((key) => differ(x[key], y[key], `${at}.${key}`)).slice(0, 8);
};
const media = (dir) => readdirSync(join(dir, 'assets'), { recursive: true }).filter((one) => /\.(png|mp3|wav|m4a)$/.test(one)).length;
/** The page asks what the plans say now, as it does after each new version of the story; the program puts it into the story. */
const arrange = (one = p) => one.at('arrange', {});
/** Until it has nothing more to put there: it still looks where the faces are when all is drawn. */
const calm = (one, dir = p.folder) =>
  until(async () => {
    const was = JSON.stringify(files(dir));
    for (let n = 0; n < 3; n += 1) {
      await arrange(one);
      await pause(300);
    }
    return JSON.stringify(files(dir)) === was;
  });
let count = 0;
/** A turn, as the app keeps one; `work` is what the assistant does in it. */
async function turn(work, { dir = p.folder, session = 'talk' } = {}) {
  const turnId = await begun(dir, session);
  await work();
  const found = await app('changes', { project: dir, turnId, session });
  undoable = found?.undoable === true;
  await record(dir, turnId, session, 'ready');
  return turnId;
}
const when = {};
/** The chat's own record of a turn, as the page writes it while it runs and at its end. */
const record = (dir, id, sessionId, status) =>
  app('turn', { project: dir, turn: { id, sessionId, status, createdAt: when[id], updatedAt: new Date().toISOString() }, items: [] });
async function begun(dir, session) {
  const turnId = `t${(count += 1)}`;
  when[turnId] = new Date().toISOString();
  await app('snapshot', { project: dir, turnId, session });
  await record(dir, turnId, session, 'generating');
  return turnId;
}
/** As the page does it: the story first (page/back.tsx `storyFirst`), then OpenFilm's own Undo. */
const undo = async (turnId, dir = p.folder) => {
  const { stays = false, kept = [] } = (await h.call(`pominis/back/${ids[dir]}/${turnId}`, {})) ?? {};
  if (stays) return { ok: true, restored: 0, kept };
  const done = await app('undo', { project: dir, turnId });
  return { ...done, kept: [...kept, ...(done.kept ?? [])] };
};
const change = (work) => {
  const story = p.read(STORY);
  work(story);
  writeFileSync(join(p.folder, STORY), `${JSON.stringify(story, null, 1)}\n`);
};
const api = (path, body, id = p.id) => h.call(`plugins/story/projects/${id}/${path}`, body);
const apply = async (operations, id = p.id) => {
  const { revision } = await api('story', undefined, id);
  const said = await api('story/apply', { expectedRevision: revision, operations }, id);
  assert.ok(!said.refused && !said.error, JSON.stringify(said));
};
const asked = async (turnId, id = p.id) => (await h.call(`pominis/back/${id}/${turnId}`)).kind;

test(
  'ten turns in a finished story: each can be taken back, and then every file is as it was, whenever the Studio has written beside it',
  LONG,
  async () => {
    const longer = (id) => (story) => {
      const lines = story.nodes[id].text.split('\n');
      lines[0] = `${lines[0]}再近一点，慢一点，什么都别说，先看着她。`;
      lines.splice(2, 0, '（外面的声音停了。）');
      story.nodes[id].text = lines.join('\n');
    };
    const pick = (story) => {
      const [, node] = Object.entries(story.nodes).find(([, one]) => one.kind === 'choice');
      node.options.push({ id: 'z', label: '转身就走', to: Object.keys(story.nodes).find((one) => story.nodes[one].kind === 'ending') });
    };
    const drawn = (scene) => async () => {
      const said = await p.at('redraw', { scene, picture: 2, how: '再暗一点' }, h.studio.agentKey);
      assert.ok(said.made, JSON.stringify(said));
    };
    const writes = [longer('s1'), longer('s2'), pick, longer('s4'), longer('s3'), pick, longer('s5'), longer('s6')];
    const waits = [0, 5, 20, 60, 120, 250, 400, 700]; // between what the assistant writes and what the Studio does then
    const turns = [
      ...writes.map((work, n) => async () => {
        change(work);
        await pause(waits[n]);
        await arrange();
      }),
      drawn('s1'),
      drawn('s4'),
    ];
    const lost = [];
    for (const [n, work] of turns.entries()) {
      const was = files();
      const had = media(p.folder);
      const id = await turn(work);
      if (!undoable) lost.push(n + 1);
      assert.notDeepEqual(files(), was);
      await arrange(); // the page has seen the end of the answer, and the Studio goes on after it
      if (!undoable) continue;
      assert.equal(await asked(id), 'back');
      const done = await undo(id);
      assert.ok(done.ok, JSON.stringify(done));
      assert.deepEqual(done.kept, [], `turn ${n + 1}: nobody has written since`);
      assert.deepEqual(differ(files(), was), [], `turn ${n + 1}`);
      await arrange();
      await pause(150);
      assert.deepEqual(differ(files(), was), [], `turn ${n + 1}: and the Studio leaves it so`);
      assert.ok(media(p.folder) >= had, 'no picture is gone');
    }
    assert.deepEqual(lost, [], 'turns without a way back');
  },
);

test('what somebody has written since stays, and so does what they write while the assistant works', LONG, async () => {
  const was = files();
  const say = async (id, n, words) => {
    const lines = (await api('story')).story.nodes[id].text.split('\n');
    lines[n] = words;
    await apply([{ op: 'setField', node: id, field: 'text', value: lines.join('\n') }]);
  };
  const id = await turn(async () => {
    change((story) => {
      story.nodes.s2.text = story.nodes.s2.text.replace(/\n/, '\n（她数到三。）\n');
    });
    await say('s4', 0, '（我一边写的。）');
    await arrange();
  });
  assert.ok(undoable);
  await say('s2', 0, '（我后来写的。）');
  await arrange();
  assert.equal(await asked(id), 'back');
  assert.ok((await undo(id)).ok);
  await arrange();
  const now = p.read(STORY);
  const old = JSON.parse(was['story.json']);
  const lines = (story, one) => story.nodes[one].text.split('\n');
  assert.deepEqual(lines(now, 's2'), ['（我后来写的。）', ...lines(old, 's2').slice(1)]);
  assert.deepEqual(lines(now, 's4'), ['（我一边写的。）', ...lines(old, 's4').slice(1)]);
});

test(
  'a clip the assistant has made goes to its line; with its turn taken back the line is as it was, and the clip stays',
  LONG,
  async () => {
    await calm(p);
    const was = files();
    const story = p.read(STORY);
    const [scene, line, item] = Object.entries(story.studio.clips).flatMap(([id, { pictures = [] }]) =>
      pictures.flatMap((one) => {
        const text = story.nodes[id].text?.split('\n')[(one.from ?? 1) - 1];
        return !one.at && !one.video && /^[^（）]+：/.test(text) ? [[id, text, one.item]] : [];
      }),
    )[0];
    const args = { out: 'spoken', prompt: `她看着你，说：“${line.split('：')[1]}”`, 'first-frame': item, duration: '4' };
    const id = await turn(async () => {
      const order = { folder: p.folder, verb: 'video', args, via: 'openrouter', model: 'google/gemini-omni-1.2-flash', yes: true };
      assert.equal((await h.call('get', order)).ok, true); // confirmed by the person, as OpenFilm asks since 0.6.1
      await until(() => JSON.stringify(p.read(STORY).studio.clips[scene]).includes('assets/video/spoken.mp4'), 20_000);
    });
    assert.ok(undoable);
    await arrange();
    assert.equal(await asked(id), 'back');
    assert.ok((await undo(id)).ok);
    await arrange();
    assert.deepEqual(differ(files(), was), []);
    assert.ok(existsSync(join(p.folder, 'assets/video/spoken.mp4')), 'it was paid for');
  },
);

/** A story the assistant writes alone, in one turn: outline, scenes, people, sounds, plans, and all pictures. */
async function alone() {
  const dir = join(h.root, 'projects', `alone-${(count += 1)}`);
  mkdirSync(join(dir, 'story/pictures'), { recursive: true });
  const { project } = await h.call('open', { path: dir, fallback: 0 });
  ids = { ...ids, [dir]: project.id };
  const one = { at: (what, body, key) => h.call(`pominis/making/${project.id}/${what}?lang=zh`, body, key) };
  const put = (file, value) => writeFileSync(join(dir, file), `${JSON.stringify(value, null, 1)}\n`);
  const id = await turn(
    async () => {
      put(OUTLINE, outlineFor(true));
      await agree(dir);
      const story = JSON.parse(readFileSync(join(dir, STORY), 'utf8'));
      const scenes = Object.keys(story.nodes).filter((node) => story.nodes[node].kind === 'scene');
      for (const node of scenes) story.nodes[node].text = textOf(true, node);
      put(STORY, story);
      put('story/looks.json', looksFor(true));
      put('story/sound.json', soundFor(true, scenes));
      await until(async () => {
        for (const plan of wanted((await check(dir)).lines.join('\n'))) put(`story/pictures/${plan.scene}.json`, planFor(true, plan));
        return (await one.at('draw', { auto: true, agree: true }, h.studio.agentKey)).over;
      }, 180_000);
    },
    { dir },
  );
  assert.ok(undoable);
  await calm(one, dir);
  return { dir, id, project: project.id, one };
}

test(
  'a story the assistant has written alone goes whole, stands behind the clock, and what was drawn stays; also after a restart',
  LONG,
  async () => {
    const { dir, id, project, one } = await alone();
    const had = media(dir);
    assert.ok(Object.keys(files(dir)).length > 6);
    await h.studio.kill();
    await h.start();
    assert.equal(await asked(id, project), 'gone');
    assert.ok((await undo(id, dir)).ok);
    await arrange(one);
    await pause(300);
    assert.deepEqual(files(dir), {}, 'nothing of it is left behind');
    assert.equal(media(dir), had, 'what was paid for is there');
    const { versions } = await h.call(`projects/${project}/history`);
    assert.ok(versions.length > 0, 'and the story stands behind the clock');
    const { placed, people } = JSON.parse(readFileSync(join(dir, 'story/cast.json'), 'utf8'));
    assert.deepEqual(placed, {});
    assert.ok(Object.keys(people).length > 2, 'the faces somebody has paid for are known again');
  },
);

test('when somebody has written in it since, all of it stays', LONG, async () => {
  const { dir, id, project } = await alone();
  await apply([{ op: 'setField', node: 's1', field: 'title', value: '我改的名字' }], project);
  const was = files(dir);
  assert.equal(await asked(id, project), 'stays');
  const done = await undo(id, dir);
  assert.ok(done.ok && done.restored === 0, JSON.stringify(done));
  assert.deepEqual(files(dir), was);
  assert.ok(existsSync(join(dir, 'story/cast.json')));
});

/** Another assistant's change, small: one line of a scene. */
const line = (dir, id, words) => {
  const story = JSON.parse(readFileSync(join(dir, STORY), 'utf8'));
  story.nodes[id].text = story.nodes[id].text.replace('\n', `\n${words}\n`);
  writeFileSync(join(dir, STORY), `${JSON.stringify(story, null, 1)}\n`);
};
const inChat = (dir, id) => JSON.parse(readFileSync(join(dir, `.openfilm/chat/turns/${id}.json`), 'utf8')).turn;
/** A turn nobody ends: the page is gone and the assistant is killed at its work. */
async function brokenOff(dir, work) {
  const id = await begun(dir, 'talk');
  const gone = { sender: { id: 2, live: null } };
  const prompt = handlers.get('desktop:local-agents:prompt');
  const done = prompt(gone, {
    meta: { turnId: id, agent: 'claude' },
    work: async () => {
      await work();
      throw new Error('killed');
    },
  });
  return { id, done: done.catch(() => {}) };
}
const kill = async () => {
  await h.studio.kill();
  await h.start();
  startApp(); // what it knew is gone with it
  for (const project of Object.keys(ids)) await app('load', { project }); // the page opens it
};

test(
  'a turn that is broken off has its way back, and takes it from no later one: old stories of both modes, with and without a new start',
  LONG,
  async () => {
    const { dir: other, project, one } = await alone();
    const both = [
      { dir: p.folder, id: p.id, one: p },
      { dir: other, id: project, one },
    ];
    for (const [mode, { dir, id, one: at }] of both.entries())
      for (let n = 0; n < 8; n += 1) {
        const [old, broken, anew] = [n & 1, n & 2, n & 4].map(Boolean);
        const name = `${mode ? 'left to the AI' : 'step by step'}${old ? ', an old story' : ''}${
          broken ? ', after one that was broken off' : ''
        }${anew ? ', and a new start' : ''}`;
        await calm(at, dir);
        if (old) rmSync(join(dir, '.openfilm/story-hand.json'), { force: true }); // made before the Studio noted its own hand
        const first = files(dir);
        let off = null;
        if (broken) {
          off = await brokenOff(dir, async () => line(dir, 's3', '（门开了一半。）'));
          await off.done;
          if (!anew) await until(async () => inChat(dir, off.id).fileChanges);
        }
        if (anew) await kill();
        await calm(at, dir);
        const was = files(dir);
        const small = await turn(async () => line(dir, 's2', '（再近一点。）'), { dir });
        assert.ok(undoable, name);
        await arrange(at);
        assert.equal(await asked(small, id), 'back', name);
        assert.deepEqual((await undo(small, dir)).kept, [], name);
        await arrange(at);
        assert.deepEqual(differ(files(dir), was), [], name);
        if (!off) continue;
        assert.deepEqual(
          inChat(dir, off.id).fileChanges.map((file) => file.path),
          ['story/story.json'],
          `${name}: the broken one has its line`,
        );
        assert.equal(await asked(off.id, id), 'back', `${name}: the broken one`);
        assert.ok((await undo(off.id, dir)).ok);
        await calm(at, dir);
        assert.deepEqual(differ(files(dir), first), [], `${name}: the broken one`);
      }
  },
);

test('the Studio is killed at a turn: at the next start it is kept, and what somebody wrote meanwhile is theirs', LONG, async () => {
  const dir = p.folder;
  await calm(p);
  const old = JSON.parse(files()['story.json']);
  const id = await begun(dir, 'talk');
  line(dir, 's2', '（风停了。）');
  await pause(300);
  const s4 = (await api('story')).story.nodes.s4.text.split('\n');
  await apply([{ op: 'setField', node: 's4', field: 'text', value: ['（我一边写的。）', ...s4.slice(1)].join('\n') }]);
  await apply([{ op: 'setField', node: 's4', field: 'text', value: ['（我一边写的，又改了。）', ...s4.slice(1)].join('\n') }]);
  line(dir, 's3', '（灯灭了。）');
  await kill();
  assert.equal(inChat(dir, id).fileChanges.length, 1);
  assert.equal(await asked(id), 'back');
  assert.ok((await undo(id)).ok);
  const { nodes } = p.read(STORY);
  assert.deepEqual([nodes.s2.text, nodes.s3.text], [old.nodes.s2.text, old.nodes.s3.text]);
  assert.equal(nodes.s4.text.split('\n')[0], '（我一边写的，又改了。）');
  await kill();
  assert.equal((await h.call(`pominis/back/${p.id}/${id}`)).kind, undefined, 'and it is not kept a second time');
});

test(
  'stopped, an error, the page loaded again, the Studio closed: the change has its line in the chat and is taken back',
  LONG,
  async () => {
    const dir = p.folder;
    const prompt = (event, id, work) => handlers.get('desktop:local-agents:prompt')(event, { meta: { turnId: id, agent: 'claude' }, work });
    const ways = {
      'the page has it compared itself': async (id) => {
        await prompt(page, id, async () => line(dir, 's2', '（一。）'));
        await app('changes', { project: dir, turnId: id });
      },
      'the page is there and does not': async (id) => prompt(page, id, async () => line(dir, 's2', '（二。）')),
      'an error, the page is gone': async (id) =>
        prompt({ sender: { id: 3, live: null } }, id, async () => {
          line(dir, 's2', '（三。）');
          throw new Error('no answer');
        }).catch(() => {}),
      'the page comes back and asks late': async (id) => {
        await prompt({ sender: { id: 4, live: null } }, id, async () => line(dir, 's2', '（四。）'));
        await until(async () => inChat(dir, id).fileChanges);
        await record(dir, id, 'talk', 'ready'); // as OpenFilm's page writes it then: without the files
        assert.equal((await app('changes', { project: dir, turnId: id })).undoable, true, 'the same answer again');
      },
      'the Studio is closed': async (id) => {
        void prompt(page, id, async () => {
          line(dir, 's2', '（五。）');
          await pause(5000);
        });
        await turns.close();
      },
    };
    for (const [name, way] of Object.entries(ways)) {
      await calm(p);
      const was = files();
      const id = await begun(dir, 'talk');
      await way(id);
      assert.ok(await until(async () => inChat(dir, id).fileChanges?.length === 1), name);
      assert.equal(await asked(id), 'back', name);
      assert.ok((await undo(id)).ok, name);
      assert.deepEqual(differ(files(), was), [], name);
    }
  },
);

test('an assistant whose program died answers the next message: what is left of it is closed', async () => {
  const shut = [];
  const own = turnsEnd();
  const close = own.around('desktop:local-agents:close', async (_event, { key }) => void shut.push(key));
  assert.equal(typeof close, 'function');
  const says = (said) => own.around('desktop:local-agents:prompt', async () => said)(page, { key: 'k1', meta: { turnId: 'x' } });
  assert.equal(
    (await says({ ok: false, error: 'Internal error: The Claude Agent process exited unexpectedly. Please start a new session.' }))
      .sessionClosed,
    true,
  );
  assert.deepEqual(shut, ['k1']);
  assert.equal((await says({ ok: false, error: 'You are out of credit' })).sessionClosed, undefined);
  assert.equal((await says({ ok: true, stopReason: 'end_turn' })).sessionClosed, undefined);
  assert.deepEqual(shut, ['k1']);
});

test('two conversations at once in one story: what nobody can tell apart stays, and the question says why', LONG, async () => {
  const dir = p.folder;
  await calm(p);
  const [a, b] = [await begun(dir, 'talk'), await begun(dir, 'other')];
  line(dir, 's2', '（一个。）');
  await pause(400);
  line(dir, 's3', '（另一个。）');
  await pause(400);
  const was = files();
  for (const [id, session] of [
    [a, 'talk'],
    [b, 'other'],
  ]) {
    await app('changes', { project: dir, turnId: id, session });
    await record(dir, id, session, 'ready');
  }
  const { kind, why } = await h.call(`pominis/back/${p.id}/${a}`);
  assert.deepEqual([kind, why], ['stays', 'both']);
  await undo(a);
  assert.deepEqual(files(), was);
});
