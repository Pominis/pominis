/**
 * Our box on OpenFilm's first page (components/chat-home, put there by window.mjs): the first of its three ways, an interactive series (ways.ts). It stands in the
 * frame of their own box, with their buttons and their cards under it. Looking at it makes nothing. What is said becomes a project
 * as OpenFilm's own chat at home does it. The other beginnings stand in their menu beside "New project" (`ways`) and are done here: an empty
 * board, a script (a file, or a long text in the box) that becomes a project with the whole of it (plugins/story/script.mjs), clips somebody has
 * finished, each a scene (plugins/story/scenes.mjs), a story file. All of them may be let go anywhere on the page. Where no AI can write yet,
 * "Start" opens OpenFilm's Settings, and what was written waits here.
 */
import * as React from 'react';
import { ArrowUp, Box, Clapperboard, FileArchive, FileText, Loader2, Plus, SquarePlus, Star, X } from 'lucide-react';
import { coverNamed } from '../../packages/openfilm/studio/ui/src/components/chat-home/covers/index.ts';
import { ToolRail, type RailCard } from '../../packages/openfilm/studio/ui/src/components/chat-home/ToolRail.tsx';
import cards from '../../packages/openfilm/studio/ui/src/components/chat-home/Starters.module.css';
import { LibraryIcon } from '../../packages/openfilm/studio/ui/src/components/LibraryIcon.tsx';
import { Cost } from './Cost.tsx';
import { Models } from './Models.tsx';
import { FILM, areFilms, bringFilms, droppedFiles, filmsSay, hasFolder, type Dropped } from '../../plugins/story/src/dropped.ts';
import { ConfirmDialog } from '../../packages/openfilm/studio/ui/src/components/ConfirmDialog.tsx';
import { SettingsSegmented, settingsLink } from '../../packages/openfilm/studio/ui/src/components/settings/ui.tsx';
import { setLanguageChoice } from '../../packages/openfilm/studio/ui/src/i18n/index.ts';
import { projectNameFrom } from '../../packages/openfilm/studio/ui/src/lib/project-name.ts';
import { sideHistory } from '../../packages/openfilm/studio/ui/src/lib/side-history.ts';
import { BEGIN, begin, keepNext, keptNext, openNext, takeWanted, type Next } from './doors.ts';
import { laySample } from './sample.ts';
import { agents, openAgents, useAssistant } from './useAssistant.ts';
import { VersionAsk, type Version } from './Version.tsx';
import { keepFiles, takeFiles, type Kept } from './kept.ts';
import { by, told, tongue } from './tongue.ts';
import { Remix, TakeApart, useFront } from './home/Films.tsx';
import { NARROW, useNarrow } from './Phone.tsx';
import { firstThere } from './home/first.ts';
import { assetsWord } from './home/Bar.tsx';
import { Idea, bringThem, said as saidIn, whoWas, type IdeaBox } from './home/Idea.tsx';
import { VoiceButton, voicePlaceholder } from '../../apps/desktop/chat/src/components/VoiceButton.tsx';
import { VoiceRow } from '../../apps/desktop/chat/src/components/VoiceRow.tsx';
import { useT as useChatT } from '../../apps/desktop/chat/src/i18n/index.ts';
import { isSpeaking, useSpoken } from '../../apps/desktop/chat/src/lib/voice.ts';
import { handed as picked } from './home/handed.ts';
import { onHanded } from '../../packages/openfilm/studio/ui/src/lib/chat-hand.ts';
import { subjectOf } from './home/things.ts';
import { guest, online, there, useEarly } from './online.ts';
import { theWays, useBox } from './ways.ts';
import './home/home.css';

