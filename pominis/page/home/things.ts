/**
 * What can stand in the words of a new story as a mark of its own (Idea.tsx), picked in the window of the library (Library.tsx): somebody, a place or a thing
 * (a subject), and a picture, a clip, a sound, music, or how it is to look (a thing). When the story begins each of it goes there: a subject under its name
 * with its picture, whose face the assistant finds as it finds the person's own picture of somebody (plugins/story/hand.mjs `ownFace`), so nobody is drawn
 * again; a thing as a file of the project, which the assistant is told of by what it is (plugins/story/material.mjs). A mark holds where its thing lies and
 * nothing more, so it outlives a reload and signing in.
 */
import { splitPromptReferenceText, type PromptReference } from '../../../apps/desktop/chat/src/components/prompt-editor/index.ts';
import { fromStory, ofStory, withStories } from '../person.ts';
import { laySample } from '../sample.ts';
import { by, tongue } from '../tongue.ts';

export type Kind = 'person' | 'place' | 'object';
export const KINDS: Kind[] = ['person', 'place', 'object'];
export interface Subject {
  id: string;
  name: string;
  kind: Kind;
  about?: string;
  /** `face`: the part of it they are known by (plugins/story/subjects.mjs). */
  pictures: { role: string; url?: string; path?: string; face?: Face }[];
}
export interface Face {
  crop: { x: number; y: number; w: number; h: number };
  stage: { w: number; h: number };
}
export interface Thing {
  id: string;
  name: string;
  /** What a story makes of it. `audio`: how long it is decides whether it is music or a sound. */
  use: 'style' | 'image' | 'video' | 'audio' | 'music' | 'sound';
  /** Where it lies: in OpenFilm's free library, among the person's own files (their Library), in a project as a file they have brought or one that was made there. */
  from: 'style' | 'library' | 'saved' | 'project' | 'made';
  path: string;
  project?: string;
  /** What the free library calls it, for the plan of what one hears. */ find?: string;
  /** Of a style: what a model is told. */ words?: string;
  picture?: string;
}
export const SAY = {
  person: { zh: '角色', en: 'Characters', ja: 'キャラクター', ko: '캐릭터', es: 'Personajes' },
  place: { zh: '地点', en: 'Places', ja: '場所', ko: '장소', es: 'Lugares' },
  object: { zh: '物品', en: 'Objects', ja: '物', ko: '물건', es: 'Objetos' },
  style: { zh: '画风', en: 'Styles', ja: '画風', ko: '화풍', es: 'Estilos' },
  image: { zh: '图片', en: 'Pictures', ja: '画像', ko: '이미지', es: 'Imágenes' },
  video: { zh: '视频', en: 'Clips', ja: '動画', ko: '영상', es: 'Vídeos' },
  music: { zh: '音乐', en: 'Music', ja: '音楽', ko: '음악', es: 'Música' },
  sound: { zh: '音效', en: 'Sounds', ja: '効果音', ko: '효과음', es: 'Sonidos' },
  audio: { zh: '音频', en: 'Audio', ja: '音声', ko: '오디오', es: 'Audio' },
  one: {
    person: { zh: '角色', en: 'Character', ja: 'キャラクター', ko: '캐릭터', es: 'Personaje' },
    place: { zh: '地点', en: 'Place', ja: '場所', ko: '장소', es: 'Lugar' },
    object: { zh: '物品', en: 'Object', ja: '物', ko: '물건', es: 'Objeto' },
    style: { zh: '画风', en: 'Style', ja: '画風', ko: '화풍', es: 'Estilo' },
    image: { zh: '图片', en: 'Picture', ja: '画像', ko: '이미지', es: 'Imagen' },
    video: { zh: '视频', en: 'Clip', ja: '動画', ko: '영상', es: 'Vídeo' },
    music: { zh: '音乐', en: 'Music', ja: '音楽', ko: '음악', es: 'Música' },
    sound: { zh: '音效', en: 'Sound', ja: '効果音', ko: '효과음', es: 'Sonido' },
    audio: { zh: '音频', en: 'Audio', ja: '音声', ko: '오디오', es: 'Audio' },
  },
};

// ---------------------------------------------------------------- the marks

const [SUBJECT, THING] = ['subject:', 'thing:'];
/** Somebody of a name and a few words: they are in this story only, which draws them like everybody else. */
const FRESH = 'new.';
export const freshId = () => FRESH + Math.random().toString(36).slice(2, 10);
export const subjectOf = (one: PromptReference) => one.target?.subject as Subject | undefined;
export const thingOf = (one: PromptReference) => one.target?.thing as Thing | undefined;
export const markId = (one: Subject | Thing) => ('use' in one ? THING : SUBJECT) + one.id;
export const shown = (one: Subject) =>
  one.pictures.find(({ role }) => role === 'face') ?? one.pictures.find(({ role }) => role === 'body') ?? one.pictures[0];
