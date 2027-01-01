/**
 * The window of the library over the first page: "@" in the box opens it, and the button beside the "+" (Idea.tsx). Everything OpenFilm's Library has, read
 * where it lies and drawn with its own rows and cards (components/library): characters, places and objects, the free material by its groups, what somebody
 * has brought, what was made for them, what they have marked. A press picks one, it stands in the words at once as a mark (things.ts), a second one takes it
 * out again; Enter in the search takes the first and closes. What only the cut can use is there to be marked for it, and says so.
 */
import * as React from 'react';
import {
  AudioLines,
  Box,
  Check,
  ChevronLeft,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  ListFilter,
  MapPin,
  Palette,
  Pause,
  Play,
  Plus,
  Star,
  Upload,
  UserRound,
} from 'lucide-react';
import { addPluginWords, currentLanguage, useLanguage, useT } from '../../../packages/openfilm/studio/ui/src/i18n/index.ts';
import type { ContextMenuEntry } from '../../../packages/openfilm/studio/ui/src/components/ContextMenu.tsx';
import { LargeDialog } from '../../../packages/openfilm/studio/ui/src/components/LargeDialog.tsx';
import { SidePageMenuButton, SidePageSearch } from '../../../packages/openfilm/studio/ui/src/components/SidePage.tsx';
import { SettingsField, SettingsSegmented } from '../../../packages/openfilm/studio/ui/src/components/settings/ui.tsx';
import {
  MusicCard,
  SoundRow,
  usePlayer,
  type Playable,
  type Player,
} from '../../../packages/openfilm/studio/ui/src/components/library/AudioList.tsx';
import { CategoryIcon } from '../../../packages/openfilm/studio/ui/src/components/library/icons.tsx';
import { Card } from '../../../packages/openfilm/studio/ui/src/components/library/LibraryDrawer.tsx';
import {
  coverLook,
  isClipMotion,
  isLibraryItemReady,
  libraryUrl,
  mayNeedFetch,
  nameOf,
  posterUrl,
  prepareLibraryItem,
  soundLook,
  toggleFavorite,
  useLibraryFavorites,
  useLibraryIndex,
  type LibraryIndex,
  type LibraryItem,
} from '../../../packages/openfilm/studio/ui/src/lib/library.ts';
import {
  importIntoSaved,
  savedSources,
  starSaved,
  useSavedListing,
  useStarredSaved,
} from '../../../packages/openfilm/studio/ui/src/lib/saved.ts';
import { useLibraryPlaces } from '../../../packages/openfilm/studio/ui/src/lib/library-places.ts';
import type { PromptReference } from '../../../apps/desktop/chat/src/components/prompt-editor/index.ts';
import { STYLES, STYLE_GROUPS } from '../../../plugins/canvas/src/lib/canvas-library.ts';
import type { Kept } from '../kept.ts';
import { ofStory } from '../person.ts';
import { by } from '../tongue.ts';
import {
  KINDS,
  SAY as NAMES,
  freshId,
  makeSubject,
  markId,
  readSubjects,
  shown,
  subjectOf,
  type Face,
  type Kind,
  type Subject,
  type Thing,
} from './things.ts';
import './library.css';

