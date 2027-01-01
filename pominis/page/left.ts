/** A page that is loaded anew stops waiting for what the canvas makes; it is made and paid for all the same. Its card says so again and gets it (../web/collected.mjs). */
import * as React from 'react';
import { online } from './online.ts';
import { by } from './tongue.ts';

interface Runs {
  runs: Map<string, { started: number; abort: AbortController }>;
  changed(): void;
  /** The board is read again: it was changed in its file. */ again(): void;
}
const ask = (project: string, what: string) =>
  fetch(`/api/pominis/making/${encodeURIComponent(project)}/${what}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  }).then((res) => (res.ok ? res.json() : null));

/** Online it is fetched without a question. */
export const comesByItself = (project: string) => {
  if (online()) void ask(project, 'bring').catch(() => null);
  return online();
};
export function useLeft(project: string, ready: boolean, { runs, changed, again }: Runs) {
  React.useEffect(() => {
    if (!ready) return;
    void ask(project, 'waiting')
      .then(async (said: { cards?: { node: string; created: number }[] } | null) => {
        const mine = (said?.cards ?? []).filter(({ node }) => !runs.has(`${project}/${node}`));
        if (!mine.length) return;
        const begun = mine.map(({ node, created }) => [`${project}/${node}`, { started: created, abort: new AbortController() }] as const);
        for (const [id, run] of begun) runs.set(id, run);
        changed();
        await ask(project, 'bring').catch(() => null);
        again();
        for (const [id, run] of begun) if (runs.get(id) === run) runs.delete(id);
        changed();
      })
      .catch(() => {});
  }, [project, ready]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Why a card was not made, as our service says it, without the number of an answer before it. */
const SAID: readonly [RegExp, { en: string; zh: string }][] = [
  [
    /protected work|copyright/i,
    {
      en: 'Held back by the model’s provider: it may be too close to a protected work. No credits were used. Change the description or choose another model.',
      zh: '模型服务商未通过审核：内容可能涉及版权。未扣除积分，请修改描述或更换模型。',
    },
  ],
  [
    /does not allow this content/i,
    {
      en: 'The model’s provider does not allow this content. No credits were used. Change the description or choose another model.',
      zh: '模型服务商不支持此内容。未扣除积分，请修改描述或更换模型。',
    },
  ],
  [
    /real-looking person/i,
    {
      en: 'This model does not accept pictures of real-looking people. No credits were used. Choose another model.',
      zh: '此模型不支持含真人样貌的图片。未扣除积分，请更换模型。',
    },
  ],
  [
    /cannot be made right now|cannot be reached right now/i,
    {
      en: 'This model is unavailable right now. No credits were used. Try again later.',
      zh: '此模型暂时不可用。未扣除积分，请稍后再试。',
    },
  ],
];
export const plainly = (said: string | undefined) => {
  if (!said) return said;
  const known = SAID.find(([one]) => one.test(said));
  return known ? by(known[1]) : said.replace(/^Pominis answered \d+: /, '');
};
