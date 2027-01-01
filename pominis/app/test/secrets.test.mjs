// What looks for keys before anything is shown to strangers: it reads every file it is given, and says so when it could not.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { blobs, contents } from '../../dev/secrets.mjs';

const repo = mkdtempSync(join(tmpdir(), 'secrets-'));
after(() => rmSync(repo, { recursive: true, force: true }));
const git = (...words) =>
  execFileSync('git', ['-C', repo, '-c', 'user.name=a', '-c', 'user.email=a@example.invalid', '-c', 'commit.gpgsign=false', ...words]);
git('init', '-q');
writeFileSync(join(repo, 'one.txt'), 'the first\n');
writeFileSync(join(repo, 'empty.txt'), '');
git('add', '.');
git('commit', '-qm', 'one');
const read = async (list) => {
  const out = [];
  for await (const { name, data } of contents(repo, list)) out.push([name, data.toString()]);
  return out.sort();
};

test('every file is read, also an empty one; a version that changes no file of ours has none, and that is no fault', async () => {
  assert.deepEqual(await read(blobs(repo, true)), [
    ['empty.txt', ''],
    ['one.txt', 'the first\n'],
  ]);
  assert.deepEqual(await read([]), []);
});
test('what git does not have is not passed over in silence', async () => {
  await assert.rejects(read([['0'.repeat(39) + '1', 'gone.txt']]), /was not looked through/);
});
