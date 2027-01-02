// The pictures of the community's films. Our service names one by its file, not by what is in it; OpenFilm 1.0.0 began to hold that name against the picture as its digest, and every card of ours was empty.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const ours = new URL('../../../.dev/ours/packages/openfilm/studio/server/community-pictures.mjs', import.meta.url);

test(
  'a film of the community has its picture, also where its name is no digest of it',
  { skip: !existsSync(ours) && 'node pominis/dev/ours.mjs first' },
  async (t) => {
    const { communityPictures, filmPictureKey } = await import(ours);
    const bytes = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x336699:s=64x36', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-']); // prettier-ignore
    const store = createServer((_, res) => res.writeHead(200, { 'content-type': 'image/png', 'content-length': bytes.length }).end(bytes));
    await new Promise((done) => store.listen(0, '127.0.0.1', done));
    const folder = mkdtempSync(join(tmpdir(), 'pominis-pictures-'));
    const pictures = communityPictures(folder);
    t.after(async () => {
      await pictures.close();
      store.closeAllConnections();
      store.close();
      rmSync(folder, { recursive: true, force: true });
    });
    const key = filmPictureKey({ id: 'maker.film', posterSha256: '05071419efc6ba1bd787dfde3f62356ea7594459e219bbb59c2444450641ef27' });
    const card = await pictures.picture(key, `http://127.0.0.1:${store.address().port}/works/c/one.webp`, { versioned: true });
    assert.ok(card?.length > 100);
  },
);
