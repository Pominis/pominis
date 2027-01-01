/**
 * The genres of Pominis, in the order they are offered, and what they are called: for publishing (publish.mjs, plugins/story/src/publish.tsx) and for the works of
 * the community on the first page (../page/rules.mjs). The website has the same list and the same words (its works.types.ts `KINDS`, messages `Works.kinds`).
 */
export const KINDS = /** @type {const} */ ([
  'funny',
  'love',
  'life',
  'mystery',
  'horror',
  'scifi',
  'tale',
  'action',
  'trip',
  'crime',
  'history',
  'drawn',
]);
/** A story has so many at most. */
export const MOST_KINDS = 2;
/** In the order of `KINDS`. */
export const KIND_NAMES = {
  en: ['Comedy', 'Romance', 'Drama', 'Mystery', 'Horror', 'Sci-fi', 'Fantasy', 'Action', 'Adventure', 'Crime', 'History', 'Animation'],
  zh: ['喜剧', '爱情', '剧情', '悬疑', '恐怖', '科幻', '奇幻', '动作', '冒险', '犯罪', '历史', '动画'],
  ja: ['コメディ', '恋愛', 'ドラマ', 'ミステリー', 'ホラー', 'SF', 'ファンタジー', 'アクション', '冒険', '犯罪', '歴史', 'アニメ'],
  ko: ['코미디', '로맨스', '드라마', '미스터리', '공포', 'SF', '판타지', '액션', '모험', '범죄', '역사', '애니메이션'],
  es: [
    'Comedia',
    'Romance',
    'Drama',
    'Misterio',
    'Terror',
    'Ciencia ficción',
    'Fantasía',
    'Acción',
    'Aventura',
    'Crimen',
    'Historia',
    'Animación',
  ],
};
