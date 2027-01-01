/** What a press costs, as it stands on it: the sign of credits and the number, no word. Where the sum is a limit (words and thought) its tip says so. Another currency, with a key of one's own, is written out. */
import { CREDITS, atMost, coins } from '../../plugins/story/coins.mjs';
import { Sign } from './home/Sign.tsx';
import { by, language } from './tongue.ts';

export function Cost({
  sum,
  currency = CREDITS,
  most = false,
  card = false,
  tip: says,
}: {
  sum: number | null | undefined;
  currency?: string;
  most?: boolean;
  /** In the arrow of a card (cards.tsx). */ card?: boolean;
  /** What it is the price of, where that does not stand beside it. */ tip?: string;
}) {
  if (sum === null || sum === undefined) return null;
  const said = coins(sum, currency, language());
  if (currency !== CREDITS)
    return (
      <small className="pm-cost">
        {by({ zh: `约 ${said}`, en: `about ${said}`, ja: `約 ${said}`, ko: `약 ${said}`, es: `unos ${said}` })}
      </small>
    );
  const limit = atMost(sum, currency, language());
  const tip =
    says ??
    (most
      ? by({
          zh: `${limit}，按实际用量扣除`,
          en: `${limit[0]!.toUpperCase()}${limit.slice(1)}, charged by actual use`,
          ja: `${limit}、実際の使用量で消費`,
          ko: `${limit}, 실제 사용량만큼 차감`,
          es: `${limit[0]!.toUpperCase()}${limit.slice(1)}, según el uso real`,
        })
      : said);
  return (
    <small className="pm-cost" title={tip} aria-label={tip} data-cost={most ? 'most' : 'exact'} {...(card ? { 'data-sum': '' } : {})}>
      <Sign name="toll" size={15} />
      {Math.max(0, Math.ceil(sum - 1e-6)).toLocaleString('en-US')}
    </small>
  );
}
