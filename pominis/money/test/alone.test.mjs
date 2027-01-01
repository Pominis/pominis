/** Everything handed to the assistant: it goes to the end, looks twice, tries nothing for ever and pays nothing twice.   pominis/dev/sandbox.sh run node --test pominis/money/test/alone.test.mjs */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { openLog } from '../../../apps/desktop/src/chat-store.mjs';
import { lookedAt, readMode, setMode } from '../../../plugins/story/mode.mjs';
import { progress, toLook } from '../../../plugins/story/plan.mjs';
import { noteWriting } from '../../../plugins/story/writing/kept.mjs';
import { harness, pause, until } from './harness.mjs';

let h;
let loud = null;
const bills = () => h.service.bills;
before(async () => {
  h = await harness();
});
after(async () => {
  await h.close();
  await loud?.close();
});
beforeEach(() => {
  for (const { service } of [h, loud].filter(Boolean)) {
    service.bills.length = 0;
    service.control({ next: [], price: 0.03, rates: {}, time: null, limit: 0, never: '' });
  }
});
/** What the assistant opens stands in OpenFilm's log of its turn; one that is `blind` only runs the commands. */
let blind = false;
const opens = (p, out) => {
  const files = /^Read ((?:\S+\.jpg(?:, )?)+) now/m.exec(out)?.[1].split(', ') ?? [];
  if (blind || !files.length) return;
  const log = openLog(p.folder, 'turn');
  for (const [n, path] of files.entries())
    log.write('update', {
      update: { sessionUpdate: 'tool_call', toolCallId: `${Date.now()}-${n}`, kind: 'read', status: 'completed', title: `Read ${path}` },
    });
  log.end();
};
/** A command as the assistant runs it, with the Studio of the test. */
const cli = join(import.meta.dirname, '../../../packages/openfilm/bin/openfilm.mjs');
const saidIn = (root, p, ...words) =>
  new Promise((done) => {
    const run = spawn(process.execPath, [cli, 'story', ...words], {
      cwd: p.folder,
      env: {
        ...process.env,
        OPENFILM_HOME: join(root, 'home'),
        OPENFILM_LIBRARY: join(root, 'projects'),
        OPENFILM_SHARED_HOME: join(root, 'shared'),
        OPENFILM_SKILLS: join(root, 'skills'),
        OPENFILM_AGENT: 'app:test',
      },
    });
    let out = '';
    for (const one of [run.stdout, run.stderr])
      one.on('data', (d) => {
        out += d;
      });
    run.on('close', (code) => {
      opens(p, out);
      setTimeout(() => done({ code, out }), 30); // the log is written
    });
  });
const said = (p, ...words) => saidIn(h.root, p, ...words);
/** As if it had looked at all of it: the round itself is walked in the first test. */
async function seenAll(p) {
  const { scenes, people, marks } = toLook(await progress(p.folder));
  for (const id of scenes) await lookedAt(p.folder, 'scenes', id, marks.scenes[id]);
  for (const name of people) await lookedAt(p.folder, 'faces', name, marks.faces[name]);
  return scenes.length;
}
const SAW = '林夏 in the dressing room, a letter in her hand';
/** The round over every scene and everybody, as the commands lead through it: what each has printed. `wrong`: numbers on somebody's sheet, by name. */
async function through(run, wrong = {}) {
  const scenes = [];
  const faces = [];
  for (let n = 0; n < 40; n += 1) {
    const { out } = await run('sheet', '--saw', SAW);
    if (!/^Read /m.test(out)) break;
    scenes.push(out);
  }
  for (let n = 0; n < 20; n += 1) {
    const { out } = await run('faces');
    const name = /story unlike "([^"]+)"/.exec(out)?.[1];
    if (!name) break;
    faces.push(name);
    await run('unlike', name, wrong[name] ?? 'none');
  }
  return { scenes, faces };
}

