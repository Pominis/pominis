/**
 * Assets, one page: at its left where one is looked, at its right what is there. "All" is what was made in one's projects (OpenFilm notes
 * each picture, clip and sound with its words and its model: plugins/canvas/made.mjs) and what one has brought into the library, by the day, in rows of one
 * height; "Projects" is the same by project, with every file of it. Below stand OpenFilm's own places (file libraries, subjects, materials), which lay in the
 * bar of the Studio before: theirs, drawn by them (components/LibraryNavigation.tsx), and each shows their page at the right. On a telephone they stay in the bar.
 */
import './assets.css';
import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  Music,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useOtherProjects, useProjectMedia } from '../../packages/openfilm/studio/ui/src/lib/other-projects.ts';
import { isToolKind, librarySpot, useLibrarySpot } from '../../packages/openfilm/studio/ui/src/lib/library-kinds.ts';
import { useLibraryWall } from '../../packages/openfilm/studio/ui/src/lib/library-wall.ts';
import { useProviders } from '../../packages/openfilm/studio/ui/src/lib/providers.ts';
import { savedSources } from '../../packages/openfilm/studio/ui/src/lib/saved.ts';
import { sideHistory } from '../../packages/openfilm/studio/ui/src/lib/side-history.ts';
import type { MediaSources, WorkspaceResource } from '../../packages/openfilm/studio/ui/src/lib/workspace-resources.ts';
import { there } from './online.ts';
import { by, language } from './tongue.ts';

interface Made {
  path: string;
  make: 'image' | 'video' | 'sfx' | 'music' | 'tts';
  prompt?: string;
  via?: string;
  model?: string;
  at: number;
  project: string;
  projectName: string;
}
type Kind = 'image' | 'video' | 'audio';
/** One picture, clip or sound, wherever it lies. */
interface Thing {
  id: string;
  kind: Kind;
  name: string;
  at: number;
  file: string;
  still: string;
  prompt?: string;
  model?: string;
  project?: { id: string; name: string };
  /** Its path in the library. */ saved?: string;
}
const SAY = {
  title: { zh: '资产', en: 'Assets', ja: 'アセット', ko: '에셋', es: 'Recursos' },
  all: { zh: '全部', en: 'All', ja: 'すべて', ko: '전체', es: 'Todo' },
  image: { zh: '图片', en: 'Images', ja: '画像', ko: '이미지', es: 'Imágenes' },
  video: { zh: '视频', en: 'Videos', ja: '動画', ko: '동영상', es: 'Vídeos' },
  audio: { zh: '音频', en: 'Audio', ja: '音声', ko: '오디오', es: 'Audio' },
  projects: { zh: '项目', en: 'Projects', ja: 'プロジェクト', ko: '프로젝트', es: 'Proyectos' },
  upload: { zh: '上传', en: 'Upload', ja: 'アップロード', ko: '업로드', es: 'Subir' },
  name: { zh: '名称', en: 'Name', ja: '名前', ko: '이름', es: 'Nombre' },
  added: { zh: '添加时间', en: 'Added', ja: '追加日時', ko: '추가일', es: 'Añadido' },
  folder: { zh: '在文件夹中显示', en: 'Show in folder', ja: 'フォルダで表示', ko: '폴더에서 보기', es: 'Mostrar en la carpeta' },
  search: { zh: '搜索', en: 'Search', ja: '検索', ko: '검색', es: 'Buscar' },
  none: { zh: '暂无内容', en: 'Nothing here yet', ja: 'まだ何もありません', ko: '아직 없습니다', es: 'Aún no hay nada' },
  noMatch: { zh: '没有匹配的内容', en: 'No matches', ja: '一致するものがありません', ko: '일치하는 항목이 없습니다', es: 'Sin resultados' },
  begin: { zh: '开始创作', en: 'Start creating', ja: '制作を始める', ko: '만들기 시작', es: 'Empezar a crear' },
  prompt: { zh: '描述', en: 'Prompt', ja: 'プロンプト', ko: '프롬프트', es: 'Descripción' },
  copy: { zh: '复制', en: 'Copy', ja: 'コピー', ko: '복사', es: 'Copiar' },
  copied: { zh: '已复制', en: 'Copied', ja: 'コピーしました', ko: '복사됨', es: 'Copiado' },
  model: { zh: '模型', en: 'Model', ja: 'モデル', ko: '모델', es: 'Modelo' },
  made: { zh: '生成时间', en: 'Created', ja: '作成日時', ko: '생성일', es: 'Creado' },
  project: { zh: '项目', en: 'Project', ja: 'プロジェクト', ko: '프로젝트', es: 'Proyecto' },
  open: { zh: '打开项目', en: 'Open project', ja: 'プロジェクトを開く', ko: '프로젝트 열기', es: 'Abrir proyecto' },
  download: { zh: '下载', en: 'Download', ja: 'ダウンロード', ko: '다운로드', es: 'Descargar' },
  close: { zh: '关闭', en: 'Close', ja: '閉じる', ko: '닫기', es: 'Cerrar' },
  before: { zh: '上一个', en: 'Previous', ja: '前へ', ko: '이전', es: 'Anterior' },
  after: { zh: '下一个', en: 'Next', ja: '次へ', ko: '다음', es: 'Siguiente' },
  today: { zh: '今天', en: 'Today', ja: '今日', ko: '오늘', es: 'Hoy' },
  yesterday: { zh: '昨天', en: 'Yesterday', ja: '昨日', ko: '어제', es: 'Ayer' },
};
export const assetsName = () => by(SAY.title);