const SAY = {
  window: { zh: '资产', en: 'Assets', ja: 'アセット', ko: '에셋', es: 'Recursos' },
  search: { zh: '搜索', en: 'Search', ja: '検索', ko: '검색', es: 'Buscar' },
  close: { zh: '关闭', en: 'Close', ja: '閉じる', ko: '닫기', es: 'Cerrar' },
  done: { zh: '完成', en: 'Done', ja: '完了', ko: '완료', es: 'Listo' },
  picked: { zh: '已选 {n} 项', en: '{n} selected', ja: '{n} 件を選択中', ko: '{n}개 선택됨', es: '{n} seleccionados' },
  all: { zh: '全部', en: 'All', ja: 'すべて', ko: '전체', es: 'Todo' },
  filter: { zh: '筛选', en: 'Filter', ja: '絞り込み', ko: '필터', es: 'Filtrar' },
  project: { zh: '项目', en: 'Project', ja: 'プロジェクト', ko: '프로젝트', es: 'Proyecto' },
  own: { zh: '自己创建', en: 'Created by me', ja: '自分で作成', ko: '직접 만듦', es: 'Creados por mí' },
  length: { zh: '时长', en: 'Length', ja: '長さ', ko: '길이', es: 'Duración' },
  lengths: [
    { zh: '30 秒以内', en: 'Under 30 seconds', ja: '30 秒未満', ko: '30초 미만', es: 'Menos de 30 segundos' },
    { zh: '30 秒至 2 分钟', en: '30 seconds to 2 minutes', ja: '30 秒～2 分', ko: '30초~2분', es: 'De 30 segundos a 2 minutos' },
    { zh: '2 分钟以上', en: 'Over 2 minutes', ja: '2 分以上', ko: '2분 이상', es: 'Más de 2 minutos' },
  ],
  footage: { zh: '图片和视频', en: 'Photos & clips', ja: '画像と動画', ko: '이미지와 영상', es: 'Imágenes y vídeos' },
  cut: { zh: '用于剪辑', en: 'For editing', ja: '編集用', ko: '편집용', es: 'Para la edición' },
  cutHow: {
    zh: '收藏后，可在剪辑的素材面板中使用。',
    en: 'Add to favorites to use it in the assets of the cut.',
    ja: 'お気に入りに追加すると、編集の素材パネルで使えます。',
    ko: '즐겨찾기에 추가하면 편집의 소재 패널에서 사용할 수 있습니다.',
    es: 'Añádelo a favoritos para usarlo en los recursos de la edición.',
  },
  fresh: {
    all: { zh: '新建', en: 'New', ja: '新規', ko: '새로 만들기', es: 'Nuevo' },
    person: { zh: '新建角色', en: 'New character', ja: '新規キャラクター', ko: '새 캐릭터', es: 'Nuevo personaje' },
    place: { zh: '新建地点', en: 'New place', ja: '新規の場所', ko: '새 장소', es: 'Nuevo lugar' },
    object: { zh: '新建物品', en: 'New object', ja: '新規の物', ko: '새 물건', es: 'Nuevo objeto' },
  },
  upload: { zh: '上传文件', en: 'Upload', ja: 'アップロード', ko: '업로드', es: 'Subir' },
  uploading: { zh: '正在上传…', en: 'Uploading…', ja: 'アップロード中…', ko: '업로드 중…', es: 'Subiendo…' },
  picture: { zh: '添加图片', en: 'Add a picture', ja: '画像を追加', ko: '이미지 추가', es: 'Añadir imagen' },
  name: { zh: '名称', en: 'Name', ja: '名前', ko: '이름', es: 'Nombre' },
  kind: { zh: '类型', en: 'Type', ja: '種類', ko: '유형', es: 'Tipo' },
  about: {
    zh: '描述外貌、年龄、服装',
    en: 'Looks, age, clothes',
    ja: '外見、年齢、服装',
    ko: '외모, 나이, 옷차림',
    es: 'Aspecto, edad, ropa',
  },
  aboutPlace: {
    zh: '描述环境、光线、时间',
    en: 'Setting, light, time of day',
    ja: '環境、光、時間帯',
    ko: '환경, 빛, 시간대',
    es: 'Entorno, luz, hora',
  },
  aboutObject: {
    zh: '描述外观、材质、颜色',
    en: 'Shape, material, colour',
    ja: '形、素材、色',
    ko: '모양, 소재, 색',
    es: 'Forma, material, color',
  },
  create: { zh: '创建', en: 'Create', ja: '作成', ko: '만들기', es: 'Crear' },
  back: { zh: '返回', en: 'Back', ja: '戻る', ko: '뒤로', es: 'Volver' },
  failed: {
    zh: '创建失败，请重试。',
    en: 'It could not be created. Try again.',
    ja: '作成できませんでした。もう一度お試しください。',
    ko: '만들지 못했습니다. 다시 시도하세요.',
    es: 'No se pudo crear. Inténtalo de nuevo.',
  },
  notUp: {
    zh: '上传失败，请重试。',
    en: 'The upload failed. Try again.',
    ja: 'アップロードできませんでした。もう一度お試しください。',
    ko: '업로드하지 못했습니다. 다시 시도하세요.',
    es: 'No se pudo subir. Inténtalo de nuevo.',
  },
  add: { zh: '添加 {name}', en: 'Add {name}', ja: '{name} を追加', ko: '{name} 추가', es: 'Añadir {name}' },
  remove: { zh: '移除 {name}', en: 'Remove {name}', ja: '{name} を外す', ko: '{name} 빼기', es: 'Quitar {name}' },
  star: { zh: '收藏', en: 'Add to favorites', ja: 'お気に入りに追加', ko: '즐겨찾기에 추가', es: 'Añadir a favoritos' },
  unstar: { zh: '取消收藏', en: 'Remove from favorites', ja: 'お気に入りから外す', ko: '즐겨찾기에서 빼기', es: 'Quitar de favoritos' },
  play: { zh: '播放', en: 'Play', ja: '再生', ko: '재생', es: 'Reproducir' },
  pause: { zh: '暂停', en: 'Pause', ja: '一時停止', ko: '일시정지', es: 'Pausar' },
  none: {
    zh: '未找到“{q}”。',
    en: 'Nothing found for “{q}”.',
    ja: '「{q}」は見つかりませんでした。',
    ko: '“{q}”을(를) 찾을 수 없습니다.',
    es: 'No hay resultados para «{q}».',
  },
  nothing: {
    zh: '没有符合条件的内容。',
    en: 'Nothing matches.',
    ja: '該当するものはありません。',
    ko: '조건에 맞는 항목이 없습니다.',
    es: 'No hay nada que coincida.',
  },
  away: {
    zh: '免费素材暂时无法加载。',
    en: 'The free assets cannot be loaded at the moment.',
    ja: '無料素材を読み込めませんでした。',
    ko: '무료 소재를 불러올 수 없습니다.',
    es: 'Ahora mismo no se pueden cargar los recursos gratuitos.',
  },
  signIn: { zh: '登录', en: 'Sign in', ja: 'サインイン', ko: '로그인', es: 'Iniciar sesión' },
  start: { zh: '开始创作', en: 'Start creating', ja: '制作を始める', ko: '제작 시작', es: 'Empezar a crear' },
  browse: { zh: '浏览免费素材', en: 'Browse free assets', ja: '無料素材を見る', ko: '무료 소재 보기', es: 'Ver recursos gratuitos' },
};
/** The places at the top, and what would stand in each. */
const TABS = {
  who: {
    name: { zh: '角色和地点', en: 'Characters and places', ja: 'キャラクターと場所', ko: '캐릭터와 장소', es: 'Personajes y lugares' },
    empty: {
      zh: '角色、地点和物品会显示在这里。',
      en: 'Characters, places and objects appear here.',
      ja: 'キャラクター、場所、物がここに表示されます。',
      ko: '캐릭터, 장소, 물건이 여기에 표시됩니다.',
      es: 'Aquí aparecen los personajes, lugares y objetos.',
    },
  },
  free: {
    name: { zh: '免费素材', en: 'Free assets', ja: '無料素材', ko: '무료 소재', es: 'Recursos gratuitos' },
    empty: { zh: '正在加载…', en: 'Loading…', ja: '読み込み中…', ko: '불러오는 중…', es: 'Cargando…' },
  },
  mine: {
    name: { zh: '上传', en: 'Uploads', ja: 'アップロード', ko: '업로드', es: 'Subidos' },
    empty: {
      zh: '上传的图片、视频和音频会显示在这里。',
      en: 'Pictures, clips and audio you upload appear here.',
      ja: 'アップロードした画像、動画、音声がここに表示されます。',
      ko: '업로드한 이미지, 영상, 오디오가 여기에 표시됩니다.',
      es: 'Aquí aparecen las imágenes, vídeos y audios que subas.',
    },
  },
  made: {
    name: { zh: '生成', en: 'Generated', ja: '生成', ko: '생성', es: 'Generados' },
    empty: {
      zh: '生成的图片、视频、配音和音乐会显示在这里。',
      en: 'Pictures, clips, voices and music you generate appear here.',
      ja: '生成した画像、動画、音声、音楽がここに表示されます。',
      ko: '생성한 이미지, 영상, 음성, 음악이 여기에 표시됩니다.',
      es: 'Aquí aparecen las imágenes, vídeos, voces y música que generes.',
    },
  },
  kept: {
    name: { zh: '收藏', en: 'Favorites', ja: 'お気に入り', ko: '즐겨찾기', es: 'Favoritos' },
    empty: {
      zh: '收藏的素材会显示在这里。',
      en: 'Assets you add to favorites appear here.',
      ja: 'お気に入りの素材がここに表示されます。',
      ko: '즐겨찾기한 소재가 여기에 표시됩니다.',
      es: 'Aquí aparecen los recursos que añadas a favoritos.',
    },
  },
};
type Tab = keyof typeof TABS;
const ORDER = Object.keys(TABS) as Tab[];
/** The free material: what a new story can use, then what the cut can. */
const [STORY, CUT] = [
  ['style', 'media', 'music', 'sound'],
  ['sticker', 'text', 'template', 'filter', 'effect', 'transition'],
];
const SIGNS: Record<string, React.ReactNode> = {
  all: <LayoutGrid size={17} strokeWidth={1.7} aria-hidden />,
  person: <UserRound size={17} strokeWidth={1.7} aria-hidden />,
  place: <MapPin size={17} strokeWidth={1.7} aria-hidden />,
  object: <Box size={17} strokeWidth={1.7} aria-hidden />,
  style: <Palette size={17} strokeWidth={1.7} aria-hidden />,
  image: <ImageIcon size={17} strokeWidth={1.7} aria-hidden />,
  video: <Film size={17} strokeWidth={1.7} aria-hidden />,
  audio: <AudioLines size={17} strokeWidth={1.7} aria-hidden />,
};
const PAGE = 30; // cards drawn at first, and more each time one comes near the end

