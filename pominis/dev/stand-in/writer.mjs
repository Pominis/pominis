/**
 * What a model at OpenRouter would answer OpenFilm's own assistant (its "own key"), without a model: the outline from a sentence, the story after a
 * yes, the plans of its pictures. The assistant runs the tools really and brings back what they said; from the conversation so far this says
 * what comes next. It shows that the way holds from end to end, and nothing about how a real model writes.
 */
import { brief, kindSaid, looksFor, outlineFor, planFor, soundFor, textOf, wanted } from './stories.mjs';

/** How it writes (the stand-in's `/control` { writer }): `slow`, so many milliseconds for each answer; `faulty`, an outline with a way to nowhere, as real models leave one, mended when it is told to go on with it; `dear`, so many times the words it has really read and written, so that a step comes to more than was said for it. */
let slow = 0;
let faulty = false;
let dear = 1;
export const writes = (how) => {
  slow = how.slow ?? slow;
  faulty = how.faulty ?? faulty;
  dear = how.dear ?? dear;
};

const zh = (text) => /[\u4e00-\u9fff]/.test(text);
const textIn = (message) =>
  typeof message?.content === 'string'
    ? message.content
    : (message?.content ?? [])
        .filter((one) => one.type === 'text')
        .map((one) => one.text)
        .join('\n');
const said = (message) =>
  textIn(message)
    .replace(/<(openfilm[\w-]*)>[\s\S]*?<\/\1>/g, '')
    .trim();
const json = (value) => `${JSON.stringify(value, null, 1)}\n`;

/* OpenFilm's translator asks: as many lines as it was given, ordinary sentences in that language; people keep a name of their own */
const POOL = {
  en: ['I know.', 'Not here.', 'You never asked.', 'Say it again.', 'The door was open.', 'It was me.', 'Nobody told her.', 'Wait for me.'],
  zh: ['我知道。', '别在这里说。', '你从来没问过。', '再说一遍。', '门没有锁。', '是我。', '没有人告诉她。', '等等我。'],
};
function translated(prompt) {
  const { language, lines } = JSON.parse(prompt.slice(prompt.lastIndexOf('{"language"')));
  const pool = POOL[/^zh/.test(language) ? 'zh' : 'en'];
  let named = 0;
  return JSON.stringify({
    lines: lines.map((one, n) =>
      /^[\p{Script=Han}]{2,3}$/u.test(one) && !/^zh/.test(language) ? `Person ${'ABCDEFGHIJ'[named++ % 10]}` : pool[n % pool.length],
    ),
  });
}
/** One more way through the story, from a sentence written at the end of one: it reads what the command says, writes the one file and lets it be made. */
async function otherWay(chinese, run, write) {
  const brief = await run('pominis story whatif');
  const described = await run('cat story/looks.json'); // not inside the try: the next tool is asked for by throwing
  let looks = [];
  try {
    looks = JSON.parse(described).looks ?? [];
  } catch {
    /* nobody is described */
  }
  const [who, place] = ['person', 'place'].map((kind) => looks.find((one) => one.kind === kind)?.name);
  const there = /^- (?:\d+ = )?(s\d+\.\w+)/m.exec(brief)?.[1];
  if (!there || !who || !place) return chinese ? '无法在此处添加结局。' : 'No ending can be added here.';
  const lines = chinese
    ? [
        `（${place}。${who}站了起来。）`,
        `${who}：我自己去说。你们都坐着，谁也别跟出来。`,
        '（门在身后关上了。）',
        `${who}：从头说起吧。那天晚上我也在。`,
      ]
    : [
        `(${place}. ${who} gets up.)`,
        `${who}: I will tell them myself. Stay where you are, all of you.`,
        '(The door falls shut.)',
        `${who}: From the beginning, then. I was there that night, too.`,
      ];
  const picture = (n, how) => ({ id: String(n), prompt: `@${who}, @${place}, ${how}` });
  await write('story/whatif.json', {
    label: chinese ? '自己去说' : 'Say it yourself',
    needs: [],
    scenes: [
      {
        title: chinese ? '自己去说' : 'In your own words',
        text: lines.join('\n'),
        music: 'silence',
        pictures: [picture(1, 'wide'), picture(2, 'chest up')],
        views: [
          { line: 1, show: '1' },
          { line: 2, show: '2' },
          { line: 3, show: there },
          { line: 4, show: '2', close: 'top' },
        ],
      },
    ],
    ending: { title: chinese ? '说完了' : 'It is said', what: chinese ? '那天晚上没有人先走。' : 'Nobody left early that night.' },
  });
  let out = await run('pominis story whatif');
  if (/leave it as it is/.test(out)) out = await run('pominis story whatif');
  const first = /#scene=(s\d+)\)/.exec(out)?.[1];
  if (!first) return chinese ? '结局未生成。' : 'It was not made.';
  return chinese ? `结局已生成。[查看](story/story.json#scene=${first})` : `The ending is there. [See it](story/story.json#scene=${first})`;
}

