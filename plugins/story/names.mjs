/**
 * What the files of a story are called wherever a person reads them, on the page and on the time line: by their place in it, never by the
 * letters and numbers they are kept under. A picture is the scene's third, a voice is its words, a sound or music has a name or a number.
 */

import { by } from './speak.mjs';

/** What a sound is called when its file says it in a word of English ("train-1bae3f2b01d5.m4a"). */
const HEARD = {
  train: { zh: '列车声', en: 'Train', ja: '電車の音', ko: '기차 소리', es: 'Tren' },
  metro: { zh: '地铁声', en: 'Metro', ja: '地下鉄の音', ko: '지하철 소리', es: 'Metro' },
  home: { zh: '室内音乐', en: 'Home', ja: '家の音楽', ko: '집 안의 음악', es: 'Casa' },
  bell: { zh: '铃声', en: 'Bell', ja: 'ベルの音', ko: '종소리', es: 'Campana' },
  ring: { zh: '铃声', en: 'Ringing', ja: '着信音', ko: '벨 소리', es: 'Timbre' },
  phone: { zh: '电话声', en: 'Phone', ja: '電話の音', ko: '전화 소리', es: 'Teléfono' },
  rain: { zh: '雨声', en: 'Rain', ja: '雨の音', ko: '빗소리', es: 'Lluvia' },
  wind: { zh: '风声', en: 'Wind', ja: '風の音', ko: '바람 소리', es: 'Viento' },
  door: { zh: '门声', en: 'Door', ja: 'ドアの音', ko: '문소리', es: 'Puerta' },
  steps: { zh: '脚步声', en: 'Steps', ja: '足音', ko: '발소리', es: 'Pasos' },
  crowd: { zh: '人声', en: 'Crowd', ja: '人の声', ko: '사람들 소리', es: 'Gente' },
  heart: { zh: '心跳', en: 'Heartbeat', ja: '心臓の音', ko: '심장 소리', es: 'Latidos' },
  sea: { zh: '海浪声', en: 'Sea', ja: '波の音', ko: '파도 소리', es: 'Mar' },
  street: { zh: '街道声', en: 'Street', ja: '通りの音', ko: '거리 소리', es: 'Calle' },
  night: { zh: '夜晚环境声', en: 'Night', ja: '夜の音', ko: '밤의 소리', es: 'Noche' },
  theme: { zh: '主题音乐', en: 'Theme', ja: 'テーマ曲', ko: '주제곡', es: 'Tema' },
  piano: { zh: '钢琴', en: 'Piano', ja: 'ピアノ', ko: '피아노', es: 'Piano' },
  tense: { zh: '紧张的音乐', en: 'Tense', ja: '緊張感のある音楽', ko: '긴장된 음악', es: 'Tensa' },
  sad: { zh: '忧伤的音乐', en: 'Sad', ja: '悲しい音楽', ko: '슬픈 음악', es: 'Triste' },
};
const CODED = /(?:^|[-_])[0-9a-f]{5,}(?=\.[a-z0-9]{2,4}$)/i;
/** A file somebody has brought is called as they have called it; one that was made for the story has only a number in its name. */
const calledSo = (path) => {
  const base = (path.split('/').pop() ?? '').replace(/\.[a-z0-9]{2,4}$/i, '');
  return CODED.test(path) || /^assets\/(?:audio\/own|story)\//.test(path) || !/[^\W\d_]|[^\x00-\x7f]/.test(base) ? '' : base;
};
/** @param {any} story @param {string} language in which they are said @param {Record<string, string>} [called] pieces of music and sounds as the story's plan names them, by id @returns {(path: string, name: string) => string} a name a person gave stays */
export function names(story, language, called = {}) {
  const say = (words) => by(language, words);
  const said = new Map();
  const own = story?.languages?.default;
  const put = (path, name) => {
    if (typeof path === 'string' && !said.has(path)) said.set(path, name);
  };
  const heard = (path, otherwise) => {
    const [, kind, id] = /\/(music|sfx|bed)-([a-z][a-z0-9_]*)-[0-9a-f]{8}\.\w+$/.exec(path) ?? [];
    const mine = called[`${kind}-${id}`] ?? called[id ?? ''];
    /* a letter may be a piece of music, and a sound */ if (mine) return mine;
    const word = /([a-z]{3,})/.exec((path.split('/').pop() ?? '').replace(CODED, '').toLowerCase())?.[1];
    return (word && HEARD[word] && say(HEARD[word])) || calledSo(path) || otherwise();
  };
  let music = 0;
  let sounds = 0;
  for (const { item } of Object.values(story?.studio?.music ?? {}))
    if (!said.has(item))
      put(
        item,
        heard(item, () => `${say({ zh: '音乐', en: 'Music', ja: '音楽', ko: '음악', es: 'Música' })} ${(music += 1)}`),
      );
  for (const [scene, clip] of Object.entries(story?.studio?.clips ?? {})) {
    const at = scene.toUpperCase();
    (clip.pictures ?? []).forEach((one, n) => {
      const name = say({
        zh: `${at} 第 ${n + 1} 张图`,
        en: `${at} picture ${n + 1}`,
        ja: `${at} 画像 ${n + 1}`,
        ko: `${at} 그림 ${n + 1}`,
        es: `${at} imagen ${n + 1}`,
      });
      put(one.item, name);
      put(one.video, name + say({ zh: '，动态', en: ', moving', ja: '、動く', ko: ', 움직임', es: ', en movimiento' }));
      for (const other of Object.values(one.items ?? {})) put(other, name);
    });
    for (const [spoken, lines] of Object.entries(clip.voices ?? {}))
      for (const [line, path] of Object.entries(lines)) put(path, spoken === own ? line : `${line} (${spoken.toUpperCase()})`);
    put(clip.cut?.item, `${at} ${say({ zh: '剪辑版', en: 'as cut', ja: '編集版', ko: '편집본', es: 'montada' })}`);
    for (const one of clip.sounds ?? [])
      if (!said.has(one.item))
        put(
          one.item,
          heard(one.item, () => `${say({ zh: '音效', en: 'Sound', ja: '効果音', ko: '효과음', es: 'Sonido' })} ${(sounds += 1)}`),
        );
  }
  return (path, name) =>
    said.get(path) ??
    (CODED.test(name) ? heard(path, () => say({ zh: '未命名', en: 'No name', ja: '名前なし', ko: '이름 없음', es: 'Sin nombre' })) : name);
}

const OURS = /^assets\/image\/([a-z][a-z0-9_]*)-p([0-9a-z][0-9a-z_-]*?)-([0-9a-f]{8})(?:-[0-9a-z-]+)?\.\w+$/;
/** Which planned picture a file is, and what it was drawn from; also when it was drawn again since. Null: somebody else's. */
export function pictureOf(path) {
  const found = OURS.exec(path ?? '');
  return found ? { key: `${found[1]}.${found[2]}`, scene: found[1], id: found[2], from: found[3] } : null;
}
