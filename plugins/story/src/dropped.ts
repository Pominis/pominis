/**
 * Films somebody has finished, let go over the first page (pominis/page/FirstPage.tsx) or an empty board (board/files.ts): they are sent file by file
 * to lie aside, and the Studio makes a story of them (../scenes.mjs). What is said on the way and afterwards stands here once for both.
 */
import { by, listed } from "../speak.mjs";

export interface Dropped {
  /** With the folders it lies in, as they were let go. */ path: string;
  file: File;
}
export const FILM = /\.(?:mp4|mov|m4v|webm|mkv|avi|mpe?g|mts|m2ts|wmv|flv)$/i;
const SHEET = /\.(?:csv|xlsx?|numbers|ods)$/i;
const CAPTION = /\.(?:srt|vtt)$/i;
const PICTURE = /\.(?:jpe?g|png|webp)$/i;
/** A folder with one of these in it is a project or a packed story, and no heap of clips. */
const THEIRS = /(?:^|\/)(?:film\.html|manifest\.json|story\.json)$/;

const entriesOf = (transfer: DataTransfer) => [...transfer.items].flatMap((one) => one.webkitGetAsEntry?.() ?? []);
export const hasFolder = (transfer: DataTransfer): boolean => entriesOf(transfer).some((one) => one.isDirectory);