/* ---------- where one is: a place of this page, or (null) one of OpenFilm's */
const ALL = 'made';
const PLACES = ['image', 'video', 'audio', 'projects'] as const;
const OF = 'made:project:';
let place: string | null = ALL;
const hears = new Set<() => void>();
/** Where one is led in the Library. Whether it is a place of this page; another shows itself, null too. */
export function landed(to: string | null): boolean {
  const next = to === ALL || to?.startsWith(`${ALL}:`) ? to : null;
  if (next !== place) {
    place = next;
    hears.forEach((one) => one());
  }
  return next !== null;
}
export const madePlace = () => place;
const usePlace = () =>
  React.useSyncExternalStore(
    (changed) => {
      hears.add(changed);
      return () => hears.delete(changed);
    },
    () => place,
  );
export const useMadeShown = () => usePlace() !== null;
const goTo = (to: string) => sideHistory.open({ page: 'library', place: to, at: '' });
/** From the menu behind one's face, and from the website (`/?page=assets`). */
export const openAssets = () => {
  landed(ALL);
  goTo(ALL);
};
/** OpenFilm's Tools (skills, connectors, plugins, voices), which are pages of its Library too. */
export const toTools = () => sideHistory.open({ page: 'library', place: 'skill', at: '' });
/** Whether one of them is what the Library shows. */
export const useToolsShown = () => {
  const { kind } = useLibrarySpot('page');
  return usePlace() === null && isToolKind(kind);
};
/** The website led here, once the page can be led on; the address is as always afterwards. */
export function fromSite() {
  const url = new URL(location.href);
  if (url.searchParams.get('page') !== 'assets') return;
  window.setTimeout(openAssets);
  if (there().early) return; // their own Studio is only starting: this page gives way to it, with its address
  url.searchParams.delete('page');
  history.replaceState(history.state, '', url);
}

/* ---------- the page's own bar */
const WIDE = '(min-width: 761px)';
/** Whether there is room for it; else the places stay in the bar of the Studio. */
export const usePaned = () =>
  React.useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(WIDE);
      media.addEventListener('change', changed);
      return () => media.removeEventListener('change', changed);
    },
    () => window.matchMedia(WIDE).matches,
  );
