/**
 * node pominis/dev/secrets.mjs [repository] [--history] [--list]
 * Refuses a repository that holds a key, a token, a private key, a signed address or somebody's home folder. It reads every file git knows; with
 * --history every version of every file any branch or tag leads to, and every commit's words. Prints where and what kind, never the secret itself.
 * --list says what it looks for. It needs git and Node and nothing else, so it runs the same here and on GitHub.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SECRETS = {
  'key of Amazon': /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  'key of Google': /\bAIza[0-9A-Za-z_-]{35}\b/g,
  'secret of Google sign-in': /\bGOCSPX-[A-Za-z0-9_-]{20,}/g,
  'key of an AI service (OpenAI, OpenRouter, Anthropic, DeepSeek …)': /\bsk[-_](?:proj-|or-v1-|ant-|live_|test_)?[A-Za-z0-9_-]{24,}/g,
  'key of Stripe': /\b(?:rk|sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}|\bwhsec_[A-Za-z0-9]{24,}/g,
  'token of GitHub': /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{30,}/g,
  'token of GitLab': /\bglpat-[A-Za-z0-9_-]{20,}/g,
  'token of npm': /\bnpm_[A-Za-z0-9]{36}\b/g,
  'token of Hugging Face': /\bhf_[A-Za-z0-9]{30,}/g,
  'token of Replicate': /\br8_[A-Za-z0-9]{30,}/g,
  'token of Slack': /\bxox[abeprs]-[A-Za-z0-9-]{10,}|hooks\.slack\.com\/services\/T\w+\/B\w+\/\w{20,}/g,
  'token of Telegram': /\b\d{8,10}:AA[A-Za-z0-9_-]{33}\b/g,
  'key of SendGrid': /\bSG\.[\w-]{20,}\.[\w-]{40,}/g,
  'signed token (JWT)': /\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{10,}/g,
  'private key': /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----\s*\\?n?[A-Za-z0-9+/=]{20,}/g,
  'service account': /"private_key_id"\s*:\s*"[0-9a-f]{30,}"/g,
  'signed address': /X-(?:Amz|Goog|Tos)-Signature=[0-9a-f]{20,}/g,
  'name and password in an address': /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@'"`<>${}()]{2,}:[^\s:/@'"`<>${}()]{6,}@[\w.-]+/g,
  'value given to a secret':
    /\b(?:api[_-]?key|secret(?:[_-]?(?:access)?[_-]?key)?|passw(?:or)?d|access[_-]?token|auth[_-]?token)\b["']?\s*[:=]\s*["'`]([A-Za-z0-9+/_=-]{24,})["'`]/gi,
};
export const PLACES = {
  "somebody's home folder": /(?<![\w.}])(?:\/(?:Users|home)\/|[A-Za-z]:\\{1,2}Users\\{1,2})([A-Za-z][\w.-]*)/g,
};
/** Names in a path that are nobody: placeholders, invented people of the tests, users of machines. */
const NOBODY =
  /^(?:x|a|b|me|you|name|user|USER|username|someone|somebody|person|runner|example|test|tester|ada|ann|anna|bob|alice|jane|jo|kim|mia|sam|studio|node|chrome|shared|Shared|Public|linuxbrew|editor|o|O|Zo|dev)$/;
/** Values that are made up: they count, spell or say so. */
const MADE_UP =
  /0123456789|12345678|123456|abcdef|ABCDEFGH|a1b2c3|(.)\1{5,}|test|fake|sample|example|stand-?in|dummy|placeholder|not-a|your|secret|invented|made-?up|token|xxxx|\bkey-|-key/i;
/** What every such key begins with; it is not what makes it up. */
const BEGINS = /^(?:[srp]k|whsec)[-_](?:(?:proj|live|test|ant|or-v1)[-_])?/;
/** Looked at by hand, by the first signs of their sum (sha256): the same value anywhere is fine. */
const LOOKED_AT = new Set([
  'c4d091e70026', // packages/openfilm, service-fetch.test.mjs: a proxy on this computer
]);