const SIGNS = {
  ...{ person: 'user', place: 'map-pin', object: 'box', style: 'palette' },
  ...{ image: 'image', video: 'video', audio: 'audio', music: 'music', sound: 'waves' },
};
/** A story takes no longer name (plugins/story/hand.mjs). */
export const mark = (one: Subject | Thing): PromptReference => {
  const [kind, src, target] = 'use' in one ? [one.use, one.picture, { thing: one }] : [one.kind, shown(one)?.url, { subject: one }];
  const face = 'use' in one ? undefined : shown(one)?.face;
  return {
    ...{ id: markId(one), kind: 'thing' as const, label: one.name.slice(0, 40), target: { ...target, shows: false } },
    icon: SIGNS[kind],
    /* somebody is known by their face; where it is not known yet, by the left half of the sheet with a face and a whole figure */
    ...(src
      ? { image: { src, ...(face ?? (src.endsWith('&sheet') ? { stage: { w: 32, h: 18 }, crop: { x: 0, y: 0, w: 16, h: 18 } } : {})) } }
      : {}),
  };
};
const WHO = 'pominis.idea.who';
/** Who and what stood in the words when the page was left, by the words that are kept beside it. */
export const whoWas = (): PromptReference[] => {
  try {
    const said = JSON.parse(localStorage.getItem(WHO) ?? '[]');
    return Array.isArray(said) ? said.filter((one) => one?.target?.subject?.name || one?.target?.thing?.name) : [];
  } catch {
    return [];
  }
};
export const keepWho = (who: PromptReference[]) => {
  try {
    localStorage.setItem(WHO, JSON.stringify(who));
  } catch {
    /* until the page is left */
  }
};
/** As one says it: a mark is its name. */
export const said = (text: string, who: PromptReference[]) =>
  splitPromptReferenceText(text)
    .map((part) => (part.kind === 'text' ? part.value : who.find(({ id }) => id === part.id)?.label ?? ''))
    .join('');

// ---------------------------------------------------------------- into the story

const post = async (path: string, body?: unknown) => {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const answer = await res.json().catch(() => ({}));
  if (!res.ok || answer.refused) throw new Error(answer.refused?.message ?? answer.error ?? String(res.status));
  return answer;
};
/** The person's own subjects, and everybody of their stories. */
export const readSubjects = async (): Promise<Subject[]> => {
  const theirs = await fetch('/api/plugins/canvas/characters')
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  return withStories<Subject>(theirs?.characters ?? []);
};
/** One made of a picture, kept among the person's subjects, for this story and every other. Null: it could not be made. */
export const makeSubject = (picture: Blob, { name, kind, about }: { name: string; kind: Kind; about: string }): Promise<Subject | null> =>
  fetch(`/api/plugins/story/subjects?${new URLSearchParams({ name, kind, about })}`, {
    method: 'POST',
    headers: { 'content-type': picture.type },
    body: picture,
  })
    .then((res) => (res.ok ? res.json() : null))
    .then(
      (answer) => answer?.subject ?? null,
      () => null,
    );

const COLON = { zh: '：', en: ': ', ja: '：', ko: ': ', es: ': ' };
const COMMA = { zh: '、', en: ', ', ja: '、', ko: ', ', es: ', ' };
const TOLD = { ...SAY.one, person: SAY.person, place: SAY.place, object: SAY.object, image: SAY.image, video: SAY.video };
const row = (what: keyof typeof TOLD, names: string[]) => `${by(TOLD[what])}${by(COLON)}${names.join(by(COMMA))}`;
const oneLine = (text?: string) =>
  text
    ?.trim()
    .replace(/\s+/g, ' ')
    .replace(/[。.]$/, '') ?? '';
const withWords = (name: string, words: string) =>
  words ? by({ zh: `${name}（${words}）`, en: `${name} (${words})`, ja: `${name}（${words}）` }) : name;