test(
  'handed over: faces, a look at them, the first scene, a look at it, the rest, and what it cost; nobody is asked',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    await setMode(p.folder, 'auto');
    let one = await said(p, 'show');
    assert.match(one.out, /draw everybody: `pominis story draw`/);
    one = await said(p, 'draw');
    assert.match(one.out, /9 of 9 pictures/);
    assert.match(one.out, /look at everybody yourself.*`pominis story faces`/);
    assert.equal(bills().length, 9);
    one = await said(p, 'faces');
    assert.match(one.out, /Read \.openfilm\/faces\/all-1\.jpg/);
    assert.match(one.out, /- 1: 林夏, 二十八岁/);
    assert.match(one.out, /pominis story look "NAME"/);
    assert.match(one.out, /`pominis story draw --faces`/);
    assert.match((await said(p, 'faces')).out, /you have looked/, 'once');
    one = await said(p, 'draw', '--faces');
    assert.match(one.out, /goes on by itself/);
    await p.plan();
    one = await until(async () => {
      const now = await said(p, 'draw');
      return /story sheet s1/.test(now.out) ? now : null;
    });
    const first = bills().length;
    one = await said(p, 'sheet', 's1');
    assert.match(one.out, /Read \.openfilm\/faces\/s1-seen\.jpg/);
    assert.match(one.out, /- 1: line 1, only seen: （/);
    assert.match(one.out, /Whose hand/);
    assert.match(one.out, /NOW: write what you see, `pominis story sheet --saw/);
    one = await said(p, 'sheet', '--saw', SAW);
    assert.match(one.out, /make the rest/);
    one = await said(p, 'draw');
    assert.match(one.out, /look at the next scene yourself.*`pominis story sheet` \(8 are left/);
    assert.doesNotMatch(one.out, /it is finished/);
    const looked = await through((...words) => said(p, ...words), { 林夏: '2' });
    assert.equal(looked.scenes.length, 8, 'every scene once, the first one was seen before');
    assert.ok(looked.faces.length > 2);
    assert.match(looked.scenes[0], /What each picture was to show:\n- 1/);
    assert.match(looked.scenes[0], /Who and where, as agreed:\n- /);
    assert.match(looked.scenes[0], /redraw s\d NUMBER --everywhere/);
    const drawn = bills().length;
    one = await said(p, 'draw');
    assert.equal(bills().length, drawn + 1, 'what it has marked is drawn once more, unasked');
    assert.match(one.out, /In all this story has cost \$\d+\.\d\d\./);
    assert.match(one.out, /it is finished/);
    assert.ok(bills().length > first + 20);
    const at = await p.now();
    assert.equal(at.made, at.of);
    assert.equal(at.over, true);
    assert.equal(at.unseen, 1, 'every scene was seen, and the one drawn once more since was not');
    assert.match(one.out, /not seen as it is now: "[^"]+"\)/);
    assert.equal(Math.round(at.paid.sum * 100), bills().length * 3);
    const all = bills().length;
    assert.match((await said(p, 'draw')).out, /it is finished/);
    assert.equal(bills().length, all);
  },
);
test(
  'handed over: who is described is drawn while the scenes are still being written, and speaks once they are; the same for the same price, nothing twice, and step by step nothing begins by itself',
  { timeout: 240000 },
  async () => {
    const ordered = { pictures: 0, lines: 0 };
    for (const way of ['checked', 'at once']) {
      loud ??= await harness({ sound: 'openrouter' });
      loud.service.control({ next: [], price: 0.03, rates: {}, time: [200, 300], limit: 0, never: '', voices: { next: [], rates: {} } });
      const { bills: all } = loud.service;
      const of = (kind) => all.filter((one) => one.kind === kind).length;
      const run = (...words) => saidIn(loud.root, p, ...words);
      all.length = 0;
      const p = await loud.project({ plans: false });
      const { offers } = await p.now();
      await noteWriting(p.folder, { begins: true, state: 'writing', written: [], of: 9 });
      await run('check');
      await pause(500);
      assert.equal(all.length, 0, 'the person has not said yes to anything');

      await setMode(p.folder, 'auto');
      assert.match((await run('check')).out, /tell the first scene in pictures/, 'and the assistant is told what it is told ever');
      await until(() => of('image') === offers.looks.count);
      assert.equal(of('voice'), 0, 'what they say may still be another line');
      await until(async () => (await p.now()).run.state === 'done');
      await run('check');
      await noteWriting(p.folder, { state: 'done' });
      await p.plan();
      if (way === 'checked') {
        await run('check');
        await until(async () => ((one) => one.what === 'hear' && one.state === 'done')((await p.now()).run));
        assert.equal(of('voice'), offers.looks.voices);
        assert.match((await run('draw')).out, /look at everybody yourself/);
      }
      assert.equal(of('image'), offers.looks.count);
      const { out } = await run('draw', '--faces');
      assert.match(out, /being made and goes on by itself|look at the first scene yourself/);
      await until(async () => {
        const now = await p.now();
        return now.run.what === 'sample' && now.run.state === 'done';
      });
      const now = await p.now();
      assert.ok(now.agreedAll);
      assert.ok(now.voiced.includes(now.first), 'its lines have come with its pictures');
      assert.deepEqual([now.offers.looks, now.offers.hear, now.offers.sample], [null, null, null]);
      assert.equal(new Set(all.map((one) => `${one.voice} ${one.prompt}`)).size, all.length, 'nothing twice');
      const made = { pictures: of('image'), lines: of('voice') };
      if (way === 'at once') assert.deepEqual(made, ordered);
      Object.assign(ordered, made);
    }
    /* as it was before: the assistant comes to them when all is written */
    const p = await loud.project({ plans: false });
    loud.service.bills.length = 0;
    await setMode(p.folder, 'auto');
    await p.plan();
    const run = (...words) => saidIn(loud.root, p, ...words);
    await run('draw');
    await run('draw', '--faces');
    await until(async () => ((one) => one.what === 'sample' && one.state === 'done')((await p.now()).run));
    const { bills: all } = loud.service;
    assert.deepEqual(
      { pictures: all.filter((one) => one.kind === 'image').length, lines: all.filter((one) => one.kind === 'voice').length },
      ordered,
    );
  },
);
test(
  'an assistant that lays the sheets out and opens none comes to the end, too, and nothing says that it has looked',
  { timeout: 240000 },
  async () => {
    const p = await h.project();
    await p.begun();
    await setMode(p.folder, 'auto');
    blind = true;
    try {
      let out = '';
      let rounds = 0;
      for (let next = ['sheet', 's1']; next && rounds < 60; rounds += 1) {
        ({ out } = await said(p, ...next));
        const [, name] = /story unlike "([^"]+)"/.exec(out) ?? [];
        if (name) ({ out } = await said(p, 'unlike', name, 'none'));
        assert.doesNotMatch(out, /you have looked|was looked at/);
        const last = [...out.matchAll(/`pominis story ((?:sheet|faces|draw|check)(?: s\d+| --saw)?)[^`]*`/g)].at(-1)?.[1];
        next = /it is finished/.test(out) ? null : last === 'sheet --saw' ? ['sheet', '--saw', SAW] : (last ?? 'check').split(' ');
      }
      assert.ok(rounds < 45, `${rounds} commands`);
      assert.match(out, /not seen as it is now: ("[^"]+"(, )?){9}\)/);
      const { looked } = await readMode(p.folder);
      assert.deepEqual([looked.scenes, looked.faces, looked.sample], [undefined, undefined, undefined]);
      assert.equal((await p.now()).unseen, 9);
    } finally {
      blind = false;
    }
  },
);
test('what is refused, or never answered, is not sent again by itself; it is said at the end', { timeout: 240000 }, async () => {
  const p = await h.project();
  await p.begun();
  await setMode(p.folder, 'auto');
  await said(p, 'sheet', 's1');
  const planned = p.read('story/pictures/s4.json');
  planned.pictures[1].prompt += '，一把小刀';
  p.put('story/pictures/s4.json', planned);
  h.service.control({ never: '小刀', next: ['ok', 'cut'] });
  let one = await said(p, 'draw');
  assert.match(one.out, /could not be made; do not try them again/);
  assert.match((await said(p, 'sheet', 's4', '--saw', SAW)).out, /Read .*s4-seen\.jpg/, 'also the one that lacks a picture');
  assert.equal(await seenAll(p), 7);
  one = await said(p, 'draw');
  assert.match(one.out, /could not be made; what lacks is read as text/);
  assert.match(one.out, /- 楼梯间: The service will not draw this one/);
  assert.match(one.out, /nobody knows whether it was billed/);
  assert.match(one.out, /it is finished/);
  const all = bills().length;
  for (let n = 0; n < 2; n += 1) assert.match((await said(p, 'draw')).out, /it is finished/);
  assert.equal(bills().length, all, 'and nothing was sent for it');
});
test('without credit it stops, says why, and goes on where it was', { timeout: 240000 }, async () => {
  const p = await h.project();
  await p.begun();
  await setMode(p.folder, 'auto');
  await said(p, 'sheet', 's1');
  h.service.control({ next: ['ok', '402', '402', '402', '402'] });
  const one = await said(p, 'draw');
  assert.match(one.out, /It stopped with \d+ left.*not enough credit/);
  assert.match(one.out, /Stop, too/);
  const { list, over } = await p.now();
  assert.equal(over, false, 'it can go on');
  const there = list.filter((other) => other.now).length;
  h.service.control({ next: [] });
  const from = bills().length;
  assert.match((await said(p, 'draw')).out, /look at the next scene/);
  assert.equal(bills().length, from + list.length - there);
});
test(
  "what is left and what it costs: before there is anything, for an outline, in the middle; the person's own picture costs nothing",
  { timeout: 240000 },
  async () => {
    const none = await h.call('pominis/making/any/left');
    assert.deepEqual([none.minutes, none.pictures, none.amount], [4, 60, 1.8]);
    assert.equal((await h.call('pominis/making/any/left', undefined, h.studio.agentKey)).status, 403);
    await h.choose('openai/gpt-image-2.6-sunburst');
    const same = await h.call('pominis/making/any/left');
    const q = await h.project();
    assert.equal(
      (await q.at('estimate?pictures=60&voices=0')).pictures.sum,
      same.amount,
      'the outline and the first page reckon the same way, with people that cost less than scenes',
    );
    await h.choose('google/gemini-nano-banana-2.1'); // the first page says 60, and the outline of a story that was handed over for that no more
    {
      const half = await h.project({ plans: false, sheets: false });
      const story = half.read('story/story.json');
      for (const id of ['s2', 's5', 's6', 's7', 's8']) story.nodes[id].text = `〔${id}〕`;
      half.put('story/story.json', story);
      assert.equal(
        (await half.at('left')).pictures,
        half.read('story/outline.json').pictures,
        'half written, it still says what was agreed to',
      );
    }
    const p = await h.project();
    const all = await p.at('left');
    assert.ok(all.pictures > 40 && all.pictures < 75, String(all.pictures));
    await p.press('looks');
    await p.done('looks');
    const later = await p.at('left');
    assert.equal(later.pictures, all.pictures - 9);
    assert.equal(later.made, 9);
    await setMode(p.folder, 'auto');
    const from = bills().length;
    const { cpSync } = await import('node:fs');
    cpSync(join(import.meta.dirname, '../../dev/stand-in/art/person-man2.png'), join(p.folder, 'assets/mine.png'));
    const one = await said(p, 'look', '林舟', '--picture', 'assets/mine.png');
    assert.match(one.out, /It cost nothing/);
    const look = (await p.now()).looks.find((other) => other.name === '林舟');
    assert.deepEqual([look.picture, look.brought], ['assets/mine.png', true]);
    assert.equal(bills().length, from);
    /* somebody picked out of another story: their sheet has the face at its right, and their card shows it there */
    cpSync(join(import.meta.dirname, '../../../story-kit/examples/last-train/images/0b2b44025ab5.jpg'), join(p.folder, 'assets/him.jpg'));
    await h.call(`plugins/story/projects/${p.id}/story/face`, { name: '林舟', path: 'assets/him.jpg', sheet: true });
    const { face } = (await p.now()).looks.find((other) => other.name === '林舟');
    assert.ok(face.crop.x > face.stage.w / 2 && face.crop.x + face.crop.w <= face.stage.w, JSON.stringify(face));
    assert.ok(face.crop.h < face.stage.h);
  },
);
test(
  'a wish about somebody who is being drawn at that moment is done as soon as they are there, and not refused',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await setMode(p.folder, 'auto');
    h.service.control({ time: [900, 1200] });
    await p.press('looks');
    const one = await said(p, 'look', '林夏', '--how', '头发短一点');
    assert.match(one.out, /林夏 is drawn anew/);
    assert.equal(bills().filter((bill) => /头发短一点/.test(bill.prompt)).length, 1);
    assert.equal(bills().find((bill) => /头发短一点/.test(bill.prompt)).references, 1, 'from the face that has just come');
  },
);
test(
  'with voices and music: they are made on the same way, a refused line is named at the end and not tried again, and what nobody can make holds nothing up',
  { timeout: 240000 },
  async () => {
    loud ??= await harness({ sound: 'openrouter' });
    loud.service.control({ plain: true, price: 0.03 });
    const p = await loud.project();
    await setMode(p.folder, 'auto');
    const run = (...words) => saidIn(loud.root, p, ...words);
    const voices = () => loud.service.bills.filter((one) => one.kind === 'voice').length;
    const before = await p.at('left');
    assert.ok(before.voices > 30 && before.music && before.amount > before.pictures * 0.03, JSON.stringify(before));
    let one = await run('draw');
    assert.match(one.out, /9 of 9 pictures, 7 of 7 lines spoken/);
    assert.match(one.out, /pominis story faces/);
    await run('faces');
    assert.match((await run('draw', '--faces')).out, /goes on by itself/);
    await p.plan();
    await until(async () => /story sheet s1/.test((await run('draw')).out));
    await run('sheet', 's1');
    loud.service.control({ voices: { next: ['400'] } });
    one = await run('draw');
    assert.match(one.out, /look at the next scene/);
    await seenAll(p);
    one = await run('draw');
    assert.match(one.out, /could not be made/);
    assert.match(one.out, /a line of /);
    assert.doesNotMatch((await run('check')).out, /make the rest/, 'a check does not send back to it for what cannot be had');
    assert.match(one.out, /In all this story has cost (about )?\$\d/);
    assert.match(one.out, /it is finished/);
    const at = await p.now();
    assert.equal(at.made, at.of);
    assert.equal(at.sound.lines.length, 1);
    assert.equal(at.sound.lines[0].state, 'failed');
    assert.deepEqual(
      [at.over, at.offers.all.voices],
      [true, 1],
      'one voice lacks: it is over, and that voice is offered with its price, not a story that waits to go on',
    );
    const from = voices();
    assert.match((await run('draw')).out, /it is finished/);
    assert.equal(voices(), from);
    // the listener has found a line that says other words: it is spoken once more, unasked, and never a third time
    const notes = p.read('.openfilm/sounds.json');
    const [file, facts] = Object.entries(notes).find(
      ([path, one]) =>
        /\/vo\/line-/.test(path) &&
        one.kind === 'tts' &&
        Object.values(p.read('story/story.json').studio.clips).some((clip) => JSON.stringify(clip.voices ?? {}).includes(path)),
    );
    const mark = () =>
      p.put('.openfilm/sounds.json', { ...p.read('.openfilm/sounds.json'), [file]: { ...facts, odd: 'other', heard: '别的话' } });
    mark();
    const seen = (await p.now()).sound.lines.find((line) => line.odd === 'other');
    assert.equal(seen.said, '别的话');
    await run('draw');
    assert.equal(voices(), from + 1);
    assert.equal(p.read('.openfilm/sounds.json')[file].odd, undefined);
    mark();
    await run('draw');
    assert.equal(voices(), from + 1, 'once');
    await setMode(p.folder, 'steps');
    assert.equal((await p.now()).offers.again, null, 'step by step it is only marked, and the person presses');
  },
);
test(
  'step by step, too, the assistant looks once whether the buttons stand on what one taps in the pictures, and says nothing of it',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    let one = await said(p, 'draw');
    for (let n = 0; n < 5 && /Being made/.test(one.out); n += 1) one = await said(p, 'draw');
    assert.match(
      one.out,
      /First look whether the buttons stand on their things in s7 "敬酒", without a word to the person: `pominis story sheet s7`/,
    );
    assert.match(one.out, /nothing is open/);
    one = await said(p, 'sheet', 's7');
    assert.match(
      one.out,
      /a white frame stands where one taps: "放回托盘" on 托盘, \[0\.28, 0\.32\]; "站起来念" on 那封信, \[0\.72, 0\.32\]/,
    );
    assert.match(one.out, /`taps` of story\/pictures\/s7\.json/);
    one = await said(p, 'draw');
    assert.doesNotMatch(one.out, /First look/);
  },
);
test(
  'one scene at a time: the next is laid out when the line on the last is written, and asking for that ends, too',
  { timeout: 120000 },
  async () => {
    const p = await h.project();
    await p.begun();
    let one = await said(p, 'draw');
    for (let n = 0; n < 5 && /Being made/.test(one.out); n += 1) one = await said(p, 'draw');
    await setMode(p.folder, 'auto');
    const SHEET = /the pictures of (s\d+)/;
    assert.equal(SHEET.exec((await said(p, 'sheet', 's1')).out)[1], 's1');
    assert.match((await said(p, 'sheet')).out, /^One scene at a time\. First s1, .*`pominis story sheet --saw/m);
    const file = join(p.folder, '.openfilm/story-line.txt');
    assert.equal(readFileSync(file, 'utf8').split(' ')[2], 'asked');
    writeFileSync(file, `s1 ${Date.now() - 40_000} asked`);
    assert.equal(SHEET.exec((await said(p, 'sheet', 's3')).out)[1], 's3', 'asked once and waited for, then it goes on');
    rmSync(file);
    const five = await Promise.all(['s3', 's4', 's7', 's9', 's2'].map((id) => said(p, 'sheet', id)));
    const [there, ...more] = five.flatMap(({ out }) => SHEET.exec(out)?.[1] ?? []);
    assert.deepEqual(more, [], 'of five at once one is laid out');
    assert.equal(five.filter(({ out }) => out.includes(`First ${there},`)).length, 4);
    writeFileSync(file, `s3 ${Date.now()}`);
    one = await said(p, 'sheet', '--saw', SAW, '--lacks', 'the letter.');
    assert.match(
      one.out,
      /^NOW: s3 lacks, as you have written: “the letter\.” .*`pominis story redraw s3 NUMBER --everywhere.*`pominis story sheet`/m,
    );
    const then = SHEET.exec((await said(p, 'sheet')).out)[1];
    const last = SHEET.exec((await said(p, 'sheet', '--saw', SAW, '--lacks', 'none')).out)[1];
    assert.equal(new Set(['s1', 's3', there, then, last]).size, there === 's3' ? 4 : 5, 'each scene once');
    await setMode(p.folder, 'steps');
    assert.equal(SHEET.exec((await said(p, 'sheet', 's9')).out)[1], 's9', 'step by step one asks for the scene one wants');
  },
);
