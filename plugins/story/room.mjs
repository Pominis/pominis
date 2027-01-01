/** Whether the disk holds what is to be drawn: OpenFilm's export window warns and goes on, and says so when it is too late; what we begin ourselves does not begin then. */
import { stat, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { by } from './speak.mjs';
/** macOS lays aside on the disk what no longer fits into the memory, and drawing a film needs much of that: seen on a Mac with 8 GB, about 4 GB for three minutes. */
/** Online the film is drawn in the page of whoever wants it: here only its time line is written, and it is not their disk that is full (../../pominis/web/out.mjs). */
const ONLINE = Boolean(process.env.POMINIS_OUT);
const SPARE = ONLINE ? 2e8 : 2e9;
/** Null when there is room, else { free, need } in bytes. `files`: what an editor's draft takes along, of the project; `seconds`: how long the film is. */
export async function noRoom(root, { files = [], seconds = 0 } = {}, free = null) {
  free ??= await statfs(root).then(
    (disk) => disk.bavail * disk.bsize,
    () => null,
  );
  if (free === null) return null;
  const sizes = await Promise.all(
    [...new Set(files)].map((file) =>
      stat(join(root, file)).then(
        (one) => one.size,
        () => 0,
      ),
    ),
  );
  const need = SPARE + sizes.reduce((sum, one) => sum + one, 0) + (ONLINE ? 0 : seconds * 2e6);
  return free < need ? { free, need } : null;
}
export const inWords = ({ free, need }, language) => {
  if (ONLINE)
    return by(language, {
      zh: '暂时无法导出，请稍后重试。',
      en: 'Exporting is not possible right now. Try again in a few minutes.',
      ja: 'ただいま書き出せません。しばらくしてからもう一度お試しください。',
      ko: '지금은 내보낼 수 없습니다. 잠시 후 다시 시도하세요.',
      es: 'Ahora no se puede exportar. Inténtalo de nuevo en unos minutos.',
    });
  const gb = (bytes) => `${(bytes / 1e9).toFixed(1)} GB`;
  return by(language, {
    zh: `磁盘剩余 ${gb(free)}，生成此视频需要 ${gb(need)} 可用空间。请清理后重试。`,
    en: `The disk has ${gb(free)} left, and this video needs ${gb(need)}. Free up some space and try again.`,
    ja: `ディスクの空きは ${gb(free)} だけです。この動画を書き出すには ${gb(
      need,
    )} の空きが必要です。空きを作って、もう一度押してください。`,
    ko: `디스크에 ${gb(free)}만 남아 있습니다. 이 영상을 만들려면 ${gb(need)}가 비어 있어야 합니다. 공간을 비우고 다시 누르세요.`,
    es: `En el disco solo quedan ${gb(free)}, y para generar este vídeo hacen falta ${gb(need)} libres. Haz sitio y pulsa otra vez.`,
  });
};
