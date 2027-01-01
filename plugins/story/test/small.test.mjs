/** Small things somebody stumbled over: each of them once.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { layers } from '../core.mjs';
import { around } from '../film.mjs';
import {
  canWrite,
  claudeAlone,
  keyAction,
  leastOf,
  lacks,
  nextEpisodeUrl,
  packageUrls,
  placeSpots,
  pressMeans,
  readingOrder,
  unsureOf,
  writerOf,
} from './parts.mjs';

const kit = new URL('../../../story-kit/', import.meta.url);
test('our own example lacks nothing: what somebody writes after an ending leads nowhere, and may', () => {
  const { nodes, start, languages } = JSON.parse(readFileSync(new URL('examples/last-train/manifest.json', kit), 'utf8'));
  const story = { nodes, start, languages, studio: { clips: Object.fromEntries(Object.keys(nodes).map((id) => [id, {}])), layout: {} } };
  assert.ok(Object.values(nodes).filter((one) => one.kind === 'std.message').length > 2);
  assert.deepEqual(lacks(story, readingOrder(story)), []);
});
test('the scenes stand over the time line as on the board: what is reached first, and what one chooses between side by side', () => {
  const { nodes, start, languages } = JSON.parse(readFileSync(new URL('examples/last-train/manifest.json', kit), 'utf8'));
  const all = layers({ nodes, start, languages, studio: { clips: {}, layout: {} } }).flat();
  assert.deepEqual(
    all.filter((id) => nodes[id]?.kind === 'scene').map((id) => nodes[id].title.zh),
    ['末班车', '南湖', '打错了', '第三碗', '她不知道', '换', '你的蛋糕', '两把钥匙', '没过十二点'],
  );
});
test('a scene in words alone goes on by a press beside the button and by the arrow, as one with a picture', () => {
  assert.equal(pressMeans('card'), 'next');
  assert.equal(pressMeans('scene'), 'pause');
  assert.equal(pressMeans('choice'), 'pause');
  for (const phase of ['idle', 'ended', 'error']) assert.equal(pressMeans(phase), null);
  const at = { options: null, ended: false, canPause: true, lines: pressMeans('card') === 'next' };
  assert.deepEqual(keyAction({ key: 'ArrowRight' }, at), { type: 'next' });
  assert.deepEqual(keyAction({ key: 'ArrowLeft' }, at), { type: 'previous' });
  assert.equal(keyAction({ key: 'ArrowRight' }, { ...at, lines: pressMeans('scene') === 'next' }), null);
  assert.deepEqual(keyAction({ key: 'ArrowLeft' }, { ...at, fromRight: true }), { type: 'next' }, 'in Arabic one reads on to the left');
});
test('captions somebody has dressed can be read in the small picture of a telephone; a line of credits may stay small', () => {
  assert.deepEqual([1.3, 1, 0.95, 0.8, 0.6, 0.3].map(leastOf), [14, 14, 14, 13.6, 10.2, 9]);
});
test('in a clip the arrows lead five seconds back or on, J and L ten; over a question they lead from answer to answer', () => {
  const film = { options: null, ended: false, canPause: true, lines: false, film: true };
  const by = (key, more = {}) => keyAction({ key }, { ...film, ...more });
  assert.deepEqual(
    [by('ArrowRight'), by('ArrowLeft')],
    [1, -1].map((n) => ({ type: 'steps', by: n })),
  );
  assert.deepEqual(
    [by('l'), by('J')],
    [2, -2].map((n) => ({ type: 'steps', by: n })),
  );
  assert.deepEqual(by('ArrowLeft', { fromRight: true }), { type: 'steps', by: 1 }, 'the bar fills from the right there');
  assert.deepEqual(by('ArrowRight', { options: [{ id: 'a', number: 1 }] }), { type: 'beside', by: 1 });
  assert.equal(by('ArrowUp'), null);
  assert.equal(by('l', { film: false }), null);
});
test('K stands still and goes on, whatever the space bar means just now', () => {
  const at = { options: null, ended: false, canPause: true, lines: true };
  assert.deepEqual(keyAction({ key: 'k', code: 'KeyK' }, at), { type: 'hold' });
  assert.deepEqual(keyAction({ key: ' ', code: 'Space' }, at), { type: 'togglePause' });
  assert.equal(keyAction({ key: 'k', code: 'KeyK', repeat: true }, at), null);
  assert.equal(keyAction({ key: 'k', code: 'KeyK' }, { ...at, canPause: false }), null);
  assert.equal(keyAction({ key: 'k', code: 'KeyK', metaKey: true }, at), null);
});
test('the player takes every id the format allows, and nothing that is none', () => {
  const page = 'https://example.org/player/?s=x';
  for (const id of ['aaaaaaaaaa', 'lasttrain2026', '0189', 'z'.repeat(64)]) {
    assert.equal(packageUrls(id, null, page)?.[0].href, `https://example.org/p/${id}/manifest.json`);
    assert.match(nextEpisodeUrl(id, page), new RegExp(`\\?s=${id}$`));
  }
  for (const id of ['', 'abc', 'z'.repeat(65), '../../etc', 'Last-Train', 'a b c d']) {
    assert.equal(packageUrls(id, null, page), null, id);
    assert.equal(nextEpisodeUrl(id, page), null, id);
  }
  // in a package it leads to the episodes that lie in it, and nowhere else
  const beside = { lasttrain2: 'episode-2/index.html', lasttrain3: 'https://example.org/index.html' };
  assert.equal(nextEpisodeUrl('lasttrain2', beside), 'episode-2/index.html');
  for (const id of ['lasttrain3', 'lasttrain4']) assert.equal(nextEpisodeUrl(id, beside), null);
});
test('the first page knows before a sentence is written whether anybody can write it', () => {
  const claude = (status, more = {}) => ({ id: 'claude', name: 'Claude Code', shown: true, status, ...more });
  const codex = (status) => ({ id: 'codex', name: 'Codex', shown: true, status });
  const own = (status) => ({ id: 'byok', name: 'Own key', shown: status === 'ready', status });
  assert.equal(canWrite(null, {}), null);
  assert.equal(canWrite([claude('checking'), codex('missing')], {}), null, 'nothing is said while nobody knows');
  assert.equal(canWrite([claude('missing'), codex('missing'), own('key')], {}), false);
  assert.equal(canWrite([claude('sign-in'), codex('missing')], {}), false);
  const off = [claude('off'), codex('missing')];
  assert.deepEqual(unsureOf(off), ['claude'], 'there, and nobody has pressed yet: it is asked');
  assert.equal(canWrite(off, {}), null);
  assert.equal(canWrite(off, { claude: true }), true);
  assert.equal(canWrite(off, { claude: false }), false);
  assert.equal(canWrite(off, { claude: true }, false), false, 'who has disconnected it is not overruled');
  assert.equal(canWrite([claude('ready', { account: {} }), codex('ready')], {}), true);
  const both = [{ ...codex('ready'), account: {} }, claude('off')];
  assert.deepEqual(unsureOf(both), [], 'a Codex that is signed in begins, as in OpenFilm');
  assert.equal(canWrite(both, {}), true);
  assert.equal(writerOf(both).id, 'codex');
  assert.equal(claudeAlone(both, { claude: true }), false);
  const listed = [codex('ready'), claude('off')];
  assert.deepEqual(
    [{ claude: true }, { claude: true, codex: true }, { claude: true, codex: false }, { claude: false, codex: false }].map((can) =>
      claudeAlone(listed, can),
    ),
    [false, false, true, false],
    'Claude Code is taken without a press only where Codex cannot write',
  );
  assert.equal(claudeAlone(listed, { claude: true, codex: false }, false), false, 'who has chosen is not overruled');
  assert.equal(claudeAlone([claude('off'), codex('missing')], { claude: true }), true);
  const ready = [{ ...codex('ready'), account: {} }, claude('ready')];
  assert.deepEqual([writerOf(ready).id, writerOf(ready, 'codex').id, writerOf([claude('missing')])], ['claude', 'codex', null]);
  assert.deepEqual(unsureOf([claude('ready'), codex('ready')]), []);
  assert.equal(canWrite([claude('missing'), codex('missing'), own('ready')], {}), true, 'an own key, a model on this computer');
  const only = [claude('missing'), codex('ready')];
  assert.deepEqual(unsureOf(only), ['codex'], 'it is listed as ready, signed in or not');
  assert.equal(canWrite(only, {}), null);
  assert.equal(canWrite(only, { codex: true }), true);
  assert.equal(canWrite(only, { codex: false }), false);
});
test('what is tapped in the picture stays in the picture on every phone: two buttons that have no room side by side stand one below the other', () => {
  const EDGE = 12;
  let count = 0;
  for (const phone of [360, 375, 390, 393, 412, 430])
    for (const wide of [150, 175, 200, 220])
      for (const other of [150, 185, 220])
        for (const [x, y] of [
          [0.2, 0.4],
          [0.5, 0.4],
          [0.8, 0.4],
        ])
          for (const [u, v] of [
            [0.25, 0.4],
            [0.5, 0.42],
            [0.75, 0.38],
            [0.8, 0.6],
            [0.3, 0.2],
          ]) {
            const area = { width: phone - 2 * EDGE, height: 520 };
            const at = (share, down, width) => ({ x: phone * share - EDGE, y: 700 * down - 90, width, height: 48 });
            const spots = [at(x, y, wide), at(u, v, other)];
            const found = placeSpots(spots, area);
            assert.ok(found, `${phone}: ${wide} and ${other} at ${x} ${y}, ${u} ${v}`);
            for (const [n, one] of found.entries()) {
              assert.ok(one.x >= spots[n].width / 2 - 1 && one.x <= area.width - spots[n].width / 2 + 1, 'in sight');
              assert.ok(one.y >= 23 && one.y <= area.height - 23, 'in sight');
            }
            const apart = Math.max(Math.abs(found[0].x - found[1].x) - (wide + other) / 2, Math.abs(found[0].y - found[1].y) - 48);
            assert.ok(apart >= 6, 'neither lies on the other');
            count += 1;
          }
  assert.ok(count >= 900, String(count));
  assert.equal(
    placeSpots(
      [
        { x: 50, y: 20, width: 90, height: 40 },
        { x: 50, y: 20, width: 90, height: 40 },
      ],
      { width: 100, height: 50 },
    ),
    null,
    'no room at all: a list',
  );
});
test('of several groups of shots all are looked at: the press that makes them stands over their middle', () => {
  const box = (x, y) => ({ x, y, width: 800, height: 900 });
  assert.deepEqual(around([box(0, 2100), box(2000, 0), box(2000, 1000)]), { x: 0, y: 0, width: 2800, height: 3000 });
  assert.deepEqual(around([box(5, 6)]), box(5, 6));
  assert.equal(around([]), null);
});
