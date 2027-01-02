/**
 * On a telephone the website's bar at the foot, with its five places and its measures (its Shell.tsx): the Studio is the one in the middle, where one makes.
 * Online only, and out of a project, which has the whole window (bar.css).
 */
import { createPortal } from 'react-dom';
import { BRAND } from '../../brand.mjs';
import { online } from '../online.ts';
import { by } from '../tongue.ts';
import { sitePage } from './Films.tsx';
import { Sign, type SignName } from './Sign.tsx';

const SAY = {
  home: { zh: '首页', en: 'Home', ja: 'ホーム', ko: '홈', es: 'Inicio' },
  explore: { zh: '发现', en: 'Explore', ja: '見つける', ko: '탐색', es: 'Explorar' },
  make: { zh: '创作', en: 'Create', ja: '作る', ko: '만들기', es: 'Crear' },
  following: { zh: '关注', en: 'Following', ja: 'フォロー中', ko: '팔로잉', es: 'Siguiendo' },
  you: { zh: '我的', en: 'You', ja: 'マイページ', ko: '내 페이지', es: 'Tú' },
  places: { zh: '主要', en: 'Main', ja: 'メイン', ko: '주요', es: 'Principal' },
};
const PLACES: [keyof typeof SAY, string, SignName][] = [
  ['home', '', 'home'],
  ['explore', '/w/explore', 'explore'],
  ['following', '/w/following', 'subscriptions'],
  ['you', '/w/me', 'account_circle'],
];

export function Foot() {
  if (!BRAND.site || !online()) return null;
  const places = PLACES.map(([id, path, sign]) => (
    <a key={id} href={sitePage(path)}>
      <Sign name={sign} />
      <span>{by(SAY[id])}</span>
    </a>
  ));
  return createPortal(
    <nav className="pmb-tabs" aria-label={by(SAY.places)}>
      {places.slice(0, 2)}
      <a href="/" aria-current="page" aria-label={by(SAY.make)}>
        <i>
          <Sign name="add" />
        </i>
      </a>
      {places.slice(2)}
    </nav>,
    document.body,
  );
}
