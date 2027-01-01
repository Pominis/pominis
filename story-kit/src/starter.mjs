/** The smallest story that plays: one scene, one question and two endings, whose words say what goes where. Runs in Node (new.mjs) and in a page (try.mjs). */
/** Where story.schema.json lies on the web, for editors that complete and check as one types (build.mjs puts it here, out of the schema's own `$id`). */
const SCHEMA = KIT_SCHEMA;
export const WORDS = {
  en: {
    title: 'My story',
    who: 'MIA',
    text: 'It is late, and the door is open.\nMIA: The name before the colon is the person speaking.\nMIA (quietly): Words in brackets are never read aloud.',
    prompt: 'Do you go in?',
    options: ['Go in', 'Close the door'],
    endings: [
      ['Inside', 'Write the ending for someone who went in.'],
      ['Outside', 'Write the ending for someone who stayed outside.'],
    ],
    scene: 'The open door',
    done: 'one scene, one question, two endings',
    next: 'Play it; then change a line of the file and save, and the page begins again with your words:',
  },
  zh: {
    title: '我的故事',
    who: '小雨',
    text: '夜深了，门开着。\n小雨：冒号前面是说话的人。\n小雨（小声）：括号里的字，观众看不到。',
    prompt: '进去吗？',
    options: ['进去', '关上门'],
    endings: [
      ['门里', '这里写进门以后的结局。'],
      ['门外', '这里写没有进门的结局。'],
    ],
    scene: '开着的门',
    done: '一场，一个问题，两个结局',
    next: '先播放一次，再改文件里的一句话并保存，页面就会用你的文字重新开始：',
  },
};

export function starter(language = 'en') {
  const t = WORDS[language];
  return {
    ...(SCHEMA.includes('<') ? {} : { $schema: SCHEMA }),
    format: 'interactive-story',
    formatVersion: 1,
    episode: { title: t.title, aspect: '9:16' },
    languages: { default: language === 'zh' ? 'zh-CN' : 'en' },
    people: [{ name: t.who }],
    start: 'door',
    nodes: {
      door: { kind: 'scene', title: t.scene, text: t.text, next: 'ask' },
      ask: {
        kind: 'choice',
        prompt: t.prompt,
        options: [
          { id: 'enter', label: t.options[0], to: 'inside' },
          { id: 'close', label: t.options[1], to: 'outside' },
        ],
      },
      inside: { kind: 'ending', title: t.endings[0][0], summary: t.endings[0][1] },
      outside: { kind: 'ending', title: t.endings[1][0], summary: t.endings[1][1] },
    },
  };
}
