export const CREDITS: "credits";
export function coins(sum: number, currency: string, language?: string, places?: number): string;
export function paidIn(paid: { sum: number; currency: string; more?: { sum: number; currency: string }[] }, language?: string): string;
export function lacking(need: number | null | undefined, have: number | null | undefined): number;
type Lot = { currency: string; amount: number | null; count: number; voices: number; music: number; sounds: number; blocked: string | null };
export function nextTakes(at: {
  now: string | null;
  pictures: {
    run: { state: string; left: number; rest?: number | null; currency: string } | null;
    offers: Partial<Record<string, Lot | null>>;
  } | null;
  turns: { outline: number; write: number; plans: number; look: number } | null | undefined;
}): number | null;
/** "up to 20 credits": of words and thought, whose sum is known afterwards. */
export const atMost: (sum: number, currency: string, language?: string) => string;