const Inside = React.createContext(false);
const SIGNS = { all: LayoutGrid, image: ImageIcon, video: Film, audio: Music, projects: Folder };
/** The way to all of it from the bar of the Studio, where the places stand in that. */
export function MadeRow({ className, here, onShow }: { className?: string; here: boolean; onShow(): void }) {
  if (React.useContext(Inside)) return null;
  return (
    <button
      type="button"
      className={className}
      data-made-row=""
      aria-current={here ? 'page' : undefined}
      onClick={() => {
        landed(ALL);
        onShow();
      }}
    >
      <Images size={16} strokeWidth={1.7} aria-hidden />
      <span>{by(SAY.all)}</span>
    </button>
  );
}
/** `places`: OpenFilm's own. Its Tools, which are drawn in the same page, are no assets and have none of this beside them. */
export function AssetsPage({ places, children }: { places: React.ReactNode; children: React.ReactNode }) {
  const now = usePlace();
  const tools = useToolsShown();
  /* each place is a step, here and back (backWay.ts) */
  React.useEffect(() => {
    const { kind, at } = librarySpot('page');
    sideHistory.here(now === null ? { page: 'library', place: kind, at } : { page: 'library', place: now, at: '' });
  }, [now]);
  const paned = usePaned();
  const own = (
    <nav aria-label={assetsName()}>
      {(['all', ...PLACES] as const).map((one) => {
        const Mark = SIGNS[one];
        const to = one === 'all' ? ALL : `${ALL}:${one}`;
        const here = now === to || (one === 'projects' && now?.startsWith(OF));
        return (
          <button key={one} type="button" aria-current={here ? 'page' : undefined} onClick={() => goTo(to)}>
            <Mark size={18} strokeWidth={1.8} aria-hidden />
            {by(SAY[one])}
          </button>
        );
      })}
    </nav>
  );
  return (
    <div className="pma-page">
      {tools ? null : paned ? (
        <aside className="pma-side" data-testid="assets-places">
          <h1>{assetsName()}</h1>
          {own}
          <Inside.Provider value>{places}</Inside.Provider>
        </aside>
      ) : now === null ? null : (
        <div className="pma-top">{own}</div>
      )}
      {children}
    </div>
  );
}

/* ---------- what there is */
const at = (project: string) => `/api/plugins/canvas/projects/${encodeURIComponent(project)}/made`;
const lastOf = (path: string) => path.split('/').at(-1) ?? path;
const thingOf = (one: Made): Thing => ({
  id: `${one.project}/${one.path}`,
  kind: one.make === 'image' || one.make === 'video' ? one.make : 'audio',
  name: lastOf(one.path),
  at: one.at,
  file: `${at(one.project)}/file?project=${encodeURIComponent(one.project)}&path=${encodeURIComponent(one.path)}`,
  still: `/api/projects/${encodeURIComponent(one.project)}/media?what=${
    one.make === 'video' ? 'poster' : 'frame&ms=0&w=640'
  }&path=${encodeURIComponent(one.path)}`,
  prompt: one.prompt,
  model: one.model,
  project: { id: one.project, name: one.projectName },
});
/** The pictures, clips and sounds among these files; what is no such thing is not shown here. */
const thingsOf = (files: readonly WorkspaceResource[], from: MediaSources, more: (file: WorkspaceResource) => Partial<Thing>): Thing[] =>
  files.flatMap((file) => {
    const { kind } = file as { kind: string };
    if ((kind !== 'image' && kind !== 'video' && kind !== 'audio') || (file as { bundle?: unknown }).bundle) return [];
    const still = kind === 'video' ? from.poster?.(file) : from.frame?.(file, 0, 640) ?? from.poster?.(file);
    return [
      {
        id: file.path,
        kind,
        name: file.name,
        at: file.addedMs ?? file.mtimeMs,
        file: from.file(file),
        still: still ?? from.file(file),
        ...more(file),
      },
    ];
  });
const newest = (all: Thing[]) => all.sort((a, b) => b.at - a.at);

let kept: Made[] | null = null;
async function read(): Promise<Made[]> {
  const get = <T,>(path: string): Promise<T | null> =>
    fetch(path).then(
      (res) => (res.ok ? res.json() : null),
      () => null,
    );
  const { projects = [] } =
    (await get<{ projects: { id: string; name: string; example?: boolean; missing?: boolean }[] }>('/api/projects')) ?? {};
  const there = projects.filter(({ missing }) => !missing);
  const [first] = there;
  if (!first) return [];
  const { made = [] } = (await get<{ made: Made[] }>(`${at(first.id)}?all=1`)) ?? {};
  const example = new Set(there.filter((one) => one.example).map(({ id }) => id));
  return made
    .map((one) => (one.project ? one : { ...one, project: first.id, projectName: first.name }))
    .filter(({ project }) => !example.has(project));
}
/** Read as the page opens, and again after something was made. */
function useMade() {
  const [made, setMade] = React.useState(kept);
  React.useEffect(() => {
    let live = true;
    let soon = 0;
    const look = () =>
      void read().then((now) => {
        kept = now;
        if (live) setMade(now);
      });
    const later = () => {
      window.clearTimeout(soon);
      soon = window.setTimeout(look, 800);
    };
    look();
    const EVENTS = ['pominis:making', 'pominis:runs', 'focus'];
    for (const one of EVENTS) window.addEventListener(one, later);
    return () => {
      live = false;
      window.clearTimeout(soon);
      for (const one of EVENTS) window.removeEventListener(one, later);
    };
  }, []);
  return made;
}