/** One card. `pick`: what stands in the words when it is pressed; null: only the cut can use it. */
interface Entry {
  key: string;
  name: string;
  kind: string;
  /** Its group within its kind. */ group?: string;
  pick: Subject | Thing | null;
  picture?: string;
  face?: Face;
  /** A clip plays under the mouse, a sound at a press. */ plays?: string;
  item?: LibraryItem;
  about?: string;
  /** The project it is of. */ of?: { id: string; name: string };
  star?: { on: boolean; set(on: boolean): void };
  found: string;
}
const lower = (...words: (string | undefined)[]) => words.filter(Boolean).join('\n').toLowerCase();
const matches = (words: string[]) => (one: Entry) => words.every((word) => one.found.includes(word));

// ---------------------------------------------------------------- what there is

interface Brought {
  project: string;
  story: string;
  path: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
}
interface Made {
  path: string;
  make: 'image' | 'video' | 'sfx' | 'music' | 'tts';
  prompt?: string;
  project?: string;
  projectName?: string;
}
interface Project {
  id: string;
  name: string;
  example?: boolean;
  missing?: boolean;
}
const ask = <T,>(path: string, none: T): Promise<T> =>
  fetch(`/api/${path}`)
    .then((res) => (res.ok ? res.json() : none))
    .catch(() => none);
/** Read once for the page, and again each time the window opens: what was read before stands there meanwhile. */
const kept: { subjects: Subject[] | null; projects: Project[]; brought: Brought[] | null; made: Made[] | null; words: string } = {
  ...{ subjects: null, projects: [], brought: null, made: null, words: '' },
};
const hears = new Set<() => void>();
const put = (more: Partial<typeof kept>) => {
  Object.assign(kept, more);
  hears.forEach((hear) => hear());
};
/** The characters and places are read before anybody asks for them: they are what the window opens with. */
export const readAhead = async () => {
  void named();
  const [subjects, projects] = await Promise.all([readSubjects(), readProjects()]);
  put({ subjects, projects });
};
/** The names of the styles are the canvas's own words, which its plugin brings only with a project. */
const WORDS = import.meta.glob<object>('../../../plugins/canvas/i18n/*.json', { import: 'default' });
let asked = '';
async function named() {
  const now = currentLanguage();
  if (asked === now) return;
  asked = now;
  const mine = Object.keys(WORDS).filter((path) => [now, 'en'].some((one) => path.endsWith(`/${one}.json`)));
  addPluginWords('canvas', Object.fromEntries(await Promise.all(mine.map(async (path) => [path, await WORDS[path]()] as const))));
  put({ words: now });
}
const readProjects = async () => {
  const { projects } = await ask<{ projects: Project[] }>('projects', { projects: [] });
  return projects.filter((one) => !one.missing);
};
async function readRest() {
  const own = await readProjects();
  const first = own.find((one) => !one.example) ?? own[0];
  await Promise.all([
    ask<{ files: Brought[] }>('plugins/story/brought', { files: [] }).then(({ files }) => put({ brought: files })),
    (first
      ? ask<{ made: Made[] }>(`plugins/canvas/projects/${encodeURIComponent(first.id)}/made?all=1`, { made: [] })
      : Promise.resolve({ made: [] as Made[] })
    ).then(({ made }) => {
      const example = new Set(own.filter((one) => one.example).map(({ id }) => id));
      put({
        made: made
          .map((one) => (one.project ? one : { ...one, project: first!.id, projectName: first!.name }))
          .filter(({ project }) => !example.has(project!)),
      });
    }),
  ]);
}
const still = (project: string, path: string, video: boolean) =>
  `/api/projects/${encodeURIComponent(project)}/media?what=${video ? 'poster' : 'frame&ms=0&w=320'}&path=${encodeURIComponent(path)}`;
const bare = (name: string) => name.replace(/\.\w{2,4}$/, '');

/** The free library's things, once for each list of it that is read. */
const listed = new WeakMap<LibraryIndex, { lang: string; all: Map<string, Entry[]> }>();
function freeOf(index: LibraryIndex | null, lang: Parameters<typeof nameOf>[1]): Map<string, Entry[]> {
  const had = index && listed.get(index);
  if (had?.lang === lang) return had.all;
  const all = new Map<string, Entry[]>([...STORY, ...CUT].map((kind) => [kind, []]));
  if (!index) return all;
  const section = new Map<string, string>(); // a pack's parts are its groups, else it is one itself
  for (const pack of index.packs ?? [])
    for (const part of pack.sections ?? []) for (const id of part.items) section.set(id, `${pack.group}#${part.id}`);
  for (const item of index.items) {
    const list = all.get(item.cat);
    if (!list || isClipMotion(item) || item.kind === 'textmotion' || (item.cat === 'text' && item.id === 'text/text')) continue;
    const name = nameOf(item.name, lang);
    const use = item.cat === 'music' || item.cat === 'sound' ? item.cat : item.media ?? null;
    const picture =
      use === 'music' && item.cover
        ? libraryUrl(item.cover)
        : use === 'music' || use === 'sound' || use === 'audio'
        ? undefined
        : posterUrl(item);
    list.push({
      ...{ key: item.id, name, kind: item.cat, group: section.get(item.id) ?? item.group, item, picture },
      ...(use === 'video' || use === 'audio' ? { plays: libraryUrl(item.id) } : {}),
      pick: use
        ? {
            id: item.id,
            name,
            use,
            from: 'library',
            path: item.id,
            ...(picture ? { picture } : {}),
            ...(item.cid ? { find: item.cid } : {}),
          }
        : null,
      found: lower(...Object.values(item.name), ...(item.tags ?? [])),
    });
  }
  listed.set(index, { lang, all });
  return all;
}
/** The groups of a kind in the order the library has them, each with its name. */
function groupsOf(
  index: LibraryIndex | null,
  kind: string,
  entries: Entry[],
  lang: Parameters<typeof nameOf>[1],
): { id: string; name: string }[] {
  const has = new Set(entries.map(({ group }) => group));
  const packs = (index?.groups[kind as LibraryItem['cat'] as keyof LibraryIndex['groups']] ?? []).flatMap(({ id, name }) => {
    const parts = index?.packs?.find((one) => one.group === id)?.sections ?? [];
    return [...parts.map((part) => ({ id: `${id}#${part.id}`, name: nameOf(part.name, lang) })), { id, name: nameOf(name, lang) }];
  });
  return packs.filter(({ id }) => has.has(id));
}

