/** A script the person brings: read whole, counted line by line.   pominis/dev/sandbox.sh run node --test plugins/story/test/script.test.mjs   (scripts/: seven written for this test) */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { script as printed } from '../actions.mjs';
import { linesOf } from '../core.mjs';
import { OUTLINE, STORY, agree, check, next, progress } from '../plan.mjs';
import { SCRIPT, chosen, excerpt, fate, measured, part, ranges, spoken, textOf, titleIn, unused } from '../script.mjs';
import plugin from '../server.mjs';
import { createRequire } from 'node:module';

const file = (name) => readFile(new URL(`scripts/${name}`, import.meta.url));
const text = async (name) => textOf(await file(name), name);
const project = async (words) => {
  const root = await mkdtemp(join(tmpdir(), 'script-'));
  await mkdir(join(root, 'story'));
  if (words) await writeFile(join(root, SCRIPT), words);
  return root;
};
const said = async (root) => next(await progress(root)).join('\n');

test('a screenplay, a chapter and loose dialogue: who says what, and what they are called', async () => {
  const [a, b, c] = await Promise.all(['a-night-bakery.fountain', 'b-chapter.txt', 'c-loose.txt'].map(text));
  assert.deepEqual(
    [a, b, c].map((one) => spoken(one).length),
    [45, 32, 51],
    'a silence is no words',
  );
  assert.deepEqual([...new Set(spoken(a).map((one) => one.who))].sort(), ['', 'IDA', 'TOMAS', 'VOSS']);
  assert.deepEqual([...new Set(spoken(c).map((one) => one.who))], ['姐', '弟', '妈', '']);
  assert.equal(
    spoken(a).find((one) => one.line === 161).words,
    "No. He wouldn't. I told him there was no room.",
    'what stands in brackets is not said',
  );
  assert.equal(spoken(c).find((one) => one.line === 29).words, '她说的那个柜子还在老房子里');
  assert.equal(titleIn(a, 'x.fountain'), 'Proof');
  assert.equal(titleIn(b, 'b-chapter.txt'), '修表的人');
  assert.equal(titleIn(c, 'c-loose.txt'), null);
  assert.equal(titleIn('阿青：你好？', '雨夜便利店.docx'), '雨夜便利店');
  assert.equal(titleIn('# The Tide\n\nIt rose.', ''), 'The Tide');
  assert.deepEqual(
    [a, b, c].map((one) => measured(one).length),
    ['long', 'normal', 'normal'],
  );
  assert.deepEqual(
    spoken('时间：夜\n地点：便利店\n\n阿青：谁？\nFADE IN:\n').map((one) => one.who),
    ['阿青'],
    'the head of a script is nobody',
  );
});
test("stories that have their choices already, of Twine, ink, Yarn and Ren'Py: every word and option is there with its line, and no line of a program is taken for speech", async () => {
  const [twee, ink, yarn, renpy] = await Promise.all(
    ['d-lighthouse.twee', 'e-pawnshop.ink', 'f-night-bus.yarn', 'g-kitchen.rpy'].map(text),
  );
  assert.equal(titleIn(twee, 'd.twee'), "The Keeper's Lamp");
  assert.equal(titleIn(ink, 'e-pawnshop.ink'), 'e-pawnshop');
  assert.deepEqual(
    spoken(twee).map((one) => one.words),
    ['You are late,', 'No oil,', 'Not since Tuesday. I wrote to them.'],
  );
  assert.deepEqual(
    spoken(ink)
      .filter((one) => one.who)
      .map((one) => one.line),
    [7, 10, 17, 19, 28],
  );
  assert.deepEqual([...new Set(spoken(yarn).map((one) => one.who))], ['Driver', 'You', 'Woman']);
  assert.ok(spoken(renpy).some((one) => one.words === 'It is behind the clock. I did not open it.'));
  assert.ok(!spoken(renpy).some((one) => /c8ffc8|Jonas"|^Mother$/.test(one.words)), 'a definition says nothing');
  assert.deepEqual([twee, ink, yarn, renpy].map(chosen), [true, true, true, true]);
  assert.deepEqual((await Promise.all(['a-night-bakery.fountain', 'b-chapter.txt', 'c-loose.txt'].map(text))).map(chosen), [
    false,
    false,
    false,
  ]);
  const html =
    '<!doctype html><script>var a="[[no]]";</script><tw-storydata name="The Keeper&#39;s Lamp" startnode="2" hidden><style>x</style><tw-passagedata pid="1" name="Dark" tags="">&quot;No oil,&quot; he says.\n\n[[Take the can|Lamp]]</tw-passagedata><tw-passagedata pid="2" name="Stairs">The stairs are wet. [[Ask him-&gt;Dark]]</tw-passagedata></tw-storydata>';
  assert.equal(
    await textOf(Buffer.from(html), 'lamp.html'),
    ':: StoryTitle\nThe Keeper\'s Lamp\n\n:: Stairs\nThe stairs are wet. [[Ask him->Dark]]\n\n:: Dark\n"No oil," he says.\n\n[[Take the can|Lamp]]\n',
  );
  await assert.rejects(textOf(Buffer.from('<html>x</html>'), 'x.html'), { code: 'kind' });
});
test('files as people have them: old Chinese encodings, a mark at the beginning, Windows line ends, Final Draft; others are refused in words', async () => {
  assert.equal(
    await textOf(Buffer.from([0xef, 0xbb, 0xbf, ...Buffer.from('阿青：谁？\r\n老周：我。\r\n')]), 'a.txt'),
    '阿青：谁？\n老周：我。\n',
  );
  assert.equal(await textOf(Buffer.from([0xb0, 0xa2, 0xc7, 0xe0]), 'a.txt'), '阿青\n');
  const fdx =
    '<FinalDraft><Content><Paragraph Type="Scene Heading"><Text>int. bar</Text></Paragraph><Paragraph Type="Character"><Text>Ida</Text></Paragraph><Paragraph Type="Dialogue"><Text>We&apos;re </Text><Text>open.</Text></Paragraph></Content></FinalDraft>';
  assert.deepEqual(
    spoken(await textOf(Buffer.from(fdx), 'a.fdx')).map((one) => [one.who, one.words]),
    [['IDA', "We're open."]],
  );
  const { zipSync } = createRequire(createRequire(import.meta.url).resolve('openfilm/package.json'))('fflate');
  const word = zipSync(
    Object.fromEntries(
      [
        [
          '[Content_Types].xml',
          '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        ],
        [
          '_rels/.rels',
          '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
        ],
        [
          'word/document.xml',
          '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>阿青：</w:t></w:r><w:r><w:t>谁？</w:t></w:r></w:p><w:p/><w:p><w:r><w:t>老周：我。</w:t></w:r></w:p></w:body></w:document>',
        ],
      ].map(([name, data]) => [name, new Uint8Array(Buffer.from(data))]),
    ),
  );
  assert.deepEqual(
    spoken(await textOf(word, '夜班.docx')).map((one) => [one.who, one.words]),
    [
      ['阿青', '谁？'],
      ['老周', '我。'],
    ],
  );
  await assert.rejects(textOf(Buffer.from('x'), 'a.pdf'), { code: 'kind' });
  await assert.rejects(textOf(Buffer.from(' \n'), 'a.txt'), { code: 'empty' });
  await assert.rejects(textOf(Buffer.from('no zip'), 'a.docx'), { code: 'word' });
});
test('however long it is, all of it can be read, part by part', async () => {
  const long = Array.from({ length: 5000 }, (_, n) => `第 ${n + 1} 句：这一句是独一无二的 ${n}。`).join('\n') + '\n';
  const root = await project(long);
  const seen = [];
  let from = 1;
  for (let turn = 0; turn < 200; turn += 1) {
    const { lines } = await printed({ lines: String(from) }, { project: root });
    seen.push(...lines.filter((row) => /^\d+\t/.test(row)).map((row) => row.replace(/^\d+\t/, '')));
    assert.ok(lines.join('\n').length < 12000);
    const on = /story script (\d+)/.exec(lines.at(-1));
    if (!on) break;
    from = Number(on[1]);
  }
  assert.equal(seen.join('\n') + '\n', long);
  assert.deepEqual((await printed({ lines: '7-8' }, { project: root })).lines, [
    '7\t第 7 句：这一句是独一无二的 6。',
    '8\t第 8 句：这一句是独一无二的 7。',
  ]);
  assert.equal((await printed({ lines: 'x' }, { project: root })).ok, false);
  assert.equal(part('a\nb\n').next, null);
});
test('brought to the Studio it is kept whole, and the sentence that begins the work holds no file name', async () => {
  const root = await project(null);
  const routes = plugin({ project: async () => ({ path: root }), HttpError: Error, readJson: async () => ({}) });
  const req = new PassThrough();
  req.url = '/projects/p/story/script?name=b-chapter.txt&lang=zh';
  req.end(await file('b-chapter.txt'));
  const answer = await routes['POST /projects/:project/story/script']({ req, params: { project: 'p' } });
  assert.equal(await readFile(join(root, SCRIPT), 'utf8'), await text('b-chapter.txt'));
  assert.equal(answer.say, '将我的剧本《修表的人》改编为互动故事。全文 44 行，已导入。');
  assert.match(await said(root), /brought a script: 44 lines with words.*pominis story script/s);
  const bad = new PassThrough();
  bad.url = '/x?name=a.pages';
  bad.end('x');
  assert.equal((await routes['POST /projects/:project/story/script']({ req: bad, params: { project: 'p' } })).refused.code, 'kind');
});
test('the outline says on which lines each scene stands; what is left over, and what an ending would swallow, is named; the scenes are given with their lines', async () => {
  const words = await text('c-loose.txt');
  const root = await project(words);
  const scene = (title, script, to) => ({ kind: 'scene', title, what: '发生了一件事。', ...(script ? { script } : {}), next: to });
  const outline = {
    title: '球鞋',
    language: 'zh-CN',
    premise: 'x',
    truth: 'x',
    people: [
      { name: '弟', you: true, about: 'x' },
      { name: '姐', about: 'x' },
      { name: '妈', about: 'x' },
    ],
    start: 's1',
    nodes: {
      s1: scene('高铁', '3-18', 'c1'),
      c1: {
        kind: 'choice',
        title: '进门',
        prompt: '先叫谁？',
        timer: 10,
        default: 'a',
        options: [
          { id: 'a', label: '妈', then: 'x', to: 's2' },
          { id: 'b', label: '姐', then: 'x', to: 's3' },
        ],
      },
      s2: scene('阳台', '20-31', 's4'),
      s3: scene('走廊', '', 's4'),
      s4: scene('柜子', '33-55', 'e1'),
      e1: { kind: 'ending', title: '请假', what: 'x', script: '57-66' },
      e2: { kind: 'ending', title: '没进门', what: 'x' },
    },
  };
  outline.nodes.s3.next = 'e2';
  const put = () => writeFile(join(root, OUTLINE), JSON.stringify(outline));
  await put();
  const first = (await check(root)).lines.join('\n');
  assert.match(first, /must: e1.*An ending is only a card/);
  assert.match(first, /should: .*lines of the script are in no scene: 1 \(（微信/);
  assert.match(first, /57-66/);
  assert.doesNotMatch(first, /too small|`other`/);
  outline.nodes.s5 = scene('早上', '57-66', 'e1');
  outline.nodes.s4.next = 's5';
  delete outline.nodes.e1.script;
  outline.leftOut = '1';
  await put();
  const at = await progress(root);
  assert.deepEqual(at.outline.findings, []);
  assert.deepEqual(at.outline.left, [{ from: 1, to: 1, words: '（微信语音转的，顺序大概是这样，你看着整理）' }]);
  assert.deepEqual(unused(words, outline), []);
  assert.match((await check(root)).lines.join('\n'), /moments of their script/);
  await agree(root);
  const story = JSON.parse(await readFile(join(root, STORY), 'utf8'));
  assert.ok(!('script' in story.nodes.s1));
  const now = await said(root);
  assert.match(now, /〔s1〕 "高铁"[^\n]*\n {4}3\t姐：你到哪了/);
  assert.match(now, /〔s3〕 "走廊"[^\n]*\(not in the script\)/);
  assert.match(now, /word for word/);
  // written: all but two lines as they are, one of them in other words
  for (const [id, node] of Object.entries(outline.nodes))
    if (node.kind === 'scene')
      story.nodes[id].text = node.script
        ? `（一个地方。）\n${excerpt(words, ranges(node.script))
            .map((row) => row.replace(/^\d+\t/, ''))
            .filter((row) => !/书包呢|球鞋了，妈/.test(row))
            .join('\n')}`
        : '（走廊。）\n姐：你先别进去。\n弟：我知道。';
  story.nodes.s2.text += '\n弟：妈，球鞋我不要了';
  await writeFile(join(root, STORY), JSON.stringify(story));
  const counted = (await check(root)).lines.join('\n');
  assert.match(counted, /Of 51 things people say in the script 49 stand in the story word for word, 1 changed, 1 nowhere/);
  assert.match(counted, /line 24, 妈: 哎，回来啦？书包呢？/);
});
test('kept means word for word: signs and line breaks aside, a speech cut into lines is kept, other words are not', () => {
  const one = [{ line: 1, who: 'A', words: 'He gave it back. Then he left the town, and nobody asked.' }];
  const state = (...lines) => fate(one, lines)[0].state;
  assert.equal(state('He gave it back.', 'Then he left the town,', 'and nobody asked.'), 'kept');
  assert.equal(state('He gave it back!'), 'lost');
  assert.equal(state('He gave it back. Then he left town and nobody asked.'), 'changed');
  assert.equal(state('Something else.'), 'lost');
  assert.deepEqual(linesOf('a').length, 1);
});