const WORDS = {
  zh: {
    title: '把你的故事变成互动剧集',
    hint: '描述你的故事，按 @ 添加角色和地点',
    scriptHint: '在此粘贴剧本，或点击 + 选择文件',
    add: '添加视频、剧本、图片或故事文件',
    at: '从资产添加角色、地点和素材',
    go: '开始创作',
    going: '正在打开…',
    label: '创作方式',
    steps: '分步创作',
    auto: '自动创作',
    most: (credits: number) => `最多 ${credits.toLocaleString('zh-CN')} 积分，按实际用量扣除，可随时停止`,
    writer: (name: string) => name,
    writerHow: '写作模型，可在设置中更换',
    models: '媒体模型',
    modelsHow: '用于生成图片、视频、配音和音乐的模型',
    ahead: '首场总计',
    quick: { clips: '使用我的视频', script: '剧本转分镜', swap: '角色替换', motion: '动效动画', voice: '配音' },
    makes: {
      clips: '每段视频成为一场',
      script: '拆成场景和镜头',
      swap: '换掉视频里的人',
      motion: '让文字和图形动起来',
      voice: '把文字读成声音',
    },
    motionIdea: '创作一段动效动画：',
    given: (files: string[]) => `\n\n（我附上的图片在项目里：${files.join('、')}。按它们来画人物和场景。）`,
    noAi: '未连接 AI。',
    connect: '连接',
    noAccount: '登录 Pominis 使用账号积分，或连接自己的 AI，即可开始。',
    signIn: '登录',
    ownAi: '连接自己的 AI',
    failed: '启动失败：',
    untitled: '未命名的故事',
    away: '移除',
    next: (n: number, title: string) => `第 ${n} 集，续《${title}》`,
    nextTitle: (n: number) => `第 ${n} 集会发生什么？`,
    nextHint: '输入一句想法，或留空由 AI 构思……',
    byHand: '手动编写',
    noEnding: '故事需有可到达的结局，才能创建下一集。',
    closed: (who: string) => `${who} 未开放改编，无法创建下一集。`,
    ways: { blank: '空白画布', script: '从剧本开始…', clips: '从已有影片开始…', file: '打开故事文件…' },
    wrong: {
      empty: '此文件没有文字内容。',
      kind: '不支持此文件类型。视频支持 .mp4 和 .mov；剧本支持 .txt、.md、.docx、.fountain，以及 Twine、ink、Yarn、Ren’Py 文件；故事文件为「分享」导出的 .zip 或 story.json。',
      word: '无法读取此 Word 文件，请另存为 .txt 后重试。',
      no_zip: '此文件不是压缩包。请选择「分享」导出的 ZIP 文件。',
      no_story: '此压缩包中没有故事。请选择「分享」导出的 ZIP 文件。',
      damaged: '文件不完整或已被修改，请对方重新发送。',
      newer: '此故事由更新版本的 Studio 创建，请先更新当前 Studio。',
      too_large: '文件过大，无法打开。',
      disk_full: '磁盘空间不足，请清理后重试。',
      other: '文件打开失败，请重试。',
      bare: '故事已打开，但缺少图片和声音。请将故事与素材打包为 .zip 后重新拖入。',
    } as Record<string, string>,
  },
  en: {
    title: 'Make your story interactive',
    hint: 'Describe your story. Type @ to add characters and places.',
    scriptHint: 'Paste your script here, or choose its file with the +',
    add: 'Add clips, a script, pictures or a story file',
    at: 'Add characters, places and assets from the library',
    go: 'Create',
    going: 'Opening…',
    label: 'Mode',
    steps: 'Step by step',
    auto: 'Automatic',
    most: (credits: number) => `Up to ${credits.toLocaleString('en')} credits. You pay for what is used and can stop at any time.`,
    writer: (name: string) => name,
    writerHow: 'Writing model. Change it in Settings',
    models: 'Media models',
    modelsHow: 'Models for pictures, video, voices and music',
    ahead: 'First scene, in total:',
    quick: { clips: 'My own clips', script: 'Script to shots', swap: 'Cast swap', motion: 'Motion', voice: 'Voice' },
    makes: {
      clips: 'Each clip becomes a scene',
      script: 'Into scenes and shots',
      swap: 'Someone else in the clip',
      motion: 'Words and shapes that move',
      voice: 'Words read aloud',
    },
    motionIdea: 'Make a motion graphic: ',
    given: (files: string[]) =>
      `\n\n(The pictures I have added are in the project: ${files.join(', ')}. Draw the people and places from them.)`,
    noAi: ' No AI is connected yet. ',
    connect: 'Connect',
    noAccount: ' To begin, sign in to Pominis and use the credits of your account, or connect an AI of your own. ',
    signIn: 'Sign in',
    ownAi: 'Connect your own AI',
    failed: 'Could not start: ',
    untitled: 'Untitled story',
    away: 'Remove',
    next: (n: number, title: string) => `Episode ${n}, after “${title}”`,
    nextTitle: (n: number) => `What happens in episode ${n}?`,
    nextHint: 'One idea, or leave it empty for the AI…',
    byHand: 'Write it by hand',
    noEnding: 'The next episode needs an ending that can be reached first.',
    closed: (who: string) => `${who} has not agreed to changes, so there can be no next episode.`,
    ways: { blank: 'Empty board', script: 'From a script…', clips: 'My own clips…', file: 'Open a story file…' },
    wrong: {
      empty: 'This file has no text in it.',
      kind: 'This file type is not supported. Clips can be .mp4 or .mov. Scripts can be .txt, .md, .docx or .fountain, or a Twine, ink, Yarn or Ren’Py story; a story file is the .zip exported by “Share”, or a story.json.',
      word: 'This Word file cannot be read. Save it as .txt and try again.',
      no_zip: 'This is not a ZIP. Choose the file exported by “Share”.',
      no_story: 'There is no story in this ZIP. Choose the file exported by “Share”.',
      damaged: 'This file is incomplete or was changed. Ask the sender for it again.',
      newer: 'This story was made with a newer Studio. Update this one first.',
      too_large: 'This file is too large to open.',
      disk_full: 'The disk is full. Free up some space and try again.',
      other: 'The file could not be opened. Try again.',
      bare: 'The story is open, but its pictures and sounds are missing. Pack them with it as a .zip and drop it again.',
    } as Record<string, string>,
  },
};
/** Who decides on the way (plugins/story/mode.mjs), and what is written in the box: kept until it is changed, over a reload, too. */
type Mode = 'steps' | 'auto';
const kept = (name: string) => {
  try {
    return localStorage.getItem(name) ?? '';
  } catch {
    return '';
  }
};
const keep = (name: string, value: string) => {
  try {
    localStorage.setItem(name, value);
  } catch {
    /* until the page is left */
  }
};
type Left = {
  minutes: number;
  pictures: number;
  voices: number;
  unknown: string[];
  amount: number | null;
  currency: string;
  by: string | null;
  /** What of it is written and thought (../money/turns.mjs). */ words?: number;
};
/** How large a first story gets and what its pictures cost, before there is one; asked again when a service was connected. Undefined: not answered yet. */
function useLeft(): Left | null | undefined {
  const [left, set] = React.useState<Left | null>();
  React.useEffect(() => {
    const read = () => void ask<Left>('pominis/making/any/left').then(set, () => set((had) => had ?? null));
    read();
    window.addEventListener('pominis:making', read);
    return () => window.removeEventListener('pominis:making', read);
  }, []);
  return left;
}
/** With the account: the most it takes until the first scene can be played (`ahead`, ../money/story.mjs), and the press itself (`turns`, ../money/turns.mjs). */
function useSum<T>(what: 'ahead' | 'turns'): T | null | undefined {
  const [sum, set] = React.useState<T | null>();
  React.useEffect(() => {
    const read = () => void ask<T | null>(`pominis/making/any/${what}`).then(set, () => set((had) => had ?? null));
    read();
    window.addEventListener('pominis:making', read);
    return () => window.removeEventListener('pominis:making', read);
  }, [what]);
  return sum;
}
async function ask<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    `/api/${path}`,
    body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
  );
  const said = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(said.error ?? String(res.status));
  return said;
}
type Came = {
  project?: { id: string };
  say?: string;
  version?: Version;
  bare?: boolean;
  choice?: string;
  refused?: { code: string; message: string };
};
/** What the story's page shows and says as it opens (plugins/story/src/around.ts). */
const thereWith = (project: string, where: object) => {
  try {
    sessionStorage.setItem(`pominis.where:${project}`, JSON.stringify(where));
  } catch {
    /* the whole story is seen then */
  }
};
/** A file or a long text, given to the story's server as it is. */
const send = async (path: string, body: Blob): Promise<Came> =>
  (
    await fetch(`/api/plugins/story/${path}`, {
      method: 'POST',
      headers: { 'content-type': /^(import|projects)/.test(path) ? 'application/zip' : 'application/octet-stream' },
      body,
    })
  )
    .json()
    .catch(() => ({}));