/** Everything of the window. `late`: what is not seen first is read once the window stands. `wants`: somebody looks at the free library or searches, so its list may be read (../library.ts). */
function useAll(late: boolean, marks: PromptReference[], wants: boolean) {
  const t = useT();
  const lang = useLanguage();
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    hears.add(draw);
    void readAhead();
    return () => void hears.delete(draw);
  }, []);
  React.useEffect(() => {
    if (late) void readRest();
  }, [late]);
  /* a face is looked for the first time somebody is asked for (plugins/story/subjects.mjs) */
  const tries = React.useRef(0);
  React.useEffect(() => {
    if (tries.current > 3 || !kept.subjects?.some((one) => ofStory(one.id) && one.kind === 'person' && !shown(one)?.face)) return;
    const again = setTimeout(() => ((tries.current += 1), void readAhead()), 1500);
    return () => clearTimeout(again);
  }, [kept.subjects]);
  const saved = useSavedListing(late, false, { view: 'all' });
  const stars = useStarredSaved();
  const liked = useLibraryFavorites();
  const index = useLibraryIndex((wants ? false : null) as never);
  const { subjects, projects, brought, made } = kept;
  /* those of a few words stand in the words of the story and nowhere else (things.ts) */
  const fresh = marks.flatMap((one) => (subjectOf(one)?.id.startsWith('new.') ? [subjectOf(one)!] : []));
  const storyOf = ({ id }: Subject) => (ofStory(id) ? id.split('.')[1] : '');
  /* what somebody has made themselves stands first, the example last */
  const whose = (one: Subject) =>
    !storyOf(one) ? '' : projects.some(({ id, example }) => example && id === storyOf(one)) ? 'example' : 'story';
  const who = React.useMemo(
    () =>
      subjects &&
      [...fresh, ...['', 'story', 'example'].flatMap((from) => subjects.filter((one) => whose(one) === from))].map((one): Entry => {
        const id = storyOf(one);
        const name = projects.find((project) => project.id === id)?.name;
        return {
          ...{ key: one.id, name: one.name, kind: one.kind, pick: one, picture: shown(one)?.url, face: shown(one)?.face, about: one.about },
          of: id ? { id, name: name ?? '' } : { id: '', name: by(SAY.own) },
          found: lower(one.name, one.about, name),
        };
      }),
    [subjects, projects, fresh.map(({ id }) => id).join()],
  );
  const free = React.useMemo(() => {
    const all = new Map(freeOf(index, lang));
    all.set(
      'style',
      STYLES.map(({ id, group, words }): Entry => {
        const name = t(`plugin.canvas.canvas.styles.names.${id}`);
        const picture = PICTURES[id];
        return {
          ...{ key: id, name, kind: 'style', group, about: words, picture, found: lower(name, words) },
          pick: { id: `style.${id}`, name, use: 'style', from: 'style', path: id, words, picture },
        };
      }),
    );
    return all;
  }, [index, lang, t, kept.words]);
  const mine = React.useMemo(() => {
    if (!saved.ready && !saved.files.length && !brought) return null;
    const own = saved.files
      .filter(({ kind }) => /^(image|video|audio)$/.test(kind))
      .map((file): Entry => {
        const use = file.kind as 'image';
        const v = Math.round(file.mtimeMs);
        const picture =
          file.kind === 'image'
            ? `/api/saved/media?what=frame&path=${encodeURIComponent(file.path)}&ms=0&w=320&v=${v}`
            : file.kind === 'video'
            ? savedSources.poster?.(file)
            : undefined;
        return {
          ...{ key: file.path, name: bare(file.name), kind: file.kind, picture, found: lower(file.name) },
          ...(file.kind === 'image' ? {} : { plays: savedSources.file(file) }),
          pick: { id: file.path, name: bare(file.name), use, from: 'saved', path: file.path, picture },
          star: { on: stars.has(file.path), set: (on) => void starSaved(file.path, on) },
        };
      });
    const there = (brought ?? []).map(({ project, story, path, name, kind }): Entry => {
      const picture = kind === 'audio' ? undefined : still(project, path, kind === 'video');
      return {
        ...{ key: `${project}/${path}`, name: bare(name), kind, picture, of: { id: project, name: story }, found: lower(name, story) },
        ...(kind === 'image'
          ? {}
          : { plays: `/api/plugins/story/projects/${encodeURIComponent(project)}/brought?path=${encodeURIComponent(path)}` }),
        pick: { id: `${project}/${path}`, name: bare(name), use: kind, from: 'project', project, path, picture },
      };
    });
    return [...own, ...there];
  }, [saved, brought, stars]);
  /* a picture that is somebody's face in a story is called by their name, not by what the painter was told */
  const called = new Map(
    (subjects ?? []).map((one) => [`${storyOf(one)}/${new URL(shown(one)?.url ?? '', location.href).searchParams.get('path')}`, one.name]),
  );
  const generated = React.useMemo(
    () =>
      made &&
      made.map(({ project, projectName = '', path, make, prompt }): Entry => {
        const kind = make === 'image' || make === 'video' ? make : 'audio';
        const name = called.get(`${project}/${path}`) ?? (prompt?.slice(0, 80) || bare(path.split('/').pop()!));
        const picture = kind === 'audio' ? undefined : still(project!, path, kind === 'video');
        return {
          ...{
            key: `${project}/${path}`,
            name,
            kind,
            picture,
            of: { id: project!, name: projectName },
            found: lower(name, prompt, projectName),
          },
          ...(kind === 'image'
            ? {}
            : {
                plays: `/api/plugins/canvas/projects/${encodeURIComponent(project!)}/made/file?project=${encodeURIComponent(
                  project!,
                )}&path=${encodeURIComponent(path)}`,
              }),
          pick: {
            ...{ id: `made/${project}/${path}`, name, from: 'made', project, path, picture },
            use: make === 'sfx' || make === 'tts' ? 'sound' : make,
          } as Thing,
        };
      }),
    [made, subjects],
  );
  const favorites = React.useMemo(() => {
    const of = new Set(liked);
    const things = [...free.values()].flat().filter(({ item }) => item && of.has(item.id));
    const simple = (one: Entry): Entry => ({
      ...{ ...one, group: undefined },
      kind: one.pick
        ? { style: 'image', music: 'audio', sound: 'audio' }[(one.pick as Thing).use as 'music'] ?? (one.pick as Thing).use
        : 'cut',
    });
    return [...(mine ?? []).filter(({ star }) => star?.on), ...things.map(simple)];
  }, [liked, free, mine]);
  return { index, lang, all: { who, free, mine, made: generated, kept: favorites } };
}
/** Each style's picture, one scene in every style (plugins/canvas/src/components/styles). */
const PICTURES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../../plugins/canvas/src/components/styles/*.webp', { eager: true, import: 'default' })).map(
    ([path, url]) => [
      path
        .split('/')
        .pop()!
        .replace(/\.webp$/, ''),
      url,
    ],
  ),
);

// ---------------------------------------------------------------- the window

export interface Opening {
  /** Opened by an "@" that was typed: it stands in the words if nobody is picked. */ typed: boolean;
}
/** `marks`: what stands in the words; `onClose`: `left`, what was typed and picked nothing. */
export function Library({
  typed,
  marks,
  guest,
  onPick,
  onRemove,
  onClose,
  onGuest,
}: Opening & {
  marks: PromptReference[];
  /** Nobody is signed in: they sign in first, and come back to what they had picked. */ guest: boolean;
  onPick(one: Subject | Thing): void;
  onRemove(id: string): void;
  onClose(left: string): void;
  /** What a guest gives, files or somebody of a picture: kept while they sign in. */
  onGuest(mine: NonNullable<Kept['mine']>): void;
}) {
  const [late, setLate] = React.useState(false);
  React.useEffect(() => {
    const soon = setTimeout(() => setLate(true), 60);
    return () => clearTimeout(soon);
  }, []);
  const t = useT();
  const [tab, setTab] = React.useState<Tab>('who');
  const [query, setQuery] = React.useState('');
  const { index, lang, all } = useAll(late, marks, tab === 'free' || Boolean(query.trim()));
  const [kind, setKind] = React.useState<Partial<Record<Tab, string>>>({ free: 'style' });
  const [group, setGroup] = React.useState('');
  const [only, setOnly] = React.useState<{ of?: string; length?: number }>({});
  const [making, setMaking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [wrong, setWrong] = React.useState('');
  const { folders } = useLibraryPlaces();
  const search = React.useRef<HTMLInputElement>(null);
  const files = React.useRef<HTMLInputElement>(null);
  const body = React.useRef<HTMLDivElement>(null);
  const player = usePlayer<Playable>(() => {});
  const [has] = React.useState(() => new Set(marks.map(({ id }) => id)));
  /* the letters that follow the "@" are typed here from the first one on */
  React.useLayoutEffect(() => search.current?.focus({ preventScroll: true }), []);
  const on = new Set(marks.map(({ id }) => id));
  const fresh = marks.filter(({ id }) => !has.has(id));

  const slow = React.useDeferredValue(query);
  const words = slow.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const flat = (of: Tab): Entry[] | null => (of === 'free' ? [...all.free.values()].flat() : all[of]);
  const found = React.useMemo(() => {
    if (!words.length) return null;
    return Object.fromEntries(ORDER.map((one) => [one, (flat(one) ?? []).filter(matches(words))])) as Record<Tab, Entry[]>;
  }, [slow, all.who, all.free, all.mine, all.made, all.kept]);
  const counted = (of: string) => found!.free.reduce((sum, one) => sum + Number(one.kind === of), 0);
  /* while something is searched for, the free material shows the kind that has it */
  const chosen = kind[tab] ?? 'all';
  const now = tab === 'free' && found && !counted(chosen) ? [...STORY, ...CUT].find(counted) ?? chosen : chosen;
  const base = found ? found[tab] : tab === 'free' ? all.free.get(now) ?? [] : all[tab];
  const ofKind = base && (now === 'all' ? base : base.filter((one) => one.kind === now));
  const groups = React.useMemo(
    () =>
      tab !== 'free'
        ? []
        : now === 'style'
        ? STYLE_GROUPS.map((id) => ({ id, name: t(`plugin.canvas.canvas.library.groups.${id}`) }))
        : groupsOf(index, now, all.free.get(now) ?? [], lang),
    [tab, now, index, all.free, lang, t, kept.words],
  );
  const inGroup = group && !found && groups.some(({ id }) => id === group) ? group : '';
  const LIMITS = [30_000, 120_000];
  const long = (ms: number) => LIMITS.filter((limit) => ms >= limit).length;
  const list =
    ofKind &&
    ofKind.filter(
      (one) =>
        (!inGroup || one.group === inGroup) &&
        (only.of === undefined || one.of?.id === only.of) &&
        (only.length === undefined || long(one.item?.durationMs ?? 0) === only.length),
    );
  const cut = tab === 'free' && CUT.includes(now);
  const waits = tab === 'free' && !found && !all.free.get(now)?.length; // the library's list is on its way

  const go = (to: Tab) => {
    setTab(to);
    setGroup('');
    setOnly({});
    setWrong('');
    body.current?.scrollTo({ top: 0 });
  };
  const choose = (to: string) => {
    setKind((was) => ({ ...was, [tab]: to }));
    setGroup('');
    setOnly((was) => ({ of: was.of }));
    body.current?.scrollTo({ top: 0 });
  };
  const close = () => onClose(typed && !fresh.length ? `@${query}` : '');
  const toggle = (one: Entry) => {
    if (!one.pick) return one.item && toggleFavorite(one.item.id);
    const id = markId(one.pick);
    if (on.has(id)) return onRemove(id);
    onPick(one.pick);
    /* it is fetched while the rest is written */
    if (!guest && one.item && mayNeedFetch(one.item)) void prepareLibraryItem(one.item.id);
  };
  const first = () => {
    const one = list?.find((entry) => entry.pick);
    if (query.trim() ? one : !fresh.length && one) {
      if (!on.has(markId(one!.pick!))) toggle(one!);
      onClose('');
    } else if (!query.trim()) onClose('');
    else if (found) go(ORDER.find((entry) => found[entry].length) ?? tab);
  };
  const upload = async (given: File[]) => {
    if (!given.length) return;
    if (guest) return onGuest({ files: given });
    setBusy(true);
    setWrong('');
    const landed = await importIntoSaved(given, folders[0]?.path ?? 'saved', () => {}, by(SAY.notUp)).catch(() => null);
    setBusy(false);
    if (!landed) return setWrong(by(SAY.notUp));
    landed.forEach((path, n) => onPick(uploaded(path, given[n])));
  };

  const count = (n: number) => (n > 999 ? '999+' : String(n));
  const line = (id: string, sign: React.ReactNode, name: string, extra?: number) => (
    <button
      key={id}
      type="button"
      className="pml-line"
      data-none={extra === 0 || undefined}
      aria-current={now === id ? 'true' : undefined}
      onClick={() => choose(id)}
    >
      {sign}
      <span>{name}</span>
      {extra ? <small>{count(extra)}</small> : null}
    </button>
  );
  const kinds =
    tab === 'who'
      ? KINDS.map((one) => [one, by(NAMES[one])] as const)
      : ([
          ['image', by(NAMES.image)],
          ['video', by(NAMES.video)],
          ['audio', by(NAMES.audio)],
          ...(tab === 'kept' && all.kept.some((one) => one.kind === 'cut') ? [['cut', by(SAY.cut)] as const] : []),
        ] as const);
  const freeName = (id: string) => (id === 'style' ? by(NAMES.style) : id === 'media' ? by(SAY.footage) : t(`assetDrawer.cat_${id}`));
  const freeLines = (ids: string[]) =>
    ids.map((id) => (
      <React.Fragment key={id}>
        {line(id, SIGNS[id] ?? <CategoryIcon id={id} on={false} size={17} />, freeName(id), found ? counted(id) : undefined)}
        {id === now && !found && groups.length > 1 ? (
          <div className="pml-groups">
            {[{ id: '', name: by(SAY.all) }, ...groups].map((one) => (
              <button key={one.id} type="button" aria-current={inGroup === one.id ? 'true' : undefined} onClick={() => setGroup(one.id)}>
                {one.name}
              </button>
            ))}
          </div>
        ) : null}
      </React.Fragment>
    ));

  /* what the list can be narrowed by: whose story it is of, or how long it is */
  const stories = [...new Map((ofKind ?? []).flatMap((one) => (one.of ? [[one.of.id, one.of.name] as const] : [])))].filter(
    ([, name]) => name,
  );
  const entry = (id: string, label: string, checked: boolean, onSelect: () => void): ContextMenuEntry => ({ id, label, checked, onSelect });
  const filters: ContextMenuEntry[] =
    tab === 'free'
      ? now === 'music' || now === 'sound'
        ? [
            entry('all', by(SAY.all), only.length === undefined, () => setOnly({})),
            ...SAY.lengths.map((one, n) => entry(String(n), by(one), only.length === n, () => setOnly({ length: n }))),
          ]
        : []
      : stories.length
      ? [
          entry('all', by(SAY.all), only.of === undefined, () => setOnly({})),
          ...stories.slice(0, 40).map(([id, name]) => entry(id || 'own', name, only.of === id, () => setOnly({ of: id }))),
        ]
      : [];
  const narrowed = only.of !== undefined || only.length !== undefined;

  const freshCard =
    found || inGroup || narrowed
      ? null
      : tab === 'who'
      ? { sign: <Plus size={22} strokeWidth={1.6} aria-hidden />, name: by(SAY.fresh[now as Kind | 'all']), act: () => setMaking(true) }
      : tab === 'mine'
      ? {
          sign: <Upload size={20} strokeWidth={1.6} aria-hidden />,
          name: by(busy ? SAY.uploading : SAY.upload),
          act: () => files.current?.click(),
        }
      : null;
  /** The one way on from a place with nothing in it. */
  const way = {
    who: null,
    free: null,
    mine: null,
    made: guest ? { name: by(SAY.signIn), act: () => onGuest({}) } : { name: by(SAY.start), act: () => onClose('') },
    kept: { name: by(SAY.browse), act: () => go('free') },
  }[tab];

  return (
    <LargeDialog
      label={by(SAY.window)}
      closeLabel={by(SAY.close)}
      onClose={close}
      focusFirst={search}
      onEscape={() => making && (setMaking(false), true)}
    >
      <div
        className="pml"
        data-testid="library-window"
        data-tab={tab}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          go('mine');
          void upload([...event.dataTransfer.files].filter(({ type }) => /^(image|video|audio)\//.test(type)));
        }}
      >
        <header>
          <div role="tablist" aria-label={by(SAY.window)}>
            {ORDER.map((one) => (
              <button
                key={one}
                type="button"
                role="tab"
                aria-selected={tab === one}
                data-testid={`library-${one}`}
                onClick={() => (setMaking(false), go(one))}
              >
                {by(TABS[one].name)}
                {found && found[one].length ? <small>{count(found[one].length)}</small> : null}
              </button>
            ))}
          </div>
          <SidePageSearch
            value={query}
            onChange={(text) => (setQuery(text), setMaking(false))}
            placeholder={by(SAY.search)}
            inputRef={search}
            maxLength={60}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                if (making) setMaking(false);
                else close();
              } else if (event.key === 'Enter') {
                event.preventDefault();
                first();
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                body.current?.querySelector<HTMLElement>('[data-card]')?.focus();
              }
            }}
          />
          <SidePageMenuButton
            iconOnly
            icon={<ListFilter size={17} strokeWidth={1.8} aria-hidden />}
            label={by(SAY.filter)}
            items={filters}
            data={{
              'data-testid': 'library-filter',
              ...(narrowed ? { 'data-active': '' } : {}),
              ...(filters.length ? {} : { 'data-none': '' }),
            }}
          />
        </header>
        <div className="pml-room">
          <nav aria-label={by(TABS[tab].name)}>
            {tab === 'free' ? (
              <>
                {freeLines(STORY)}
                <h3>{by(SAY.cut)}</h3>
                {freeLines(CUT)}
              </>
            ) : (
              [['all', by(SAY.all)] as const, ...kinds].map(([id, name]) =>
                line(id, id === 'cut' ? <CategoryIcon id="sticker" on={false} size={17} /> : SIGNS[id], name),
              )
            )}
          </nav>
          <div ref={body} role="tabpanel" aria-label={by(TABS[tab].name)} className="pml-list" onKeyDown={steps}>
            {making ? (
              <Make
                kind={now === 'all' ? 'person' : (now as Kind)}
                name={query}
                onBack={() => setMaking(false)}
                onMade={(one) => {
                  setMaking(false);
                  setQuery('');
                  onPick(one);
                  void readAhead();
                }}
                onPicture={guest ? (picture, one) => onGuest({ subject: { ...one, picture } }) : null}
              />
            ) : (
              <>
                {cut || (tab === 'kept' && now === 'cut') ? <p className="pml-note">{by(SAY.cutHow)}</p> : null}
                {wrong ? (
                  <p role="alert" className="pmh-wrong">
                    {wrong}
                  </p>
                ) : null}
                {list === null || waits ? (
                  <Waiting free={waits} />
                ) : (
                  <Cards
                    key={`${tab} ${now} ${inGroup} ${slow}`}
                    list={list}
                    kind={now}
                    on={on}
                    player={player}
                    guest={guest}
                    favorites={favoritesOf(all.kept)}
                    groups={new Map(groups.map(({ id, name }) => [id, name]))}
                    fresh={freshCard}
                    onToggle={toggle}
                  />
                )}
                {list && !waits && !list.length && (found || !freshCard || now !== 'all' || tab === 'who' || tab === 'mine') ? (
                  <div className="pml-none">
                    <p>{found ? by(SAY.none).replace('{q}', slow.trim()) : by(narrowed || inGroup ? SAY.nothing : TABS[tab].empty)}</p>
                    {found ? (
                      ORDER.filter((one) => one !== tab && found[one].length).map((one) => (
                        <button key={one} type="button" onClick={() => go(one)}>
                          {by(TABS[one].name)}
                          <small>{count(found[one].length)}</small>
                        </button>
                      ))
                    ) : way ? (
                      <button type="button" onClick={way.act}>
                        {way.name}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
        {fresh.length ? (
          <footer>
            <span role="status">{by(SAY.picked).replace('{n}', String(fresh.length))}</span>
            <button type="button" className="pmh-go" data-testid="library-done" onClick={() => onClose('')}>
              {by(SAY.done)}
            </button>
          </footer>
        ) : null}
        <input
          ref={files}
          type="file"
          hidden
          multiple
          accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,audio/*"
          data-testid="library-files"
          onChange={(event) => {
            const given = [...(event.target.files ?? [])];
            event.target.value = '';
            void upload(given);
          }}
        />
      </div>
    </LargeDialog>
  );
}
const favoritesOf = (list: Entry[]) => new Set(list.flatMap(({ item }) => (item ? [item.id] : [])));
/** A file of the person's Library that has just come, as a thing for the story. */
export function uploaded(path: string, { name, type }: File): Thing {
  const use = (/^(image|video|audio)/.exec(type)?.[1] ?? 'image') as 'image';
  const picture = use === 'image' ? `/api/saved/media?what=frame&path=${encodeURIComponent(path)}&ms=0&w=320&v=1` : undefined;
  return { id: path, name: bare(name), use, from: 'saved', path, ...(picture ? { picture } : {}) };
}
/** The arrows go from card to card; up from the first row they lead to the search. */
function steps(event: React.KeyboardEvent<HTMLElement>) {
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  const from = (event.target as HTMLElement).closest<HTMLElement>('[data-card]');
  if (!way || !from) return;
  event.preventDefault();
  const at = from.getBoundingClientRect();
  const far = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-card]')].flatMap((to) => {
    const box = to.getBoundingClientRect();
    const [x, y] = [box.x + box.width / 2 - at.x - at.width / 2, box.y + box.height / 2 - at.y - at.height / 2];
    const along = x * way[0] + y * way[1];
    return along > 8 ? [{ to, far: along + 4 * Math.abs(way[0] ? y : x) }] : [];
  });
  const next = far.sort((a, b) => a.far - b.far)[0]?.to;
  if (next) {
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest' });
  } else if (event.key === 'ArrowUp') event.currentTarget.closest('.pml')?.querySelector<HTMLElement>('input[type=search]')?.focus();
}
/** The list is on its way; after a while it is said that it does not come. */
function Waiting({ free }: { free: boolean }) {
  const [long, setLong] = React.useState(false);
  React.useEffect(() => {
    const later = setTimeout(() => setLong(true), 15_000);
    return () => clearTimeout(later);
  }, []);
  return (
    <div className="pml-none" role="status">
      <p>{!free ? '' : by(long ? SAY.away : TABS.free.empty)}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the cards

function Cards({
  list,
  kind,
  on,
  player,
  guest,
  favorites,
  groups,
  fresh,
  onToggle,
}: {
  list: Entry[];
  kind: string;
  on: Set<string>;
  player: Player<Playable>;
  guest: boolean;
  favorites: Set<string>;
  groups: Map<string, string>;
  fresh: { sign: React.ReactNode; name: string; act(): void } | null;
  onToggle(one: Entry): void;
}) {
  const lang = useLanguage();
  const [drawn, setDrawn] = React.useState(PAGE);
  const end = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!end.current) return;
    const near = new IntersectionObserver(([one]) => one.isIntersecting && React.startTransition(() => setDrawn((n) => n + PAGE)), {
      rootMargin: '600px',
    });
    near.observe(end.current);
    return () => near.disconnect();
  }, [drawn, list.length]);
  const [over, setOver] = React.useState('');
  const timer = React.useRef(0);
  /** A card of theirs plays under the mouse once its files are there; a guest sees its picture. */
  const hover = (item: LibraryItem) => ({
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType !== 'mouse' || item.still || !['page', 'group', 'motion'].includes(item.kind)) return;
      timer.current = window.setTimeout(async () => {
        const mine = timer.current;
        const here = !mayNeedFetch(item) || isLibraryItemReady(item.id) || (!guest && (await prepareLibraryItem(item.id)));
        if (here && timer.current === mine) setOver(item.id);
      }, 280);
    },
    onPointerLeave: () => {
      clearTimeout(timer.current);
      timer.current = 0;
      setOver('');
    },
  });
  React.useEffect(() => () => clearTimeout(timer.current), []);
  const isOn = (one: Entry) => Boolean(one.pick && on.has(markId(one.pick)));
  /* only the one that is heard is drawn again while it plays, and only what was pressed when it is picked: of the sounds some hundred stand there */
  const now = React.useRef({ onToggle, player });
  now.current = { onToggle, player };
  const act = React.useCallback((one: Entry) => now.current.onToggle(one), []);
  const [idle] = React.useState(
    (): Player<Playable> => ({
      ...player,
      ...{
        item: null,
        playing: false,
        loading: false,
        downloading: false,
        error: null,
        status: 'idle' as typeof player.status,
        time: 0,
        duration: 0,
      },
      toggle: (...given) => now.current.player.toggle(...given),
    }),
  );
  const seen = list.slice(0, drawn);
  const heard = kind === 'music' || kind === 'sound';
  return (
    <>
      <div className="pml-cards" data-kind={heard || CUT.includes(kind) ? kind : 'tiles'}>
        {fresh ? (
          <button type="button" className="pml-new" data-card="" data-testid="library-new" onClick={fresh.act}>
            <i>{fresh.sign}</i>
            <span>{fresh.name}</span>
          </button>
        ) : null}
        {seen.map((one) => {
          const { item } = one;
          const mine = player.item?.id === (item && heard ? item.id : one.key);
          const all = { one, on: isOn(one), player: mine ? player : idle, onToggle: act };
          if (item && heard)
            return (
              <Heard
                key={one.key}
                {...all}
                music={kind === 'music'}
                kept={favorites.has(item.id)}
                group={groups.get(one.group ?? '') ?? ''}
              />
            );
          if (item && !one.pick)
            return (
              <Card
                key={one.key}
                item={item}
                lang={lang}
                picked={false}
                kept={favorites.has(item.id)}
                square={item.cat !== 'template' && item.cat !== 'text'}
                here="here"
                hover={hover(item)}
                previewing={over === item.id}
                onPick={() => onToggle(one)}
              />
            );
          return <Tile key={one.key} {...all} kept={item ? favorites.has(item.id) : one.star?.on} />;
        })}
      </div>
      {drawn < list.length ? <div ref={end} className="pml-end" aria-hidden /> : null}
    </>
  );
}
interface One {
  one: Entry;
  on: boolean;
  player: Player<Playable>;
  onToggle(one: Entry): void;
}
/** OpenFilm's row of a sound, or its card of a piece of music, with what puts it into the words beside it. */
const Heard = React.memo(function Heard({
  one,
  on,
  player,
  music,
  kept,
  group,
  onToggle,
}: One & { music: boolean; kept: boolean; group: string }) {
  const Theirs = music ? MusicCard : SoundRow;
  return (
    <div className="pml-heard" data-on={on || undefined}>
      <Theirs
        item={one.item!}
        name={one.name}
        group={group}
        picked={false}
        player={player as unknown as Player}
        kept={kept}
        addTip=""
        onPick={() => {}}
        drag={{ draggable: false }}
      />
      <Pick name={one.name} on={on} onToggle={() => onToggle(one)} />
    </div>
  );
});
/** Into the words, and out of them again. */
function Pick({ name, on, onToggle }: { name: string; on: boolean; onToggle(): void }) {
  const label = by(on ? SAY.remove : SAY.add).replace('{name}', name);
  return (
    <button type="button" className="pml-pick" data-card="" aria-pressed={on} aria-label={label} title={label} onClick={onToggle}>
      {on ? <Check size={15} strokeWidth={2.6} aria-hidden /> : <Plus size={15} strokeWidth={2.2} aria-hidden />}
    </button>
  );
}
/** A square picture shows this part of it alone. */
const near = ({ crop, stage }: Face): React.CSSProperties => ({
  ...{ inset: 'auto', maxWidth: 'none', maxHeight: 'none' },
  width: `${(stage.w / crop.w) * 100}%`,
  height: `${(stage.h / crop.h) * 100}%`,
  left: `${(-crop.x / crop.w) * 100}%`,
  top: `${(-crop.y / crop.h) * 100}%`,
  objectFit: 'fill',
});
const Tile = React.memo(function Tile({ one, on, player, kept, onToggle }: One & { kept?: boolean }) {
  const { name, picture, face, plays, item, about, of, kind } = one;
  const star = one.star ?? (item ? { on: kept === true, set: () => toggleFavorite(item.id) } : null);
  const heard = kind === 'audio';
  const [over, setOver] = React.useState(false);
  const timer = React.useRef(0);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  const mine = player.item?.id === one.key;
  const look = heard && item ? (item.cat === 'music' ? coverLook(item) : soundLook(item)) : undefined;
  return (
    <div
      className="pml-tile"
      data-on={on || undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' && plays && !heard) timer.current = window.setTimeout(() => setOver(true), 280);
      }}
      onPointerLeave={() => {
        clearTimeout(timer.current);
        setOver(false);
      }}
    >
      <button
        type="button"
        data-card=""
        aria-pressed={on}
        title={[name, about, of?.name].filter(Boolean).join('\n')}
        onClick={() => onToggle(one)}
      >
        <span className="pml-seen" style={look}>
          {picture ? <img src={picture} alt="" loading="lazy" decoding="async" draggable={false} style={face && near(face)} /> : null}
          {over ? <video src={plays} autoPlay muted loop playsInline /> : null}
          {picture ? null : heard ? <AudioLines size={26} strokeWidth={1.5} aria-hidden /> : SIGNS[kind]}
          {plays && !heard ? <Film size={14} strokeWidth={2} className="pml-sign" aria-hidden /> : null}
          {on ? (
            <b>
              <Check size={14} strokeWidth={3} aria-hidden />
            </b>
          ) : null}
        </span>
        <span className="pml-name">{name}</span>
      </button>
      {heard ? (
        <button
          type="button"
          className="pml-play"
          aria-label={`${by(mine && player.playing ? SAY.pause : SAY.play)} ${name}`}
          data-on={mine && player.playing ? '' : undefined}
          onClick={() => player.toggle({ id: one.key } as Playable, plays ?? libraryUrl(item!.id))}
        >
          {mine && player.playing ? (
            <Pause size={15} fill="currentColor" aria-hidden />
          ) : (
            <Play size={15} fill="currentColor" aria-hidden />
          )}
        </button>
      ) : null}
      {star ? (
        <button
          type="button"
          className="pml-star"
          aria-pressed={star.on}
          aria-label={`${by(star.on ? SAY.unstar : SAY.star)} ${name}`}
          title={by(star.on ? SAY.unstar : SAY.star)}
          onClick={() => star.set(!star.on)}
        >
          <Star size={14} fill={star.on ? 'currentColor' : 'none'} strokeWidth={star.on ? 0 : 2} aria-hidden />
        </button>
      ) : null}
    </div>
  );
});

