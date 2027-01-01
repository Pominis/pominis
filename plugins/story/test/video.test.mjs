/** A project begun as an ordinary video (pominis/page/video.ts): it says so itself, to every browser and to the assistant, until somebody asks for a story in it.   pominis/dev/test.sh rules */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pominisGuidance } from '../../../pominis/page/guidance.mjs';
import { beginVideo, readMode, setMode } from '../mode.mjs';
import { next, progress } from '../plan.mjs';

test('it says that it is a video, and what is written first in it is no idea of a story; an outline ends that', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pominis-video-'));
  try {
    assert.equal((await progress(root)).film, false);
    assert.match(pominisGuidance(null, root), /^# Interactive stories/);
    await beginVideo(root);
    await setMode(root, 'auto');
    assert.equal((await readMode(root)).video, true); // stays, whoever decides
    const now = await progress(root);
    assert.equal(now.film, true);
    assert.match(next(now)[0], /ordinary video: `openfilm\/film`/);
    assert.match(pominisGuidance('/bin/openfilm', root), /^# This project is an ordinary video/);
    mkdirSync(join(root, 'story'));
    writeFileSync(join(root, 'story/outline.json'), JSON.stringify({ title: '门', nodes: {} }));
    assert.equal((await progress(root)).film, false);
    assert.match(pominisGuidance('pominis', root), /`pominis skill openfilm\/story`/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
