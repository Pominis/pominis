/** Whether the Studio stands online, on a machine of ours, and whether somebody only looks at it (../web/server.mjs says it to the page, ../web/shut.mjs what is off then). */
import * as React from 'react';
import { by } from './tongue.ts';

interface There {
  online?: boolean;
  guest?: boolean;
  /** Somebody is signed in and their own Studio is only starting (../web/ipc.js): who, and what they have; `waits`: they have pressed something that needs it. */
  early?: { name: string; credits: number | null; balance: number | null };
  waits?(): boolean;
  /** Signing in over the page, and on at `back`, or where one is (../web/in.js), once `ready`. */ signIn?(
    back?: string,
    ready?: Promise<unknown>,
  ): void;
}
export const there = (): There => (typeof window === 'undefined' ? {} : (window as { openfilmWeb?: There }).openfilmWeb ?? {});
export const online = () => there().online === true;
export const guest = () => there().guest === true;
/** Drawn again when more is known of somebody whose Studio is starting. */
export function useEarly(): { name: string; credits: number | null; balance: number | null; waits: boolean } | null {
  const [, draw] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    window.addEventListener('pominis:early', draw);
    return () => window.removeEventListener('pominis:early', draw);
  }, []);
  const { early, waits } = there();
  return early ? { ...early, waits: waits?.() === true } : null;
}
/** The Studio has not answered for twenty seconds. On one's own computer one starts it again; online there is nothing to do but wait. Empty: it is this computer's. */
export const away = () =>
  online()
    ? by({
        zh: '暂时无法连接 Studio，已完成的内容均已保存。恢复后将自动重新连接。',
        en: 'The Studio cannot be reached at the moment. Everything finished is saved, and this page reconnects by itself.',
        ja: '現在 Studio に接続できません。完成した内容は保存されています。復旧すると自動で再接続します。',
        ko: '지금은 Studio에 연결할 수 없습니다. 완성된 내용은 모두 저장되어 있으며, 복구되면 자동으로 다시 연결됩니다.',
        es: 'Ahora mismo no se puede conectar con el Studio. Todo lo terminado está guardado y esta página se reconecta sola.',
      })
    : '';