/** An ordinary video, begun on the page "Video" (../../page/video.ts): ten seconds of a title that moves, the words the person has put in quotation marks. */
async function aVideo(words, chinese, run, call) {
  const title = /[「“"《]([^」”"》]{1,24})[」”"》]/.exec(words)?.[1] ?? (chinese ? '今天' : 'Today');
  await run('pominis skill openfilm/film');
  const page = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;height:100%}body{display:grid;place-items:center;background:linear-gradient(#17405e,#e7a36c);overflow:hidden}
h1{margin:0;color:#fff;font:700 190px/1.2 "PingFang SC","Helvetica Neue",sans-serif}
</style><h1>${title}</h1><script>
const h = document.querySelector('h1');
window.film = { duration: 10, frame(t) { const k = Math.min(1, t / 1.2), e = 1 - (1 - k) ** 3; h.style.opacity = e; h.style.transform = 'translateY(' + (1 - e) * 80 + 'px) scale(' + (1 + t * 0.008) + ')'; } };
</script>
`;
  const film = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1920, height=1080">
</head>
<body>
<section>
  <iframe id="title" src="title.html#t=0,10"></iframe>
</section>
</body>
</html>
`;
  await call('write', { path: 'title.html', content: page });
  if (/not read it/.test(await call('write', { path: 'film.html', content: film }))) {
    await call('read', { path: 'film.html' });
    await call('write', { path: 'film.html', content: film });
  }
  return chinese ? '视频已完成，请查看。' : 'The video is ready to watch.';
}

/** Which story it writes: the last word that was said of that counts. */
const kindFor = (messages) =>
  messages
    .filter((one) => one.role === 'user')
    .map((one) => kindSaid(said(one)))
    .findLast(Boolean) ?? 'film';

/** One turn, written as if it ran through; `call` answers what a tool has said already, or ends here with the next one to be called. */
async function turn(words, call, video, kind) {
  const chinese = zh(words);
  const run = (command) => call('bash', { command });
  if (video) return aVideo(words, chinese, run, call);
  /* what stands there already is shown first, as a second episode has it from the first one: then it is meant all the same */
  const write = async (path, value) => {
    const file = { path, content: json(value) };
    const out = await call('write', file);
    return /is there already and you have not read it/.test(out) ? call('write', file) : out;
  };
  const check = async () => {
    let out = await run('pominis story check');
    if (/nothing of it is an order/.test(out)) out = await run('pominis story check');
    if (/`pominis story meet`/.test(out)) {
      await run('pominis story meet');
      out = await run('pominis story check');
    }
    for (let n = 0; n < 6 && /It waits until they are written/.test(out); n += 1) out = await run('pominis story check');
    return out;
  };
  const plans = async (printed, looks) => {
    let out = printed;
    if (looks && /story\/looks\.json/.test(out)) {
      await write('story/looks.json', looksFor(chinese, true, kind === 'film'));
      out = await check();
    }
    const scenes = wanted(out);
    for (const one of scenes) await write(`story/pictures/${one.scene}.json`, planFor(chinese, one));
    if (/story\/sound\.json/.test(out))
      await write(
        'story/sound.json',
        soundFor(
          chinese,
          Object.entries(outlineFor(chinese, kind).nodes)
            .filter(([, node]) => node.kind === 'scene')
            .map(([id]) => id),
        ),
      );
    if (scenes.length) await run('pominis story check');
    else if (/story\/sound\.json/.test(out)) {
      const then = await run('pominis story check');
      if (wanted(then).length) await plans(then, false);
    }
  };
  if (/按此大纲编写故事|^Yes, write the story/m.test(words)) {
    const told = await run('pominis story agree');
    const scenes = Object.entries(outlineFor(chinese, kind).nodes)
      .filter(([, node]) => node.kind === 'scene')
      .map(([id]) => id);
    if (!/The Studio writes the scenes itself/.test(told))
      await call('edit', {
        path: 'story/story.json',
        edits: scenes.map((id) => ({ oldText: `〔${id}〕`, newText: JSON.stringify(textOf(chinese, id)).slice(1, -1) })),
      });
    await plans(await check(), true);
    return chinese ? '故事已编写，请确认人物。' : 'The story is written. Check the characters first.';
  }
  /* everything was handed over, and it speaks too early, as small models do: told to go on it takes one step of the way and says its last word again */
  if (/^(继续|Go on)$/.test(words)) {
    const out = await run('pominis story show');
    const said = chinese ? '本阶段已完成。' : 'This part is complete.';
    if (/`pominis story agree`/.test(out)) await run('pominis story agree');
    else if (/write the scenes/.test(out)) {
      const scenes = [...out.matchAll(/^- 〔(\w+)〕/gm)].map(([, one]) => one);
      await call('edit', {
        path: 'story/story.json',
        edits: scenes.map((one) => ({ oldText: `〔${one}〕`, newText: JSON.stringify(textOf(chinese, one)).slice(1, -1) })),
      });
    } else if (/`pominis story meet`|story\/looks\.json/.test(out)) {
      await plans(await check(), true);
      await run('pominis story draw');
      await run('pominis story draw --faces');
    } else if (wanted(out).length || /`pominis story draw`/.test(out)) {
      await plans(out, false);
      if (/`pominis story sheet s1`/.test(await run('pominis story draw'))) {
        await run('pominis story sheet s1');
        await run('pominis story draw');
      }
    } else if (/^NOW: What one hears/m.test(out)) {
      await plans(out, false); // a second episode: its people are agreed to, its sounds are not told yet
      await run('pominis story draw');
    } else if (/`pominis story faces`/.test(out)) {
      await run('pominis story faces');
      await run('pominis story draw --faces');
    } else if (/`pominis story sheet/.test(out)) await run('pominis story sheet --saw "all of it is there"');
    return said;
  }
  if (/(如果……？|What if…\?)/.test(words)) return otherWay(chinese, run, write);
  const only = /仅生成「(.+)」这一场|Make only the scene "(.+)"/.exec(words);
  if (only) {
    const [id] = Object.entries(outlineFor(chinese, kind).nodes).find(([, { title }]) => title === (only[1] ?? only[2])) ?? ['s1'];
    await plans(await run(`pominis story draw ${id}`), true);
    await run(`pominis story draw ${id}`);
    return chinese ? '本场已生成。' : 'The scene is made.';
  }
  if (/确认以上人物|继续规划其余场景|^Use them|^Go on with the plans/m.test(words)) {
    await plans(await run('pominis story draw --faces'), false);
    return chinese ? '第一场正在生成。' : 'The first scene is being drawn.';
  }
  if (/继续编写其余场景|write the rest/.test(words)) {
    await run('pominis story write');
    await plans(await check(), true);
    return chinese ? '全部场次已编写。' : 'All of it is written.';
  }
  if (/^openfilm|\?$|？$/.test(words.trim())) return chinese ? '好的。' : 'Yes.';
  await run('pominis skill story');
  /* a script was brought: every scene of the longer story says on which of its lines it stands; the words stay the stand-in's */
  const rows = [...(await run('pominis story script')).matchAll(/^\s*(\d+)\b/gm)].map(([, n]) => Number(n));
  const outline = outlineFor(chinese, rows.length ? 'first' : kind);
  if (faulty && !/^(继续编写大纲|Go on with the outline)$/.test(words))
    Object.values(outline.nodes).find((node) => node.next).next = 'nowhere';
  if (rows.length) {
    const scenes = Object.values(outline.nodes).filter((node) => node.kind === 'scene');
    const last = Math.max(...rows);
    const share = Math.max(1, Math.ceil(last / scenes.length));
    scenes.forEach((node, n) => {
      const from = n * share + 1;
      if (from <= last) node.script = `${from}-${n === scenes.length - 1 ? last : Math.min(last, from + share - 1)}`;
    });
  }
  await write('story/outline.json', outline);
  await check();
  return chinese ? '大纲已生成，请查看。' : 'The outline is ready to read.';
}

/** What comes next in this conversation: { text } or { tool: { name, args } }. */
export async function next(messages) {
  const at = messages.findLastIndex((one) => one.role === 'user' && !/^Attached image/.test(textIn(one))); // a picture that came with a command's answer follows it as if the person had sent it
  const results = messages
    .slice(at + 1)
    .filter((one) => one.role === 'tool')
    .map(textIn);
  let used = 0;
  const video = messages.some((one) => textIn(one).includes('# This project is an ordinary video')); // as every assistant is told (../../page/guidance.mjs)
  try {
    return {
      text: await turn(
        said(messages[at]),
        async (name, args) => {
          if (used < results.length) return results[used++];
          throw Object.assign(new Error('next'), { tool: { name, args } });
        },
        video,
        kindFor(messages),
      ),
    };
  } catch (error) {
    if (error.tool) return { tool: error.tool };
    throw error;
  }
}

/** Asked for the scenes of a story, or to read it as its editor (plugins/story/writing/ask.mjs): the same story, scene by scene, and one mend. */
function whole(messages) {
  const [system, user] = messages.map(textIn);
  if (/^You write interactive stories that one plays/.test(system)) {
    const chinese = zh(user);
    const scenes = [...user.matchAll(/^- (\w+) "/gm)].map(([, id]) => id);
    const film = /is a shot of whoever says it/.test(system);
    return scenes.map((id) => `${JSON.stringify({ id, text: film ? brief(textOf(chinese, id)) : textOf(chinese, id) })}\n`);
  }
  if (/^You did not write this story/.test(system)) {
    const { nodes } = JSON.parse(user);
    const [id, end] = Object.entries(nodes).find(([, one]) => one.kind === 'ending' && /[.。].+/.test(one.text)) ?? [];
    const mends = id ? [{ id, was: end.text, now: /^.*?[.。]/.exec(end.text)[0] }] : [];
    return ['1. The ways hold.\n4. An ending says it twice.\n===\n', JSON.stringify(mends)];
  }
  return null;
}
/** The answer as OpenAI's chat completions stream it, or whole for a small question without tools (a key that is tried, a title). */
export async function answer(body, res) {
  if (slow && body.tools?.length) await new Promise((done) => setTimeout(done, slow));
  const id = `gen-writer-${Date.now()}`;
  const all = body.tools?.length ? null : whole(body.messages);
  const asked = body.messages.map(textIn).join('\n');
  const step = all
    ? { text: '' }
    : /You translate video subtitles into /.test(asked)
    ? { text: translated(asked) }
    : body.tools?.length
    ? await next(body.messages)
    : { text: 'yes' };
  /* as many tokens as a model would read and write, with a little thought, so that what the account pays for words is near what it would be */
  let shown = 0;
  const sent = JSON.stringify(body).replace(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g, () => {
    shown += 1;
    return '';
  }); // a picture is read as some 1,100 tokens, not as its letters
  const usage = {
    prompt_tokens: Math.round(dear * (sent.length / 3.6 + shown * 1100)),
    completion_tokens: Math.round(dear * (JSON.stringify(all ?? [step.text ?? '', step.tool?.args ?? '']).length / 2.4 + 300)),
    total_tokens: 0,
    cost: 0,
  };
  if (!body.stream) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(
      JSON.stringify({
        id,
        object: 'chat.completion',
        model: body.model,
        choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: step.text ?? '' } }],
        usage,
      }),
    );
  }
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const send = (choice, more = {}) =>
    res.write(
      `data: ${JSON.stringify({
        id,
        object: 'chat.completion.chunk',
        model: body.model,
        choices: choice ? [{ index: 0, finish_reason: null, ...choice }] : [],
        ...more,
      })}\n\n`,
    );
  send({ delta: { role: 'assistant', content: step.text ?? '' } });
  for (const text of all ?? []) {
    send({ delta: { content: text } });
    await new Promise((done) => setTimeout(done, slow || 150));
  }
  if (step.tool)
    send({
      delta: {
        tool_calls: [
          {
            index: 0,
            id: `call_${Date.now().toString(36)}`,
            type: 'function',
            function: { name: step.tool.name, arguments: JSON.stringify(step.tool.args) },
          },
        ],
      },
    });
  send({ delta: {}, finish_reason: step.tool ? 'tool_calls' : 'stop' });
  send(null, { usage });
  res.end('data: [DONE]\n\n');
}
