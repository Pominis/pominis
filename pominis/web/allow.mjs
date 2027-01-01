/** A yes or a no of the person's, asked on their page: by the Studio on their own computer (plugins.mjs), and online by the online Studio's server, which keeps their connections. */
import { randomUUID } from 'node:crypto';

/** `broadcast(channel, value)` to every page that is open, `anybody()` whether one is: the first answer counts, and nobody there is a no. */
export function asker({ broadcast, anybody }) {
  const waiting = new Map();
  const answer = (id, at) => {
    const done = waiting.get(id);
    if (!done) return;
    waiting.delete(id);
    broadcast('pominis:asked', { id });
    done(at);
  };
  const ask = (question) =>
    new Promise((done) => {
      if (!anybody()) return done(null);
      const id = randomUUID();
      waiting.set(id, done);
      setTimeout(() => answer(id, null), 5 * 60_000).unref();
      broadcast('pominis:ask', { id, ...question });
    });
  return { ask, answer };
}

/** A tool that may change something in a connected service: the person says first, whatever the assistant. */
export const mayChange =
  ({ say, ask }) =>
  async ({ title, toolTitle, input }) =>
    ['once', 'always', 'no'][
      (await ask({
        message: say({
          en: `Allow “${toolTitle}” in ${title}?`,
          zh: `允许在 ${title} 中执行「${toolTitle}」？`,
          ja: `${title} で「${toolTitle}」を許可しますか？`,
          ko: `${title}에서 “${toolTitle}”을(를) 허용할까요?`,
          es: `¿Permitir «${toolTitle}» en ${title}?`,
        }),
        detail: `${say({
          en: 'Requested by the AI. It may change something there.',
          zh: '此操作由 AI 发起，可能修改其中的内容。',
          ja: 'AI が求めています。そこの内容が変わることがあります。',
          ko: 'AI가 요청했습니다. 그곳의 내용이 바뀔 수 있습니다.',
          es: 'Lo pide la IA. Puede cambiar algo allí.',
        })}\n${JSON.stringify(input, null, 1).slice(0, 700)}`,
        buttons: [
          say({ en: 'Allow once', zh: '允许一次', ja: '今回だけ許可', ko: '한 번 허용', es: 'Permitir una vez' }),
          say({
            en: 'Allow while the Studio runs',
            zh: '本次运行期间允许',
            ja: 'Studio を開いている間は許可',
            ko: 'Studio가 열려 있는 동안 허용',
            es: 'Permitir mientras el Studio esté abierto',
          }),
          say({ en: 'No', zh: '不允许', ja: '許可しない', ko: '허용 안 함', es: 'No' }),
        ],
      })) ?? 2
    ];