// ---------------------------------------------------------------- somebody new

const PICTURE = 'image/png,image/jpeg,image/webp';
/** Somebody, a place or a thing: of a picture, which is kept among the person's own for every story, or of a name and a few words, whom this story draws. `onPicture`: a guest's, who signs in first. */
function Make({
  kind: given,
  name: typed,
  onBack,
  onMade,
  onPicture,
}: {
  kind: Kind;
  name: string;
  onBack(): void;
  onMade(one: Subject): void;
  onPicture: ((picture: File, one: { name: string; kind: Kind; about: string }) => void) | null;
}) {
  const [kind, setKind] = React.useState<Kind>(given);
  const [name, setName] = React.useState(typed.trim().slice(0, 40));
  const [about, setAbout] = React.useState('');
  const [picture, setPicture] = React.useState<File | null>(null);
  const [at, setAt] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const file = React.useRef<HTMLInputElement>(null);
  const field = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => field.current?.focus(), []);
  React.useEffect(() => {
    if (!picture) return setAt('');
    const url = URL.createObjectURL(picture);
    setAt(url);
    return () => URL.revokeObjectURL(url);
  }, [picture]);
  const ready = Boolean(name.trim() && (picture || about.trim())) && !busy;
  const make = async () => {
    if (!ready) return;
    const one = { name: name.trim(), kind, about: about.trim() };
    if (!picture) return onMade({ id: freshId(), ...one, pictures: [] });
    if (onPicture) return onPicture(picture, one);
    setBusy(true);
    setFailed(false);
    const made = await makeSubject(picture, one);
    if (made) return onMade(made);
    setBusy(false);
    setFailed(true);
  };
  const take = (files: FileList | null | undefined) => {
    const one = [...(files ?? [])].find(({ type }) => PICTURE.includes(type));
    if (one) setPicture(one);
  };
  return (
    <form
      className="pml-make"
      data-testid="library-make"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation(); // the box of the idea, whose window this is, is a form, too
        void make();
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        take(event.dataTransfer.files);
      }}
    >
      <h2>
        <button type="button" aria-label={by(SAY.back)} title={by(SAY.back)} onClick={onBack}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        {by(SAY.fresh[kind])}
      </h2>
      <div>
        <button type="button" className="pml-picture" data-testid="library-picture" onClick={() => file.current?.click()}>
          {at ? (
            <img src={at} alt="" />
          ) : (
            <>
              <ImageIcon size={22} strokeWidth={1.6} aria-hidden />
              {by(SAY.picture)}
            </>
          )}
        </button>
        <div>
          <SettingsSegmented<Kind>
            label={by(SAY.kind)}
            value={kind}
            onChange={setKind}
            options={KINDS.map((value) => ({ value, label: by(NAMES.one[value]) }))}
          />
          <SettingsField
            ref={field}
            value={name}
            maxLength={40}
            aria-label={by(SAY.name)}
            placeholder={by(SAY.name)}
            onChange={(event) => setName(event.target.value)}
          />
          <textarea
            value={about}
            maxLength={400}
            rows={4}
            aria-label={by({ person: SAY.about, place: SAY.aboutPlace, object: SAY.aboutObject }[kind])}
            placeholder={by({ person: SAY.about, place: SAY.aboutPlace, object: SAY.aboutObject }[kind])}
            onChange={(event) => setAbout(event.target.value)}
          />
          {failed ? (
            <p role="alert" className="pmh-wrong">
              {by(SAY.failed)}
            </p>
          ) : null}
          <button type="submit" className="pmh-go" disabled={!ready}>
            {by(SAY.create)}
          </button>
        </div>
      </div>
      <input
        ref={file}
        type="file"
        hidden
        accept={PICTURE}
        data-testid="subject-file"
        onChange={(event) => (take(event.target.files), (event.target.value = ''))}
      />
    </form>
  );
}