async function inside(entry: FileSystemEntry): Promise<Dropped[]> {
  if (/^(?:\.|node_modules$)/.test(entry.name)) return [];
  if (entry.isFile) {
    const file = await new Promise<File>((done, fail) => (entry as FileSystemFileEntry).file(done, fail));
    return [{ path: entry.fullPath.replace(/^\//, ""), file }];
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const all: Dropped[] = [];
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail));
    if (!some.length) return all;
    for (const one of some) all.push(...(await inside(one)));
  }
}
/** Everything that was let go, folders with what is in them. To be asked while the event lasts; the answer may come after it. */
export async function droppedFiles(transfer: DataTransfer): Promise<Dropped[]> {
  const entries = entriesOf(transfer);
  if (!entries.length) return [...transfer.files].map((file) => ({ path: file.name, file }));
  return (await Promise.all(entries.map(inside))).flat();
}
/** Whether these are clips to be made a story of: a folder with clips in it, or clips alone, or with their table and captions. */
export const areFilms = (files: readonly { path: string }[]): boolean =>
  files.some(({ path }) => FILM.test(path)) &&
  !files.some(({ path }) => THEIRS.test(path)) &&
  (files.some(({ path }) => SHEET.test(path)) || files.every(({ path }) => path.includes("/") || FILM.test(path) || CAPTION.test(path)));

export interface Filmed {
  project?: { id: string };
  scenes?: number;
  /** The scene they are, one after the other: its time line is what one wants to see. */ cut?: string;
  /** Files without a picture in them. */ left?: string[];
  /** What the kit says of a folder with a table. */ say?: string;
  refused?: { code: string; files?: string[]; lines?: string[] };
}
/** `project`: the one whose board is empty; without it a new one. `tell`: what happens just now. */
export async function bringFilms(
  files: readonly Dropped[],
  {
    project,
    language,
    title = "",
    each = false,
    tell,
  }: { project?: string; language: string; title?: string; /** Each clip a scene of its own. */ each?: boolean; tell(text: string): void },
): Promise<Filmed> {
  const of = crypto.randomUUID().replaceAll("-", "");
  const ask = async (path: string, body: Blob | object) => {
    const file = body instanceof Blob;
    const response = await fetch(`/api/plugins/story/${path}`, {
      method: "POST",
      headers: { "content-type": file ? "application/octet-stream" : "application/json" },
      body: file ? body : JSON.stringify(body),
    });
    const said = await response.json().catch(() => ({}));
    if (!response.ok && !said.refused) throw new Error(said.error ?? String(response.status));
    return said;
  };
  const wanted = files.filter(({ path }) => [FILM, SHEET, CAPTION, PICTURE].some((kind) => kind.test(path)));
  try {
    for (const [n, { path, file }] of wanted.entries()) {
      const at = { name: file.name, n: n + 1, of: wanted.length };
      tell(
        by(language, {
          zh: `正在添加 ${at.n}/${at.of}：${at.name}`,
          en: `Adding ${at.n} of ${at.of}: ${at.name}`,
          ja: `追加中 ${at.n}/${at.of}：${at.name}`,
          ko: `추가 중 ${at.n}/${at.of}: ${at.name}`,
          es: `Añadiendo ${at.n} de ${at.of}: ${at.name}`,
        }),
      );
      await ask(`films?of=${of}&path=${encodeURIComponent(path)}`, file);
    }
    tell(
      by(language, {
        zh: "正在打开…",
        en: "Opening…",
        ja: "開いています…",
        ko: "여는 중…",
        es: "Abriendo…",
      }),
    );
    return await ask(project ? `projects/${encodeURIComponent(project)}/story/films` : "films/story", { of, lang: language, title, each });
  } catch (error) {
    void ask("films/away", { of }).catch(() => {});
    throw error;
  }
}

/** What there is to say of it, nothing when all is there: what a table says of itself, what could not be read, a table's slips row by row. */
export function filmsSay(language: string, { left = [], say, refused }: Filmed): string {
  const names = (list: readonly string[]) => listed(language, list.slice(0, 5)) + (list.length > 5 ? " …" : "");
  if (refused) {
    if (refused.code === "table")
      return [
        by(language, {
          zh: "表格需要修改。请保存后重新拖入文件夹：",
          en: "The table needs a change. Save it and drop the folder again:",
          ja: "表に直すところがあります。保存して、もう一度ここに落としてください：",
          ko: "표에 고칠 곳이 있습니다. 저장한 뒤 다시 놓으세요:",
          es: "Hay que cambiar algo en la tabla. Guárdala y suelta la carpeta otra vez:",
        }),
        ...(refused.lines ?? []),
      ].join("\n");
    const words = {
      no_clips: by(language, {
        zh: "没有视频文件。支持 .mp4 和 .mov。",
        en: "There are no clips in it. Clips can be .mp4 or .mov.",
        ja: "動画が入っていません。動画は .mp4 か .mov で用意してください。",
        ko: "영상이 없습니다. 영상은 .mp4나 .mov로 준비하세요.",
        es: "No hay clips. Los clips pueden ser .mp4 o .mov.",
      }),
      unreadable: by(language, {
        zh: `无法读取以下文件的画面：${names(refused.files ?? [])}。`,
        en: `No picture can be read in: ${names(refused.files ?? [])}.`,
        ja: `映像を読み取れないファイルです：${names(refused.files ?? [])}`,
        ko: `화면을 읽을 수 없는 파일: ${names(refused.files ?? [])}`,
        es: `No se puede leer la imagen de: ${names(refused.files ?? [])}.`,
      }),
      disk_full: by(language, {
        zh: "磁盘空间不足，请清理后重试。",
        en: "The disk is full. Free up some space and try again.",
        ja: "ディスクがいっぱいです。空きを作って、もう一度お試しください。",
        ko: "디스크가 가득 찼습니다. 공간을 비우고 다시 시도하세요.",
        es: "El disco está lleno. Libera espacio y vuelve a intentarlo.",
      }),
      no_ffmpeg: by(language, {
        zh: "此电脑未安装 FFmpeg，无法读取视频。",
        en: "FFmpeg is missing on this computer, so clips cannot be read.",
        ja: "このパソコンに FFmpeg がないため、動画を読めません。",
        ko: "이 컴퓨터에 FFmpeg가 없어 영상을 읽을 수 없습니다.",
        es: "Falta FFmpeg en este ordenador, así que no se pueden leer los clips.",
      }),
    } as Record<string, string>;
    return (
      words[refused.code] ??
      by(language, {
        zh: "添加失败，请重试。",
        en: "They could not be added. Try again.",
        ja: "追加できませんでした。もう一度お試しください。",
        ko: "추가하지 못했습니다. 다시 시도하세요.",
        es: "No se han podido añadir. Vuelve a intentarlo.",
      })
    );
  }
  const out = left.length
    ? by(language, {
        zh: `无法读取画面，未添加：${names(left)}。`,
        en: `Left out, no picture can be read in: ${names(left)}.`,
        ja: `映像を読み取れず、入れていません：${names(left)}`,
        ko: `화면을 읽을 수 없어 빠졌습니다: ${names(left)}`,
        es: `Se han quedado fuera, no se puede leer su imagen: ${names(left)}.`,
      })
    : "";
  return [say, out].filter(Boolean).join(" ");
}
