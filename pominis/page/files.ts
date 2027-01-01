/** The files of a story by what they are, where a version says what has changed: nobody knows a story.json. */
import { by } from './tongue.ts';

const NAMES: Record<string, Parameters<typeof by<string>>[0]> = {
  'story/outline.json': { zh: '大纲', en: 'The outline', ja: '構成', ko: '개요', es: 'El esquema' },
  'story/story.json': { zh: '故事', en: 'The story', ja: 'ストーリー', ko: '이야기', es: 'La historia' },
  'story/looks.json': { zh: '人物和地点', en: 'People and places', ja: '人物と場所', ko: '인물과 장소', es: 'Personas y lugares' },
  'story/cast.json': { zh: '形象和声音', en: 'Faces and voices', ja: '顔と声', ko: '얼굴과 목소리', es: 'Caras y voces' },
  'story/sound.json': { zh: '音乐和音效', en: 'Music and sounds', ja: '音楽と効果音', ko: '음악과 효과음', es: 'Música y sonidos' },
  '.openfilm/canvas.json': { zh: '画布', en: 'The canvas', ja: 'キャンバス', ko: '캔버스', es: 'El lienzo' },
};
/** Null: no file of ours. */
export function plainFile(path: string): string | null {
  if (/^story\/pictures\/[a-z][a-z0-9_]*\.json$/.test(path))
    return by({ zh: '分镜', en: 'Pictures of a scene', ja: 'シーンの絵コンテ', ko: '장면 콘티', es: 'Imágenes de una escena' });
  return NAMES[path] ? by(NAMES[path]) : null;
}
