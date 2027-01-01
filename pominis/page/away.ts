/**
 * Online a visitor can look at everything and keep nothing. What they press leads to the sign-in window (../web/in.js); whoever closes it is told the reason where
 * OpenFilm, which knows of no visitors, would say that something has failed and is to be tried again.
 */
import { guest } from './online.ts';
import { by } from './tongue.ts';

const FAULTS = new Set(['libraryPage.failed', 'projects.localProjectFailed']);
const SIGN_IN = {
  zh: '请先登录。',
  en: 'Sign in to do this.',
  ja: 'ログインしてください。',
  ko: '먼저 로그인하세요.',
  es: 'Inicia sesión para hacerlo.',
};
export const reason = (path: string): string | null => (guest() && FAULTS.has(path) ? by(SIGN_IN) : null);
export const orSignIn = (fault: string): string => (guest() ? by(SIGN_IN) : fault);