const dayOf = (when: number) => new Date(when).toDateString();
function dayName(when: number): string {
  if (dayOf(when) === dayOf(Date.now())) return by(SAY.today);
  if (dayOf(when) === dayOf(Date.now() - 86_400_000)) return by(SAY.yesterday);
  const own = new Date(when).getFullYear() === new Date().getFullYear();
  return new Date(when).toLocaleDateString(language(), { month: 'long', day: 'numeric', ...(own ? {} : { year: 'numeric' }) });
}

/** How wide a picture is for its height: known once it has been seen. */
const wide = new Map<string, number>();
function Tile({ one, onOpen }: { one: Thing; onOpen(): void }) {
  const [shape, setShape] = React.useState(wide.get(one.id) ?? 1);
  const [over, setOver] = React.useState(false);
  const rest = React.useRef(0);
  return (
    <button
      type="button"
      className="pma-tile"
      style={{ '--wide': shape } as React.CSSProperties}
      aria-label={one.prompt || one.name}
      onClick={onOpen}
      onPointerEnter={(event) => {
        if (one.kind === 'video' && event.pointerType === 'mouse') rest.current = window.setTimeout(() => setOver(true), 200);
      }}
      onPointerLeave={() => {
        window.clearTimeout(rest.current);
        setOver(false);
      }}
    >
      <img
        src={one.still}
        alt=""
        loading="lazy"
        onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
          const now = Math.min(2.4, Math.max(0.5, naturalWidth / Math.max(1, naturalHeight)));
          wide.set(one.id, now);
          setShape(now);
        }}
      />
      {over ? <video src={one.file} muted autoPlay loop playsInline /> : null}
      <span>{one.project?.name ?? one.name}</span>
    </button>
  );
}

/** One of them large. ← and → lead to those beside it. */
function Large({
  all,
  now,
  onNow,
  onFolder,
}: {
  all: Thing[];
  now: number;
  onNow(next: number | null): void;
  onFolder(path: string): void;
}) {
  const { state } = useProviders();
  const one = all[now];
  const [copied, setCopied] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  React.useEffect(() => setCopied(false), [one]);
  React.useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (event.key === 'Escape') onNow(null);
      else if (step && all[now + step] && !(event.target as HTMLElement).closest?.('video, audio')) onNow(now + step);
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  }, [all, now, onNow]);
  const model = one.model
    ? Object.values(state?.catalog ?? {})
        .flat()
        .find((entry) => entry.ways?.some((way: { model?: string }) => way.model === one.model))?.name ?? one.model.split('/').at(-1)
    : null;
  const facts: [string, string | null | undefined][] = [
    [by(SAY.name), one.prompt ? null : one.name],
    [by(SAY.model), model],
    [by(one.saved ? SAY.added : SAY.made), new Date(one.at).toLocaleString(language(), { dateStyle: 'medium', timeStyle: 'short' })],
    [by(SAY.project), one.project?.name],
  ];
  return createPortal(
    <div ref={box} className="pma-large" role="dialog" aria-modal="true" aria-label={one.prompt || one.name} tabIndex={-1}>
      <div className="pma-shown" onClick={(event) => event.target === event.currentTarget && onNow(null)}>
        {one.kind === 'image' ? <img key={one.id} src={one.file} alt={one.prompt ?? one.name} /> : null}
        {one.kind === 'video' ? <video key={one.id} src={one.file} poster={one.still} controls autoPlay loop playsInline /> : null}
        {one.kind === 'audio' ? <audio key={one.id} src={one.file} controls autoPlay /> : null}
        {all[now - 1] ? (
          <button
            type="button"
            className="pma-step"
            data-to="before"
            aria-label={by(SAY.before)}
            title={by(SAY.before)}
            onClick={() => onNow(now - 1)}
          >
            <ChevronLeft size={24} />
          </button>
        ) : null}
        {all[now + 1] ? (
          <button
            type="button"
            className="pma-step"
            data-to="after"
            aria-label={by(SAY.after)}
            title={by(SAY.after)}
            onClick={() => onNow(now + 1)}
          >
            <ChevronRight size={24} />
          </button>
        ) : null}
      </div>
      <aside>
        <button type="button" className="pma-close" aria-label={by(SAY.close)} title={by(SAY.close)} onClick={() => onNow(null)}>
          <X size={20} />
        </button>
        {one.prompt ? (
          <section>
            <h3>
              {by(SAY.prompt)}
              <button type="button" onClick={() => void navigator.clipboard.writeText(one.prompt ?? '').then(() => setCopied(true))}>
                <Copy size={14} />
                {by(copied ? SAY.copied : SAY.copy)}
              </button>
            </h3>
            <p>{one.prompt}</p>
          </section>
        ) : null}
        <dl>
          {facts.map(([what, said]) =>
            said ? (
              <div key={what}>
                <dt>{what}</dt>
                <dd title={said}>{said}</dd>
              </div>
            ) : null,
          )}
        </dl>
        <footer>
          {one.project ? <a href={`/projects/${encodeURIComponent(one.project.id)}`}>{by(SAY.open)}</a> : null}
          {one.saved ? (
            <button type="button" onClick={() => onFolder(one.saved!)}>
              <FolderOpen size={16} />
              {by(SAY.folder)}
            </button>
          ) : null}
          <a href={one.file} download={one.name}>
            <Download size={16} />
            {by(SAY.download)}
          </a>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}

