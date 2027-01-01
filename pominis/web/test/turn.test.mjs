/** An assistant's turn taken back leaves what was paid for, however long the turn was.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createTurnJournal } from '../../../packages/openfilm/studio/server/turn-journal.mjs';
import { toldWrite } from '../../../packages/openfilm/studio/server/atomic.mjs';
import { loadChat, saveTurn } from '../../../apps/desktop/src/chat-store.mjs';
import { endedAlone } from '../turns.mjs';

test("a picture the Studio drew early in a long turn is not the assistant's when everything is looked at again at its end; what the assistant wrote is", async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'turn-')));
  mkdirSync(join(root, 'assets'));
  let late = 0;
  const journal = createTurnJournal({ subscribe: () => () => {}, now: () => Date.now() + late });
  await journal.start(root, 'turn');
  await toldWrite(join(root, 'assets/drawn.png'), null, { follows: false });
  for (const name of ['drawn', 'theirs']) writeFileSync(join(root, `assets/${name}.png`), name);
  const whose = async (name) => (await journal.own(root, 'turn', `assets/${name}.png`)).as;
  assert.deepEqual([await whose('drawn'), await whose('theirs')], ['none', 'all']);
  late = 5 * 60_000;
  assert.deepEqual([await whose('drawn'), await whose('theirs')], ['none', 'all'], 'five minutes later, as the turn ends');
  journal.close();
});

test('a turn that ended with no page there is written down as it ended, and one a page has ended is left as it is', async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'turn-')));
  mkdirSync(join(root, '.openfilm'));
  const turn = (id, status) => ({ turn: { id, sessionId: 's', createdAt: `2026-12-27T00:00:0${id}Z`, prompt: 'p', status }, items: [] });
  for (const [id, status] of [
    ['1', 'generating'],
    ['2', 'generating'],
    ['3', 'generating'],
    ['4', 'cancelled'],
  ])
    saveTurn(root, turn(id, status));
  await endedAlone(root, '1', { ok: true, stopReason: 'end_turn' });
  await endedAlone(root, '2', { ok: false, error: 'no credits' });
  await endedAlone(root, '3', { ok: true, stopReason: 'cancelled' });
  await endedAlone(root, '4', { ok: true });
  const now = Object.fromEntries(
    loadChat(root).turns.map(({ turn: { id, status, error } }) => [id, error ? `${status}: ${error}` : status]),
  );
  assert.deepEqual(now, { 1: 'ready', 2: 'error: no credits', 3: 'cancelled', 4: 'cancelled' });
});