/** Which of the five languages somebody writes in; null: it cannot be said yet. */
const writtenIn = (text: string) =>
  /[\u3040-\u30ff]{2}/.test(text)
    ? 'ja'
    : /[\uac00-\ud7af]{2}/.test(text)
    ? 'ko'
    : /[\u3400-\u9fff]{2}/.test(text) && !/[\u3040-\u30ff]/.test(text)
    ? 'zh'
    : /[¿¡ñ]|(?:^|\s)(?:el|la|los|las|una?|que|de|en|mi|me|se|por|con)\s(?:\S+\s+){1,9}?(?:el|la|los|las|una?|que|de|en|mi|me|se|por|con)\s/i.test(
        text,
      )
    ? 'es'
    : /^[^\u3400-\u9fff]*(?:[a-z']{2,}\W+){3}[a-z]/i.test(text)
    ? 'en'
    : null;
/** The other language of the page, offered in it, once: to who writes in it. */
const OTHER = {
  zh: { ask: '是否将界面切换为中文？', yes: '切换为中文', choice: 'zh-CN' },
  en: { ask: 'Would you rather have the Studio in English?', yes: 'Switch to English', choice: 'en' },
  ja: { ask: '表示を日本語にしますか？', yes: '日本語にする', choice: 'ja' },
  ko: { ask: '화면을 한국어로 바꿀까요?', yes: '한국어로 바꾸기', choice: 'ko' },
  es: { ask: '¿Prefieres el Studio en español?', yes: 'Cambiar a español', choice: 'es' },
} as const;
const lines = (text: string) => text.split('\n').filter((line) => line.trim()).length;
/** After signing in online one is here again, and what stood in the box begins. */
const GO = 'go';
/** The short cuts that open an empty board, and what lies on it. */
const BLANKS: Record<string, Parameters<typeof firstThere>[1] | undefined> = { blank: undefined, voice: { add: 'tts' } };
/** The cards under the box, in their order, each with a picture of OpenFilm's own. */
const QUICK = {
  clips: 'scene-footage-to-film',
  script: 'ground-feishu',
  swap: 'scene-follow-video',
  motion: 'ground-figma',
  voice: 'scene-clean-talk',
} as const;
type Quick = keyof typeof QUICK;
const OPENS = 'film-'; // before the number of a film somebody wanted to open before signing in
const GIVEN = 'given'; // clips or a story, chosen before signing in (kept.ts)
const LIBRARY = 'library'; // the window of the library was open while somebody's own Studio was starting (../web/ipc.js)
const MINE = 'mine'; // files or somebody of a picture, given in the window of the library before that: they stand in the words afterwards, and nothing begins
const WORK = 'film'; // in an address
/** An idea chosen on the website (`/?idea=<up to 300 signs>`): it lies in the box, and nothing begins by itself. */
const IDEA = 'idea';
const brought = () => (new URL(location.href).searchParams.get(IDEA) ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
/** Files of the person's own into a project, before it is opened: where they lie in it. */
async function intoProject(project: string, files: readonly File[]): Promise<string[]> {
  const paths: string[] = [];
  for (const file of files) {
    const res = await fetch(`/api/projects/${encodeURIComponent(project)}/files?path=${encodeURIComponent(`assets/${file.name}`)}`, {
      method: 'PUT',
      body: file,
    });
    const said = await res.json().catch(() => ({}));
    if (!res.ok || !said.path) throw new Error(said.error ?? String(res.status));
    paths.push(said.path);
  }
  return paths;
}
function Thumb({ file, title, onClick }: { file: File; title: string; onClick(): void }) {
  const [at] = React.useState(() => URL.createObjectURL(file));
  React.useEffect(() => () => URL.revokeObjectURL(at), [at]);
  return (
    <button type="button" className="pmh-thumb" title={`${file.name} · ${title}`} aria-label={`${file.name} · ${title}`} onClick={onClick}>
      <img src={at} alt="" />
      <X size={12} aria-hidden />
    </button>
  );
}
/** A long text in the box is no idea but a script: it goes into the project whole, and not into the message. */
const isScript = (text: string) => text.length > 1200 || lines(text) > 11;
const PLAIN = /^\.(txt|text|md|markdown|fountain|spmd)$/;
const SCRIPTS = '.txt,.text,.md,.markdown,.docx,.fountain,.spmd,.fdx,.twee,.tw,.ink,.yarn,.rpy,.htm,.html';
export type First = (typeof WORDS)['zh'];
const words = (): First => told('first', WORDS);

/** What OpenFilm's menu beside "New project" has besides its own. */
/** They are pressed on the page of projects, and what they begin is done by the box on the home (`hear`), which looks for it as it opens. */
const atHome = (what: string) => {
  begin(what);
  sideHistory.open({ page: 'home' });
};
export const ways = (icon: object) => {
  const say = words().ways;
  return [
    { id: 'blank', label: say.blank, icon: <SquarePlus {...icon} />, onSelect: () => atHome('blank') },
    { id: 'script', label: say.script, icon: <FileText {...icon} />, onSelect: () => atHome('script') },
    { id: 'clips', label: say.clips, icon: <Clapperboard {...icon} />, onSelect: () => atHome('clips') },
    { id: 'file', label: say.file, icon: <FileArchive {...icon} />, onSelect: () => atHome('file') },
  ];
};

/** `look`: what their box and their cards are made of on this page (ChatHome.tsx `sheets`), and the class of each. `open`: OpenFilm's own way to a project. */
export function FirstPage({
  look: { box: frame, cards: surface, ...sheets },
  open,
}: {
  look: { box: string; cards: string | undefined } & Record<string, string | undefined>;
  open(project: string): void;
}) {
  const say = words();
  const narrow = useNarrow();
  const spoken = tongue();
  const root = React.useRef<HTMLDivElement>(null);
  const form = React.useRef<HTMLFormElement>(null);
  const box = React.useRef<IdeaBox>(null);
  const chooser = {
    any: React.useRef<HTMLInputElement>(null),
    swap: React.useRef<HTMLInputElement>(null),
    script: React.useRef<HTMLInputElement>(null),
    clips: React.useRef<HTMLInputElement>(null),
    file: React.useRef<HTMLInputElement>(null),
  };
  /* the words as the box has them: whoever was picked with "@" stands in them as a mark of theirs (`who`), and `idea` is what one reads */
  const [text, setText] = React.useState(() => brought() || keptNext()?.say || kept('pominis.idea'));
  const [who, setWho] = React.useState(whoWas);
  const idea = saidIn(text, who);
  const write = (now: string) => box.current?.put(now);
  React.useEffect(() => {
    const at = new URL(location.href);
    if (at.searchParams.get(GO) !== LIBRARY) return;
    at.searchParams.delete(GO);
    history.replaceState(history.state, '', at);
    setTimeout(() => box.current?.library(), 0);
  }, []);
  React.useEffect(() => {
    const at = new URL(location.href);
    if (!at.searchParams.has(IDEA)) return;
    at.searchParams.delete(IDEA);
    history.replaceState(history.state, '', at);
  }, []);
  const [script, setScript] = React.useState<File | null>(null);
  const [pictures, setPictures] = React.useState<File[]>([]);
  const films = useFront();
  const [after, setAfter] = React.useState<Next | null>(keptNext); // the story this one is the next episode of
  /* on a telephone there is no board to decide on at each step: there it is left to the AI, until somebody says otherwise */
  const [mode, setMode] = React.useState<Mode>(() =>
    (kept('pominis.mode') || (matchMedia(NARROW).matches ? 'auto' : 'steps')) === 'auto' ? 'auto' : 'steps',
  );
  const [version, setVersion] = React.useState<{ file: File; said: Version } | null>(null); // somebody's ending to a story made here: asked before anything happens
  const [busy, setBusy] = React.useState(false);
  const [asks, setAsks] = React.useState<'script' | null>(null); // what the box is for just now
  const [error, setError] = React.useState('');
  const [coming, setComing] = React.useState(''); // which clip is on its way
  const { ready, writer, list } = useAssistant();
  /** Nobody writes yet, and an account at our service would. */
  const account = ready === false && list.some((one) => one.id === 'openfilm' && ['sign-in', 'waiting'].includes(one.status));
  /** `then`: what begins by itself afterwards: what stands in the box (`1`), or the short cut that was pressed; `files`: what goes with it. */
  const signIn = (then: string | null = null, files: Kept = {}) => {
    if (!online())
      return void agents()
        ?.connect('openfilm')
        .then((said) => setError('ok' in said && !said.ok ? said.error ?? '' : ''));
    there().signIn?.(then ? `/?${GO}=${then}` : '/', keepFiles(files));
  };
  const waits = useEarly()?.waits === true;
  const left = useLeft();
  const ahead = useSum<{ most: number; currency: string }>('ahead');
  const turns = useSum<{ outline: number; motion: number; currency: string }>('turns');
  React.useEffect(() => keep('pominis.idea', text), [text]);
  React.useEffect(() => keep('pominis.mode', mode), [mode]);
  React.useEffect(() => keepNext(after && { ...after, say: '' }), [after]); // its words are the box's by now
  React.useEffect(() => void laySample(spoken), [spoken]);
  const [other, setOther] = React.useState<keyof typeof OTHER | null>(null);
  React.useEffect(() => {
    const by = writtenIn(idea);
    if (!by || other || by === spoken || kept('pominis.offered')) return;
    keep('pominis.offered', '1');
    setOther(by);
  }, [text, spoken, other]);

  const refused = ({ refused: no }: Came) =>
    setError(
      no?.code === 'closed'
        ? say.closed(no.message)
        : no?.code === 'no_ending'
        ? say.noEnding
        : say.wrong[no?.code ?? ''] ?? say.wrong.other,
    );
  /** Something that takes a moment: one at a time, and what goes wrong is said. */
  const doing = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError(say.failed + (e instanceof Error ? e.message : String(e)));
    }
    setBusy(false);
  };
  /** What the press takes at most: the outline, longer where a script is read, or all of it where everything is left to the AI. */
  const isMotion = idea.trimStart().startsWith(say.motionIdea.trim()); // a moving picture, no story: nothing of it is handed over
  /* left to the AI: the most all of it could take is no price of it. The button does not say it; what is spent is said as it is spent (plugins/story/src/auto.tsx) */ const handed =
    mode === 'auto' && !isMotion;
  const go = handed
    ? left?.by && left.amount !== null && left.words
      ? { amount: left.amount, currency: left.currency }
      : null
    : turns && {
        amount: (isMotion ? turns.motion : turns.outline) + Math.ceil((script?.size ?? (isScript(idea) ? idea.length * 2 : 0)) / 4000),
        currency: turns.currency,
      };
  /** An idea or a script begins a story; without an AI it waits in the box, and the settings open. */
  const start = (what: string | File) => {
    const said = typeof what === 'string' ? saidIn(what, who).trim() : what;
    if (!said && !after) return;
    if (ready === false || guest()) {
      // a guest is one before the list of who writes has come
      if (typeof said !== 'string') setScript(said);
      if (account || guest()) signIn('1', { script: typeof said === 'string' ? null : said, pictures });
      else openAgents();
      return;
    }
    /* called by its words and who is in it, not by its music */
    const named = typeof what === 'string' ? saidIn(what, who.filter(subjectOf)).trim() : '';
    void doing(async () => {
      let id: string;
      let first: string;
      if (after) {
        const came = await goesOn(after, String(said));
        if (!came.project) return refused(came);
        id = came.project.id;
        first = came.say!;
      } else if (typeof said === 'string' && !isScript(said)) {
        id = (await ask<{ project: { id: string } }>('projects', { name: projectNameFrom(named || said, say.untitled) })).project.id;
        first = said;
      } else {
        const file = typeof said === 'string' ? new File([said], '') : said;
        const came = await send(`script?name=${encodeURIComponent(file.name)}&lang=${spoken}`, file);
        if (!came.project) return refused(came);
        id = came.project.id;
        first = came.say!;
        if (typeof said !== 'string' && text.trim()) first += `\n\n${idea.trim()}`; // what was written beside the file goes along
      }
      first += await bringThem(id, text, who).catch(async (error) => {
        await fetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {}); // nothing has begun
        throw error;
      });
      if (pictures.length) first += say.given(await intoProject(id, pictures));
      // known before the assistant begins
      if (mode === 'auto' && !isMotion)
        await ask(`plugins/story/projects/${encodeURIComponent(id)}/story/mode`, { mode, pictures: left?.by ? left.pictures : undefined });
      // the press said what it costs, and what comes of it takes no more (../money/till.mjs)
      if (go)
        await ask(`pominis/making/${encodeURIComponent(id)}/turn`, {
          most: mode === 'auto' && !isMotion ? left?.words : go.amount,
          media: mode === 'auto' && !isMotion ? go.amount - (left?.words ?? 0) : 0,
          text: first,
          hand: mode === 'auto' && !isMotion ? 'begin' : undefined,
          goal: isMotion ? undefined : 'outline',
        }).catch(() => {});
      const { openfilmDesktop } = window as unknown as {
        openfilmDesktop: { openConversation(project: string, conversation: null, message: { text: string }): Promise<unknown> };
      };
      await openfilmDesktop.openConversation(id, null, { text: first });
      keep('pominis.idea', '');
      write('');
      setScript(null);
      setPictures([]);
      setAfter(null);
      if (!('openfilmWeb' in window)) open(id); // in the app it is another tab, and this page stays behind it for the next one
    });
  };
  /** The project of the next episode, with the same people; nobody is told to write it yet. */
  const goesOn = async ({ project }: Next, wish: string): Promise<Came> => {
    const res = await fetch(`/api/plugins/story/projects/${encodeURIComponent(project)}/story/next`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ say: wish }),
    });
    return res.json().catch(() => ({}));
  };
  const byHand = (next: Next) =>
    doing(async () => {
      const came = await goesOn(next, '');
      if (!came.project) return refused(came);
      setAfter(null);
      openNext(came.project.id, 'story');
      open(came.project.id);
    });
  /** An empty board: a project without a word in it; the first scene laid there makes the story. `first`: what lies on it, or is opened at it, from the start (home/first.ts). */
  const blank = (first?: Parameters<typeof firstThere>[1], file?: File) => {
    if (guest()) return signIn(first?.add ? 'voice' : 'blank');
    return doing(async () => {
      const { id } = (await ask<{ project: { id: string } }>('projects', { name: say.untitled })).project;
      const [path] = file ? await intoProject(id, [file]) : [];
      if (first) firstThere(id, { ...first, ...(path ? { path } : {}) });
      openNext(id, 'story');
      open(id);
    });
  };
  /** A script, or a story file: a project of its own, with its pictures, voices and choices. `alone`: also when it is somebody's version of one made here. */
  const bring = (file: File | undefined, alone = false) => {
    if (!file) return;
    const end = /\.\w+$/.exec(file.name.toLowerCase())?.[0] ?? '-';
    /* a guest's script lies in the box as words: a file would not be there any more after signing in */
    if (guest() && PLAIN.test(end) && file.size < 400_000) return void file.text().then(write);
    if (SCRIPTS.split(',').includes(end)) {
      if (!go) return start(file);
      return setScript(file); // what it takes stands on the button first
    }
    if (!['.zip', '.json'].includes(end) && file.type !== 'application/zip') return setError(say.wrong.kind);
    if (guest()) return signIn(GIVEN, { given: [{ path: file.name, file }] });
    void doing(async () => {
      const came = await send(`import${alone ? '?alone=1' : ''}`, file);
      if (came.version) setVersion({ file, said: came.version });
      else if (came.project) {
        if (came.bare) thereWith(came.project.id, { say: say.wrong.bare });
        open(came.project.id);
      } else refused(came);
    });
  };
  /** Clips, or a folder of them with its table: each clip a scene on the board (one alone lies open in the cut), or the story as the table has it. */
  const film = (files: readonly Dropped[]) => {
    if (guest()) return signIn(GIVEN, { given: files });
    return doing(async () => {
      try {
        const said = await bringFilms(files, { language: spoken, each: true, tell: setComing });
        if (!said.project) return setError(filmsSay(spoken, said));
        const { cut = null } = said;
        thereWith(said.project.id, { place: 'story', node: cut, picture: null, say: filmsSay(spoken, said), ...(cut ? { cut } : {}) });
        openNext(said.project.id, 'story');
        open(said.project.id);
      } finally {
        setComing('');
      }
    });
  };
  /** "+" in the box: each kind goes the way it goes when it is let go on the page; pictures wait beside the words. */
  const add = (files: File[]) => {
    const pics = files.filter((file) => /^image\//.test(file.type));
    if (files.length && pics.length === files.length) return setPictures((was) => [...was, ...pics].slice(0, 12));
    const given = files.map((file) => ({ path: file.name, file }));
    if (areFilms(given)) return void film(given);
    bring(files[0]);
  };
  /** What was let go on the page. */
  const dropped = async (transfer: DataTransfer) => {
    const [first] = [...transfer.files];
    const isFolder = hasFolder(transfer);
    const files = await droppedFiles(transfer);
    if (areFilms(files)) return film(files);
    if (!isFolder && files.length && files.every(({ file }) => /^image\//.test(file.type))) return add(files.map(({ file }) => file));
    if (!isFolder) return bring(first);
    setError(say.wrong.kind);
  };
  /** Their ending comes into the story made here, and one is led to the choice where it begins. */
  const take = ({ file, said: { project } }: { file: File; said: Version }) =>
    doing(async () => {
      const came = await send(`projects/${encodeURIComponent(project.id)}/take`, file);
      setVersion(null);
      if (!came.choice) return refused(came);
      thereWith(project.id, { place: 'story', node: came.choice, picture: null });
      openNext(project.id, 'story');
      open(project.id);
    });

  /* "New project" and the ways beside it, from wherever they were pressed; and the files somebody lets go over the page */
  const now = React.useRef({ hear() {}, dropped, given() {} });
  now.current = {
    hear() {
      const what = takeWanted();
      if (what === null) return;
      theWays().set('story');
      setError('');
      setAfter(typeof what === 'object' && what.number ? what : null);
      if (typeof what === 'object') {
        setScript(null);
        if (!what.number) return setError(say.noEnding);
        if (what.say) write(what.say);
        setTimeout(() => box.current?.focus(), 60);
      } else if (what === 'blank') void blank();
      else if (what === 'script' || what === 'clips' || what === 'file') chooser[what].current?.click();
      else setTimeout(() => box.current?.focus(), 60);
    },
    dropped,
    given() {
      const one = theWays().get() === 'story' && picked();
      if (!one) return;
      setTimeout(() => {
        box.current?.given(one.words, one.things);
        box.current?.focus();
      }, 60);
    },
  };
  React.useEffect(() => {
    const hear = () => now.current.hear();
    const page = root.current!.closest<HTMLElement>('[data-chat-home]')!;
    /* before their page takes it: that has its own ways with files, for a video */
    const drop = (event: DragEvent) => {
      if (theWays().get() !== 'story' || !event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      void now.current.dropped(event.dataTransfer);
    };
    const given = () => now.current.given();
    const deaf = onHanded(given);
    window.addEventListener(BEGIN, hear);
    page.addEventListener('drop', drop, true);
    hear();
    given();
    if (theWays().get() === 'story' && !location.pathname.startsWith('/projects/')) setTimeout(() => box.current?.focus(), 60);
    return () => {
      deaf();
      window.removeEventListener(BEGIN, hear);
      page.removeEventListener('drop', drop, true);
    };
  }, []);

  /** Back from signing in: what was written before begins now, once. First it has to be known who writes (for a moment nobody seems to be signed in yet) and what it takes: begun before that it had the smaller sum of a wish in the chat, and stopped there. */
  const [since] = React.useState(Date.now);
  const [opens, setOpens] = React.useState<string | null>(null);
  const known = left !== undefined && turns !== undefined;
  /** The files that were chosen before that, back in the box; undefined: not looked yet. */
  const [had, setHad] = React.useState<Kept>();
  React.useEffect(() => {
    if (guest()) return;
    const back = new URL(location.href).searchParams.has(GO);
    void takeFiles().then((files) => {
      if (back && files.script) setScript(files.script);
      if (back && files.pictures) setPictures(files.pictures);
      setHad(back ? files : {});
    });
  }, []);
  React.useEffect(() => {
    const at = new URL(location.href);
    if (!ready || !known || !had || !at.searchParams.has(GO)) return;
    const what = at.searchParams.get(GO)!;
    at.searchParams.delete(GO);
    history.replaceState(history.state, '', at);
    if (Date.now() - since > 60_000) return;
    if (what.startsWith(OPENS)) setOpens(what.slice(OPENS.length));
    else if (Object.hasOwn(BLANKS, what)) void blank(BLANKS[what]);
    else if (what === MINE) void box.current?.take(had.mine).then(() => box.current?.focus());
    else if (what === GIVEN) had.given?.length && (areFilms(had.given) ? void film(had.given) : bring(had.given[0].file));
    else if (had.script || text.trim()) start(had.script ?? text);
  }, [ready, known, had]);
  /** From the page of a film on the website (`/?film=<its number>`): "Edit" leads into the project it was published from; where there is none it is somebody else's to remix, and comes as a project of one's own. */
  const [remix, setRemix] = React.useState<string | null>(null);
  React.useEffect(() => {
    const at = new URL(location.href);
    const film = at.searchParams.get(WORK);
    if (!film || guest()) return;
    at.searchParams.delete(WORK);
    history.replaceState(history.state, '', at);
    void ask<{ here: { id: string; there: string | null }[] }>('pominis/stories').then(
      ({ here }) => {
        const mine = here.find(({ there }) => there === film);
        if (mine) open(mine.id);
        else setRemix(film);
      },
      () => setRemix(film),
    );
  }, []);
  /** What a guest presses that would bring a file or begin something leads to signing in first; what needs no file then goes on by itself. */
  const press =
    (act: () => void, then: string | null = null) =>
    () =>
      guest() ? signIn(then) : act();

  /* what comes after the press, in one line */ const sum =
    script || after || !text.trim() || isMotion || mode === 'auto' || !ahead ? null : (
      <>
        {say.ahead}
        <Cost sum={ahead.most} currency={ahead.currency} most />
      </>
    );
  /* what only writes in the box, or asks for files first, needs nobody signed in */
  const quick: Record<Quick, () => void> = {
    clips: () => chooser.clips.current?.click(),
    script() {
      setAsks('script');
      setTimeout(() => box.current?.focus(), 0);
    },
    swap: press(() => chooser.swap.current?.click()),
    motion() {
      write(say.motionIdea);
      setTimeout(() => box.current?.focus(), 0);
    },
    voice: press(() => void blank(BLANKS.voice), 'voice'),
  };
  const row = React.useMemo(
    () =>
      (Object.keys(QUICK) as Quick[]).map(
        (id): RailCard => ({
          thing: { id: `story:${id}` } as unknown as RailCard['thing'],
          name: say.quick[id],
          line:
            narrow && id === 'clips'
              ? by({ zh: '需使用电脑', en: 'On a computer', ja: 'パソコンで', ko: '컴퓨터에서', es: 'En un ordenador' })
              : say.makes[id],
          cover: coverNamed(QUICK[id]),
        }),
      ),
    [say, narrow],
  );
  /* words go along to the other way, and come from there; whoever was picked with "@" stays with the story */
  useBox('story', who.length || script || after ? '' : text, write);
  /* on a telephone one line holds no more */
  const brief = {
    zh: '描述你的故事',
    en: 'Describe your story',
    ja: 'ストーリーを書いてください',
    ko: '이야기를 적어 주세요',
    es: 'Describe tu historia',
  };
  /* said instead of typed, as in OpenFilm's own boxes */
  const voice = useSpoken(box, text, () => form.current?.requestSubmit());
  const chatT = useChatT();
  const hint = after ? say.nextHint : asks === 'script' ? say.scriptHint : narrow ? by(brief) : say.hint;
  const paid = go && !handed && !busy && !waits && (script || after || text.trim());
  return (
    <div ref={root} className="pmh" data-testid="first-page">
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!script && !after && !text.trim()) return box.current?.focus(); // nothing said yet: the button leads to where one says it
          start(script ?? text);
        }}
      >
        <div {...sheets} className={frame} data-chat-home-composer="">
          <div
            data-home-composer=""
            className="pmh-frame"
            // a press beside the words is one into them
            onMouseDown={(event) => {
              if ((event.target as Element).closest('button, input, [data-prompt-editor], [role="dialog"]')) return;
              event.preventDefault();
              box.current?.focus();
            }}
          >
            {pictures.length || script || after ? (
              <div className="pmh-held">
                {pictures.map((file, n) => (
                  <Thumb
                    key={`${file.name}-${n}`}
                    file={file}
                    title={say.away}
                    onClick={() => setPictures((was) => was.filter((one) => one !== file))}
                  />
                ))}
                {script ? (
                  <button type="button" className="pmh-chip" title={say.away} onClick={() => setScript(null)}>
                    {script.name}
                    <X size={13} aria-hidden />
                  </button>
                ) : null}
                {after ? (
                  <button type="button" className="pmh-chip" title={say.away} data-testid="first-after" onClick={() => setAfter(null)}>
                    {say.next(after.number, after.title)}
                    <X size={13} aria-hidden />
                  </button>
                ) : null}
              </div>
            ) : null}
            <div data-home-layout="" data-speaking={isSpeaking(voice) || undefined}>
              <div data-home-input="">
                <Idea
                  ref={box}
                  text={text}
                  who={who}
                  disabled={busy}
                  label={after ? say.nextTitle(after.number) : say.title}
                  hint={voicePlaceholder(voice, chatT) ?? hint}
                  signIn={guest() ? (mine) => signIn(MINE, { mine, pictures }) : null}
                  onChange={(now, picked) => {
                    setText(now);
                    setWho(picked);
                  }}
                  onSubmit={() => form.current?.requestSubmit()}
                />
              </div>
              <div data-home-options="">
                <button
                  type="button"
                  data-composer-add=""
                  aria-label={say.add}
                  title={say.add}
                  data-testid="home-add"
                  onClick={() => (asks === 'script' ? chooser.script : chooser.any).current?.click()}
                >
                  <Plus aria-hidden />
                </button>
                <button type="button" title={say.at} data-testid="home-at" aria-haspopup="dialog" onClick={() => box.current?.library()}>
                  <LibraryIcon />
                  <span>{assetsWord()}</span>
                </button>
                <Models
                  onSettings={() => openAgents('models')}
                  trigger={(open, press) => (
                    <button type="button" title={say.modelsHow} data-testid="home-models" aria-expanded={open} onClick={press}>
                      <Box size={16} strokeWidth={1.75} aria-hidden />
                      <span>{say.models}</span>
                    </button>
                  )}
                />
                {ready && writer && !online() ? (
                  <button type="button" title={say.writerHow} data-testid="first-writer" onClick={() => openAgents()}>
                    <Star size={16} strokeWidth={1.75} aria-hidden />
                    <span>{say.writer(writer.name)}</span>
                  </button>
                ) : null}
              </div>
              <div data-home-actions="">
                <SettingsSegmented<Mode>
                  label={say.label}
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: 'steps', label: say.steps },
                    { value: 'auto', label: say.auto },
                  ]}
                />
                {paid ? <Cost sum={go.amount} currency={go.currency} most /> : null}
                <VoiceButton voice={voice} round>
                  <button
                    type="submit"
                    data-home-send=""
                    className="pmh-send"
                    disabled={busy || waits || (!script && !after && !text.trim())}
                    data-testid="first-go"
                    aria-label={busy || waits ? say.going : say.go}
                    title={handed && go?.currency === 'credits' && text.trim() ? say.most(go.amount) : say.go}
                  >
                    {busy || waits ? (
                      <Loader2 size={18} className="animate-spin" aria-hidden />
                    ) : (
                      <ArrowUp size={19} strokeWidth={2.1} aria-hidden />
                    )}
                  </button>
                </VoiceButton>
              </div>
              {isSpeaking(voice) ? <VoiceRow voice={voice} round /> : null}
            </div>
          </div>
        </div>
        {ready === false && !account ? (
          <p className="pmh-nobody" data-testid="no-ai">
            {say.noAi}
            <button type="button" onClick={() => openAgents()}>
              {say.connect}
            </button>
          </p>
        ) : null}
        {account && !online() ? (
          <p className="pmh-nobody" data-testid="no-ai">
            {say.noAccount}
            <button type="button" data-testid="first-sign-in" onClick={() => signIn()}>
              {say.signIn}
            </button>
            <button type="button" onClick={() => openAgents()}>
              {say.ownAi}
            </button>
          </p>
        ) : null}
        {remix ? <Remix film={remix} open={open} /> : null}
        {coming || sum || after ? (
          <p data-testid="mode-how" aria-live="polite" className="pmh-how">
            {coming || sum}
            {after ? (
              <>
                {' '}
                <button
                  type="button"
                  className={`${settingsLink} underline`}
                  disabled={busy}
                  data-testid="next-by-hand"
                  onClick={() => void byHand(after)}
                >
                  {say.byHand}
                </button>
              </>
            ) : null}
          </p>
        ) : null}
        {other && other !== spoken ? (
          <p data-testid="other-language" className="pmh-how" lang={other}>
            {OTHER[other].ask}{' '}
            <button type="button" className={`${settingsLink} underline`} onClick={() => setLanguageChoice(OTHER[other].choice)}>
              {OTHER[other].yes}
            </button>
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="pmh-wrong">
            {error}
          </p>
        ) : null}
        <input
          ref={chooser.clips}
          type="file"
          hidden
          multiple
          accept="video/*,.csv,.srt,.vtt"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])].map((file) => ({ path: file.name, file }));
            event.target.value = '';
            if (files.length) void film(files);
          }}
        />
        <input
          ref={chooser.any}
          type="file"
          hidden
          multiple
          accept={`video/*,image/*,.csv,.srt,.vtt,.zip,.json,${SCRIPTS}`}
          data-testid="home-files"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            if (files.length) add(files);
          }}
        />
        {/* somebody in a clip becomes somebody else: OpenFilm's own tool at a clip on the board, opened there */}
        <input
          ref={chooser.swap}
          type="file"
          hidden
          accept="video/*"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file && FILM.test(file.name)) void blank({ tool: 'recast' }, file);
          }}
        />
        {(['script', 'file'] as const).map((what) => (
          <input
            key={what}
            ref={chooser[what]}
            type="file"
            hidden
            accept={what === 'script' ? SCRIPTS : '.zip,application/zip,.json'}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              bring(file);
            }}
          />
        ))}
      </form>
      <section {...sheets} className={`${cards.starts} ${surface ?? ''}`} data-lines={1} data-alone="" data-testid="home-quick">
        <ToolRail
          rows={[{ id: 'tools', cards: row }]}
          using={[]}
          onPress={({ id }) => !busy && quick[id.slice('story:'.length) as Quick]()}
        />
      </section>
      {opens !== null ? <TakeApart films={films} open={open} first={opens} asks={guest() ? (id) => signIn(OPENS + id) : null} /> : null}
      {version ? (
        <VersionAsk
          Ask={ConfirmDialog}
          version={version.said}
          busy={busy}
          onTake={() => void take(version)}
          onOpen={() => {
            setVersion(null);
            open(version.said.project.id);
          }}
          onAlone={() => {
            setVersion(null);
            bring(version.file, true);
          }}
          onCancel={() => setVersion(null)}
        />
      ) : null}
    </div>
  );
}
