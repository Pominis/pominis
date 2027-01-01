/**
 * A story file that is somebody's version of a story one has made: what is new in it and by whom, and one press takes it in, at the choice where
 * it begins (plugins/story/take.mjs). The question is OpenFilm's own window for one (`Ask`, from the first page); the file is only looked at until somebody
 * has answered.
 */
import * as React from 'react';
import { by, told } from './tongue.ts';

type Way = { choice: string; label: string; scenes: number; endings: string[]; there: boolean };
export type Version = { project: { id: string }; title: string; by: string[]; ways: Way[]; wrong: { code: string; name: string } | null };
const WORDS = {
  zh: {
    who: (by: string[]) => by.join('、') || '其他作者',
    fresh: (who: string, title: string) => `${who}为《${title}》写了新的结局`,
    had: (title: string) => `《${title}》已包含此结局`,
    way: (one: Way) =>
      `在「${one.choice}」新增选项“${one.label.replace(/^[“"]|[”"]$/g, '')}”，后续 ${one.scenes} 场${
        one.endings.length ? `，结局为${one.endings.map((name) => `「${name}」`).join('、')}` : ''
      }。`,
    after: (who: string) => `添加后将成为你的故事的一部分，结局注明作者 ${who}。原有内容不变。`,
    wrong: {
      no_choice: (name: string) => `你的故事中已没有「${name}」这个选择，无法添加。`,
      full: (name: string) => `「${name}」已有六个选项，请先移除一个。`,
      no_scene: (name: string) => `它需返回「${name}」，而你的故事中已没有此场景，无法添加。`,
      stuck: () => '添加后观众将在其中中断，因此无法添加。',
    } as Record<string, (name: string) => string>,
    take: '添加到我的项目',
    open: '打开我的项目',
    alone: '单独打开',
    cancel: '取消',
  },
  en: {
    who: (by: string[]) => by.join(' and ') || 'Another author',
    fresh: (who: string, title: string) => `${who} wrote a new ending to “${title}”`,
    had: (title: string) => `“${title}” has this ending already`,
    way: (one: Way) =>
      `At “${one.choice}” there is one more option, “${one.label.replace(/^[“"]|[”"]$/g, '')}”, with ${one.scenes} ${
        one.scenes === 1 ? 'scene' : 'scenes'
      }${one.endings.length ? ` and the ending ${one.endings.map((name) => `“${name}”`).join(', ')}` : ''}.`,
    after: (who: string) => `Once added, it is part of your story, and the ending names ${who}. Nothing of yours is changed.`,
    wrong: {
      no_choice: (name: string) => `Your story no longer has the choice “${name}”, so it cannot be added.`,
      full: (name: string) => `“${name}” has six options already. Remove one first.`,
      no_scene: (name: string) => `It leads back to “${name}”, a scene your story no longer has, so it cannot be added.`,
      stuck: () => 'Viewers would get stuck in it, so it cannot be added.',
    } as Record<string, (name: string) => string>,
    take: 'Add to my story',
    open: 'Open my story',
    alone: 'Open separately',
    cancel: 'Cancel',
  },
};
type Ask = React.ComponentType<{
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  altLabel?: string;
  onAlt?: () => void;
  altDisabled?: boolean;
  confirmDisabled?: boolean;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}>;
export type Came = (typeof WORDS)['zh'];
export function VersionAsk({
  Ask,
  version,
  busy,
  onTake,
  onOpen,
  onAlone,
  onCancel,
}: {
  Ask: Ask;
  version: Version;
  busy: boolean;
  onTake(): void;
  onOpen(): void;
  onAlone(): void;
  onCancel(): void;
}) {
  const w: Came = told('version', WORDS);
  const who = w.who(version.by);
  const fresh = version.ways.filter((one) => !one.there);
  const can = fresh.length > 0 && !version.wrong;
  const rest = !fresh.length ? [] : version.wrong ? [(w.wrong[version.wrong.code] ?? w.wrong.stuck)(version.wrong.name)] : [w.after(who)];
  return (
    <Ask
      open
      title={fresh.length ? w.fresh(who, version.title) : w.had(version.title)}
      description={[...(fresh.length ? fresh : version.ways).map(w.way), ...rest].join(by({ zh: '', en: ' ', ja: '' }))}
      confirmLabel={can ? w.take : w.open}
      altLabel={w.alone}
      onAlt={onAlone}
      altDisabled={busy}
      confirmDisabled={busy}
      cancelLabel={w.cancel}
      onConfirm={can ? onTake : onOpen}
      onCancel={onCancel}
    />
  );
}
