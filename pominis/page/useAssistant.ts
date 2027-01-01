/**
 * Whether somebody can write with the person, for every place that needs one: our box on the first page, one key for everything, a story that
 * waits. What connects one is OpenFilm's (Settings, Agents); only Claude Code that is installed and signed in is used without a press, where
 * nobody else can write.
 */
import * as React from 'react';
import { canWrite, claudeAlone, unsureOf, writerOf, type One } from './assistant.ts';

export interface OwnModel {
  id: string;
  baseUrl: string;
  model: string;
}
type Listed = One & { byok?: { models: OwnModel[] } | null };
interface Agents {
  list(): Promise<Listed[]>;
  connect(id: string): Promise<{ ok: boolean; error?: string }>;
  saveOwnModel?(config: Record<string, unknown>): Promise<{ ok: boolean; code?: string; error?: string }>;
  onChange(heard: (list: Listed[]) => void): () => void;
}
interface Native {
  agents?: Agents;
  localAgents?: { probe?(id: string): Promise<{ ok: boolean; code?: string }> };
}
const native = () => (window as { openfilmNative?: Native }).openfilmNative;
export const agents = () => native()?.agents;
/** OpenFilm's Settings, where one is connected; `models`: what draws, films and speaks. */
export const openAgents = (section: 'agents' | 'models' = 'agents') =>
  window.dispatchEvent(new CustomEvent('openfilm:open-settings', { detail: section }));

/** Whether one that is found can answer. A session is opened and closed again, nothing is sent; the chat does the same for its list of models. */
const asked = new Map<string, Promise<boolean>>();
const answers = (id: string) => {
  const known =
    asked.get(id) ??
    Promise.resolve(native()?.localAgents?.probe?.(id)).then(
      (said) => !(said?.ok === false && said.code === 'sign-in'),
      () => true,
    );
  asked.set(id, known);
  return known;
};
/** Claude Code is used without a press once; who disconnects it in the settings afterwards has chosen. */
const CHOSEN = 'pominis.claude';
/** The one picked last in the menu of the chat, as OpenFilm keeps it (local-agent-store.ts); Claude Code where nobody has. */
const picked = (): string => {
  try {
    return JSON.parse(localStorage.getItem('openfilm.local-agents.v2') ?? 'null')?.picked ?? 'claude';
  } catch {
    return 'claude';
  }
};
const fresh = () => {
  try {
    return localStorage.getItem(CHOSEN) !== '1' && picked() === 'claude';
  } catch {
    return false;
  }
};
/** `ready` null: not known yet. True as well where there is no roster to ask: then theirs says what is wrong. */
export function useAssistant(): { ready: boolean | null; list: Listed[]; /** Who writes a story that is begun now. */ writer: One | null } {
  const [list, set] = React.useState<Listed[] | null>(null);
  const [can, setCan] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => {
    const host = agents();
    if (!host) return undefined;
    let live = true;
    const heard = (now: Listed[]) => {
      if (live) set(now);
    };
    const read = () => void host.list().then(heard, () => {});
    /* back from signing in somewhere else: who could not answer is asked again */
    const back = () => {
      asked.clear();
      setCan((was) => Object.fromEntries(Object.entries(was).filter(([, yes]) => yes)));
      read();
    };
    const stop = host.onChange(heard);
    read();
    window.addEventListener('focus', back);
    return () => {
      live = false;
      stop();
      window.removeEventListener('focus', back);
    };
  }, []);
  const first = fresh();
  const unsure = unsureOf(list ?? [], first)
    .filter((id) => can[id] === undefined)
    .join(' ');
  React.useEffect(() => {
    let live = true;
    for (const id of unsure.split(' ').filter(Boolean))
      void answers(id).then((yes) => {
        if (live) setCan((was) => ({ ...was, [id]: yes }));
      });
    return () => {
      live = false;
    };
  }, [unsure]);
  const claude = list?.find((one) => one.id === 'claude')?.status;
  const use = claudeAlone(list ?? [], can, first);
  React.useEffect(() => {
    if (!use && claude !== 'ready') return;
    try {
      localStorage.setItem(CHOSEN, '1');
    } catch {
      /* until the page is left */
    }
    if (use)
      void agents()
        ?.connect('claude')
        .catch(() => {});
  }, [use, claude]);
  return agents()
    ? { ready: canWrite(list, can, first), list: list ?? [], writer: use ? null : writerOf(list ?? [], picked()) }
    : { ready: true, list: [], writer: null };
}
