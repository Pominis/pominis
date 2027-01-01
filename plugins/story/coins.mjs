/** A sum as people read it: "$2.95", "412 credits". The credits are those of one's Pominis account, whole ones; `language`: the one it is said in. */
import { by } from './speak.mjs';
const SIGNS = { USD: '$', CNY: '¥' };
export const CREDITS = 'credits';
export const coins = (sum, currency, language = 'en', places = 2) => {
  if (currency !== CREDITS) return `${SIGNS[currency] ?? `${currency} `}${sum.toFixed(places)}`;
  const whole = Math.max(0, Math.ceil(sum - 1e-6));
  const one = whole === 1;
  return `${whole.toLocaleString('en-US')} ${by(language, {
    en: one ? 'credit' : 'credits',
    zh: '积分',
    ja: 'クレジット',
    ko: '크레딧',
    es: one ? 'crédito' : 'créditos',
  })}`;
};
/** Words and thought: what they come to is known afterwards, so the most is said; what has a price stands as the bare sum. */
export const atMost = (sum, currency, language = 'en') => {
  const said = coins(sum, currency, language);
  return by(language, { en: `up to ${said}`, zh: `最多 ${said}`, ja: `最大 ${said}`, ko: `최대 ${said}`, es: `hasta ${said}` });
};
/** Whole credits that are missing for this; 0: there are enough, or nobody knows. */
export const lacking = (need, have) => (need == null || have == null ? 0 : Math.max(0, Math.ceil(need - 1e-6) - Math.floor(have)));
/**
 * Everything was left to the AI: what the very next thing takes, never the sum of all that is to come. Pictures and voices are paid and kept one by one, so it is one of them;
 * half an answer is of no use, so of words it is what is said for that step. `at`: { now (plan.mjs), pictures (money/story.mjs), turns (money/turns.mjs) }. Null: nobody says it.
 */
export function nextTakes({ now, pictures, turns }) {
  const { run, offers = {} } = pictures ?? {};
  const each = (sum, things) => (sum == null || !things ? null : sum / things);
  if (run?.state === 'stopped' && run.left > 0) return run.currency === CREDITS ? each(run.rest, run.left) : null;
  const offer = offers[now];
  if (offer && !offer.blocked)
    return offer.currency === CREDITS ? each(offer.amount, offer.count + offer.voices + offer.music + offer.sounds) : null;
  return turns?.[{ outline: 'outline', story: 'write' }[now] ?? (now ? 'plans' : 'look')] ?? null;
}
/** What was paid ({ sum, currency, more }): a story can be made with the account and with a key of one's own. */
export const paidIn = ({ sum, currency, more = [] }, language = 'en') =>
  [{ sum, currency }, ...more]
    .filter((one, n) => one.sum > 0 || (n === 0 && !more.length))
    .map((one) => coins(one.currency === CREDITS || one.sum <= 0 ? one.sum : Math.max(0.01, one.sum), one.currency, language))
    .join(' + ');