/** These, by the day; sounds as a list. */
function Wall({ all, onFolder }: { all: Thing[]; onFolder(path: string): void }) {
  const [open, setOpen] = React.useState<string | null>(null);
  const days = React.useMemo(() => {
    const days: [string, Thing[]][] = [];
    for (const one of all) {
      const day = dayName(one.at);
      if (days.at(-1)?.[0] === day) days.at(-1)![1].push(one);
      else days.push([day, [one]]);
    }
    return days;
  }, [all]);
  const now = open === null ? -1 : all.findIndex(({ id }) => id === open);
  const onNow = React.useCallback((next: number | null) => setOpen(next === null ? null : all[next].id), [all]);
  return (
    <>
      {days.map(([day, own]) => {
        const seen = own.filter(({ kind }) => kind !== 'audio');
        const heard = own.filter(({ kind }) => kind === 'audio');
        return (
          <section key={day}>
            <h2>{day}</h2>
            {seen.length ? (
              <div className="pma-row">
                {seen.map((one) => (
                  <Tile key={one.id} one={one} onOpen={() => setOpen(one.id)} />
                ))}
              </div>
            ) : null}
            {heard.length ? (
              <ul>
                {heard.map((one) => (
                  <li key={one.id}>
                    <button type="button" onClick={() => setOpen(one.id)}>
                      <Music size={16} aria-hidden />
                      <span>{one.prompt || one.name}</span>
                      <small>{one.project?.name}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
      {now >= 0 ? (
        <Large
          all={all}
          now={now}
          onNow={onNow}
          onFolder={(path) => {
            setOpen(null);
            onFolder(path);
          }}
        />
      ) : null}
    </>
  );
}
const Ghosts = () => (
  <div className="pma-row" aria-hidden>
    {[1.6, 1, 1.6, 0.7, 1.6].map((shape, n) => (
      <i key={n} style={{ '--wide': shape } as React.CSSProperties} />
    ))}
  </div>
);
const hits = (words: string) => (one: Thing) =>
  !words || `${one.prompt ?? ''} ${one.name} ${one.project?.name ?? ''}`.toLocaleLowerCase().includes(words);

/** Every file of one project, with what is known of those that were made there. */
function OfProject({
  id,
  name,
  made,
  words,
  onFolder,
}: {
  id: string;
  name: string;
  made: Made[] | null;
  words: string;
  onFolder(path: string): void;
}) {
  const media = useProjectMedia(id);
  const all = React.useMemo(() => {
    if (!media || 'failed' in media) return media && [];
    const known = new Map((made ?? []).filter(({ project }) => project === id).map((one) => [one.path, one]));
    return newest(
      thingsOf(media.listing.files, media.sources, ({ path }) => ({
        prompt: known.get(path)?.prompt,
        model: known.get(path)?.model,
        project: { id, name },
      })),
    );
  }, [media, made, id, name]);
  if (!all) return <Ghosts />;
  const shown = all.filter(hits(words));
  return shown.length ? <Wall all={shown} onFolder={onFolder} /> : <None words={all.length ? SAY.noMatch : SAY.none} />;
}
const None = ({ words, children }: { words: (typeof SAY)['none']; children?: React.ReactNode }) => (
  <div className="pma-none">
    <p>{by(words)}</p>
    {children}
  </div>
);
/** `still`: the newest thing that was made in it, for one without a cover of its own. */
function ProjectCard({ id, name, still }: { id: string; name: string; still?: string }) {
  const faces = [`/api/pominis/cover/${encodeURIComponent(id)}`, ...(still ? [still] : [])];
  const [nth, setNth] = React.useState(0);
  return (
    <button type="button" onClick={() => goTo(OF + id)}>
      <i>
        {faces[nth] ? (
          <img src={faces[nth]} alt="" loading="lazy" onError={() => setNth(nth + 1)} />
        ) : (
          <Folder size={32} strokeWidth={1.4} aria-hidden />
        )}
      </i>
      <span>{name}</span>
    </button>
  );
}

/** `onUpload`: files that were chosen here go into the library; `onFolder`: one of it is shown in its folder. */
export function Assets({
  onCreate,
  onUpload,
  onFolder,
}: {
  onCreate(): void;
  onUpload(files: File[]): void;
  onFolder(path: string): void;
}) {
  const now = usePlace() ?? ALL;
  const made = useMade();
  const library = useLibraryWall();
  const projects = useOtherProjects(null);
  const [query, setQuery] = React.useState('');
  const files = React.useRef<HTMLInputElement>(null);
  const page = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    setQuery('');
    page.current?.scrollTo({ top: 0 });
  }, [now]);
  const words = query.trim().toLocaleLowerCase();
  const all = React.useMemo(
    () =>
      made && (library.ready || library.error)
        ? newest([...made.map(thingOf), ...thingsOf(library.files, savedSources, ({ path }) => ({ saved: path }))])
        : null,
    [made, library],
  );
  const kind = now === ALL ? null : (now.slice(ALL.length + 1) as Kind);
  const project = now.startsWith(OF) ? projects?.find(({ id }) => id === now.slice(OF.length)) ?? null : null;
  const inProjects = now === `${ALL}:projects` || now.startsWith(OF);
  const shown = React.useMemo(
    () => (inProjects ? [] : (all ?? []).filter((one) => (kind ? one.kind === kind : one.kind !== 'audio')).filter(hits(words))),
    [all, inProjects, kind, words],
  );
  const cards = (projects ?? []).filter(({ name }) => !words || name.toLocaleLowerCase().includes(words));
  return (
    <div ref={page} className="pma" data-testid="assets">
      <header>
        <h2>
          {project ? (
            <>
              <button type="button" onClick={() => goTo(`${ALL}:projects`)}>
                {by(SAY.projects)}
              </button>
              <ChevronRight size={18} aria-hidden />
              <span>{project.name}</span>
            </>
          ) : (
            by(inProjects ? SAY.projects : kind ? SAY[kind] : SAY.all)
          )}
        </h2>
        <label>
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={query}
            placeholder={by(SAY.search)}
            aria-label={by(SAY.search)}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {project ? (
          <a href={`/projects/${encodeURIComponent(project.id)}`}>{by(SAY.open)}</a>
        ) : inProjects ? null : (
          <button type="button" onClick={() => files.current?.click()}>
            <Upload size={16} aria-hidden />
            {by(SAY.upload)}
          </button>
        )}
        <input
          ref={files}
          type="file"
          hidden
          multiple
          accept={kind ? `${kind}/*` : 'image/*,video/*,audio/*'}
          onChange={({ currentTarget }) => {
            const chosen = [...(currentTarget.files ?? [])];
            currentTarget.value = '';
            if (chosen.length) onUpload(chosen);
          }}
        />
      </header>
      {project ? (
        <OfProject key={project.id} id={project.id} name={project.name} made={made} words={words} onFolder={onFolder} />
      ) : inProjects ? (
        cards.length ? (
          <div className="pma-projects">
            {cards.map(({ id, name }) => (
              <ProjectCard
                key={id}
                id={id}
                name={name}
                still={all?.find(({ project: of, kind: what }) => of?.id === id && what !== 'audio')?.still}
              />
            ))}
          </div>
        ) : projects ? (
          <None words={words ? SAY.noMatch : SAY.none} />
        ) : null
      ) : all === null || there().early ? (
        <Ghosts />
      ) : shown.length ? (
        <Wall all={shown} onFolder={onFolder} />
      ) : (
        <None words={words ? SAY.noMatch : SAY.none}>
          {words ? null : (
            <button type="button" onClick={onCreate}>
              {by(SAY.begin)}
            </button>
          )}
        </None>
      )}
    </div>
  );
}