export const sum = (words) => createHash('sha256').update(words).digest('hex').slice(0, 12);
/** What a text holds: [kind, where it begins, the words]. */
export function* secretsIn(text) {
  for (const [kind, rule] of Object.entries(SECRETS))
    for (const hit of text.matchAll(rule)) {
      const value = hit[1] ?? hit[0];
      if (!MADE_UP.test(value.replace(BEGINS, '')) && !LOOKED_AT.has(sum(value))) yield [kind, hit.index, value];
    }
  for (const [kind, rule] of Object.entries(PLACES))
    for (const hit of text.matchAll(rule)) if (!NOBODY.test(hit[1].replace(/[.-]+$/, ''))) yield [kind, hit.index, hit[0]];
}

const git = (repo, ...words) => execFileSync('git', ['-C', repo, ...words], { maxBuffer: 1 << 30, encoding: 'utf8' });
/** Every blob of these: `[id, a name it has had]`; of the whole history, or of the files as they are. */
export function blobs(repo, history) {
  if (!history)
    return git(repo, 'ls-files', '-s', '-z')
      .split('\0')
      .filter(Boolean)
      .map((line) => [line.split(' ')[1], line.slice(line.indexOf('\t') + 1)]);
  return git(repo, 'rev-list', '--objects', '--all')
    .split('\n')
    .filter((line) => line.length > 41)
    .map((line) => [line.slice(0, 40), line.slice(41)]);
}
/** Their contents, one after the other, without writing any of them to the disk. */
export async function* contents(repo, list) {
  if (!list.length) return; // an empty line is an object to git, and one it does not have
  const reader = spawn('git', ['-C', repo, 'cat-file', '--batch', '--buffer'], { stdio: ['pipe', 'pipe', 'inherit'] });
  reader.stdin.end(`${list.map(([id]) => id).join('\n')}\n`);
  let rest = Buffer.alloc(0);
  let parts = [];
  let held = 0;
  let need = -1;
  let at = 0;
  let type = '';
  for await (const chunk of reader.stdout) {
    parts.push(chunk);
    held += chunk.length;
    while (true) {
      if (need < 0) {
        rest = parts.length === 1 ? parts[0] : Buffer.concat(parts);
        parts = [rest];
        const end = rest.indexOf(10);
        if (end < 0) break;
        const [, kind, size] = rest.subarray(0, end).toString().split(' ');
        if (kind === 'missing')
          throw new Error(`git has no object ${list[at]?.[0] ?? '(no name)'}: what could not be read was not looked through`);
        type = kind;
        need = Number(size);
        rest = rest.subarray(end + 1);
        parts = [rest];
        held = rest.length;
      }
      if (held < need + 1) break;
      rest = parts.length === 1 ? parts[0] : Buffer.concat(parts);
      const data = rest.subarray(0, need);
      const [id, name] = list[at];
      at += 1;
      rest = rest.subarray(need + 1);
      parts = [rest];
      held = rest.length;
      need = -1;
      if (type === 'blob') yield { id, name, data };
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const words = process.argv.slice(2);
  if (words.includes('--list')) {
    console.log([...Object.keys(SECRETS), ...Object.keys(PLACES)].join('\n'));
    process.exit(0);
  }
  const repo = words.find((one) => !one.startsWith('--')) ?? '.';
  const history = words.includes('--history');
  const found = [];
  let files = 0;
  let bytes = 0;
  for await (const { id, name, data } of contents(repo, blobs(repo, history))) {
    files += 1;
    bytes += data.length;
    const text = data.toString('latin1'); // a picture's or a sound's own notes are read, too
    for (const [kind, at, value] of secretsIn(text))
      found.push(`${name}:${text.slice(0, at).split('\n').length}  ${kind}  ${sum(value)}${history ? `  in ${id.slice(0, 10)}` : ''}`);
  }
  let commits = 0;
  if (history)
    for (const one of git(repo, 'log', '--all', '--format=%H%n%B%x00').split('\0')) {
      const id = one.trim().slice(0, 10);
      if (id) commits += 1;
      for (const [kind, , value] of secretsIn(one)) found.push(`commit ${id}  ${kind}  ${sum(value)}`);
    }
  for (const one of [...new Set(found)].sort()) console.log(`  ${one}`);
  console.log(
    `${files} files${history ? ` in ${commits} commits` : ''}, ${(bytes / 1e6).toFixed(0)} MB, ${
      Object.keys(SECRETS).length
    } kinds of secrets: ${found.length ? `${found.length} findings` : 'none'}`,
  );
  process.exit(found.length ? 1 : 0);
}