/** A copy of it in the project: where it lies there. */
export async function copied(project: string, { from, path, project: other }: Thing): Promise<string> {
  const at = encodeURIComponent(project);
  if (from === 'made') return (await post(`plugins/canvas/projects/${at}/made/bring`, { project: other, path })).path;
  if (from === 'project') return (await post(`projects/${at}/files/from-project`, { project: other, path })).path;
  return (await post(`projects/${at}/saved/take`, { path: from === 'library' ? `openfilm/${path}` : path })).path;
}
/** Things into the project, and what is said of them. One that is gone meanwhile, or cannot be used, stops it here: nobody begins without what they have picked. */
async function bringThings(project: string, picked: PromptReference[]): Promise<string[]> {
  const things = picked.flatMap((one) => (thingOf(one) ? [{ ...thingOf(one)!, name: one.label }] : []));
  if (!things.length) return [];
  const style = things.findLast(({ use }) => use === 'style');
  const files = things.filter(({ use }) => use !== 'style');
  const lost = (names: string[]) =>
    new Error(
      by({
        zh: `无法使用“${names.join('”“')}”，请移除后重试。`,
        en: `“${names.join('”, “')}” cannot be used. Remove it and try again.`,
        ja: `「${names.join('」「')}」は使用できません。外してからもう一度お試しください。`,
        ko: `“${names.join('”, “')}”을(를) 사용할 수 없습니다. 뺀 뒤 다시 시도하세요.`,
        es: `No se puede usar «${names.join('», «')}». Quítalo e inténtalo de nuevo.`,
      }),
    );
  const there = await Promise.all(files.map((one) => copied(project, one).catch(() => null)));
  if (there.includes(null)) throw lost(files.filter((_, n) => !there[n]).map(({ name }) => name));
  const given = await post(`plugins/story/projects/${encodeURIComponent(project)}/story/given`, {
    ...(style ? { style: { id: style.path, name: style.name, words: style.words } } : {}),
    things: files.map(({ use, name, find }, n) => ({ kind: use, name, path: there[n], ...(find ? { find } : {}) })),
  });
  if (given.lost.length) throw lost(given.lost);
  const named = (kind: string) => given.things.flatMap((one: { kind: string; name: string }) => (one.kind === kind ? [one.name] : []));
  return [
    ...(style ? [row('style', [style.name])] : []),
    ...(['image', 'video', 'music', 'sound'] as const).flatMap((kind) => (named(kind).length ? [row(kind, named(kind))] : [])),
    ...(files.length
      ? [
          by({
            zh: '以上文件已在项目中，请用在合适的场景里。',
            en: 'These files are in the project. Use each where it belongs.',
            ja: '上のファイルはプロジェクトにあります。合う場面で使ってください。',
            ko: '위 파일은 프로젝트에 있습니다. 어울리는 장면에 사용해 주세요.',
            es: 'Estos archivos están en el proyecto. Usa cada uno donde corresponda.',
          }),
        ]
      : []),
  ];
}
/** The pictures of somebody in the project, OpenFilm's own subjects' and those of the stories'. */
const into = (project: string, one: Subject): Promise<Subject> =>
  ofStory(one.id)
    ? fromStory<Subject>(project, one.id)
    : post(`plugins/canvas/projects/${encodeURIComponent(project)}/characters/${encodeURIComponent(one.id)}`);
export const ownPictures = async (project: string, one: Subject) =>
  (await into(project, one)).pictures.flatMap(({ path }) => (path ? [path] : []));
/** Whoever stands in the words comes into the project: their pictures as files, the first of them as their face there. Somebody picked before signing in is another Studio's: here they are found by name. */
async function bringSubjects(project: string, picked: PromptReference[]): Promise<string[]> {
  const subjects = picked.filter(subjectOf);
  if (!subjects.length) return [];
  let all = await readSubjects();
  const found = (one: PromptReference) => {
    const { id, name, kind } = subjectOf(one)!;
    if (id.startsWith(FRESH)) return undefined;
    return all.find((other) => other.id === id) ?? all.find((other) => other.name === name && other.kind === kind);
  };
  /* picked before signing in, out of the example: in a Studio that wakes for the first time it is laid only now */
  if (subjects.some((one) => ofStory(subjectOf(one)!.id) && !found(one))) {
    await laySample(tongue());
    all = await readSubjects();
  }
  const at = encodeURIComponent(project);
  const names = new Set<string>();
  const told: Record<Kind, string[]> = { person: [], place: [], object: [] };
  let seen = false;
  for (const one of subjects) {
    const { kind, about } = subjectOf(one)!;
    const mine = found(one);
    let name = one.label;
    for (let n = 2; names.has(name); n += 1) name = `${one.label} ${n}`; // two who are called alike
    names.add(name);
    const { pictures = [] }: Partial<Subject> = mine ? await into(project, mine) : {};
    const files = pictures.flatMap(({ role, path }) => (path ? [{ role, path }] : []));
    const face = ['face', 'turnaround', 'body'].map((role) => files.find((file) => file.role === role)).find(Boolean) ?? files[0];
    if (face)
      await post(`plugins/story/projects/${at}/story/face`, {
        ...{ name, path: face.path, sheet: kind === 'person' && face.role === 'turnaround' },
      });
    seen ||= Boolean(face);
    told[kind].push(withWords(name, oneLine(about)));
  }
  return [
    ...KINDS.filter((kind) => told[kind].length).map((kind) => row(kind, told[kind])),
    by({
      zh: `名称保持不变${seen ? '，使用已有图片' : ''}。`,
      en: `Keep these names${seen ? ' and use the pictures they have' : ''}.`,
      ja: `名前はそのまま${seen ? '、用意した画像を使ってください' : 'にしてください'}。`,
      ko: `이름은 그대로 두고${seen ? ' 준비된 그림을 사용해 주세요' : ' 써 주세요'}.`,
      es: `Conserva estos nombres${seen ? ' y usa las imágenes que ya tienen' : ''}.`,
    }),
  ];
}
/**
 * Everything that was picked comes into the project, before its assistant begins. What it answers is said after the idea, to be read by both: who and where,
 * and what lies there; empty: nothing stands in the words.
 */
export async function bringThem(project: string, text: string, who: PromptReference[]): Promise<string> {
  const ids = new Set(splitPromptReferenceText(text).flatMap((part) => (part.kind === 'reference' ? [part.id] : [])));
  const picked = who.filter(({ id }) => ids.has(id));
  const rows = [...(await bringSubjects(project, picked)), ...(await bringThings(project, picked))];
  return rows.length ? `\n\n${rows.join('\n')}` : '';
}
