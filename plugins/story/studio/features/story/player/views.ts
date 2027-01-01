/**
 * Presentational pieces of the story player: the choice overlay, cards, the
 * end and error screens, captions, the safe-area guide and status controls.
 * Props in, elements out, no state. Written with createElement (not JSX) so
 * that tests can render them with react-dom/server under plain Node, and so
 * the Story page's inspector preview can reuse the exact overlay the viewer
 * sees. Class names all start with `psp-` (story-player.css).
 */
import { isSeen, linesOf, shownLine, wordsUnder, type Line, type Names } from "../core/lines.ts";
import { leastOf, type CaptionLook } from "../core/look.ts";
import {
  createElement as h,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import type { OpenChoice, PlaybackEnding } from "../core/playback.ts";
import { TIMEOUT } from "../core/index.ts";
import { formatLabel, type PlayerLabels } from "./labels.ts";
import { captionRows, phrases } from "./phrases.ts";
import { placeSpots } from "./layout.ts";

type Style = CSSProperties & Record<`--${string}`, string | number>;

/** Material Symbols (Google, Apache License 2.0), rounded, filled, the cut for 24 px: the family of the signs on the platform's pages. */
const ICONS = {
  talk: "M4 4H20Q20.83 4 21.41 4.59Q22 5.18 22 6V16Q22 16.83 21.41 17.41Q20.83 18 20 18H7L3.7 21.3Q3.23 21.78 2.61 21.52Q2 21.27 2 20.6V6Q2 5.18 2.59 4.59Q3.18 4 4 4ZM6.5 8V10H17.5V8ZM6.5 12V14H13.5V12Z",
  play: "M7.52 17.8V6.2Q7.52 5.73 7.86 5.41Q8.19 5.08 8.64 5.08Q8.78 5.08 8.93 5.13Q9.09 5.17 9.23 5.25L18.36 11.05Q18.61 11.22 18.73 11.47Q18.86 11.72 18.86 12Q18.86 12.28 18.73 12.53Q18.61 12.78 18.36 12.95L9.23 18.75Q9.09 18.83 8.93 18.87Q8.78 18.92 8.64 18.92Q8.19 18.92 7.86 18.59Q7.52 18.27 7.52 17.8Z",
  pause:
    "M16.48 19.84Q15.56 19.84 14.9 19.18Q14.24 18.52 14.24 17.6V6.4Q14.24 5.48 14.9 4.82Q15.56 4.16 16.48 4.16Q17.4 4.16 18.06 4.82Q18.72 5.48 18.72 6.4V17.6Q18.72 18.52 18.06 19.18Q17.4 19.84 16.48 19.84ZM7.52 19.84Q6.6 19.84 5.94 19.18Q5.28 18.52 5.28 17.6V6.4Q5.28 5.48 5.94 4.82Q6.6 4.16 7.52 4.16Q8.44 4.16 9.1 4.82Q9.76 5.48 9.76 6.4V17.6Q9.76 18.52 9.1 19.18Q8.44 19.84 7.52 19.84Z",
  soundOff:
    "M16.78 19.57Q16.5 19.75 16.23 19.9Q15.95 20.05 15.65 20.18Q15.28 20.35 14.89 20.18Q14.5 20 14.35 19.6Q14.2 19.23 14.39 18.86Q14.58 18.5 14.95 18.32Q15.05 18.27 15.14 18.23Q15.23 18.18 15.33 18.12L12 14.8V17.57Q12 18.25 11.39 18.51Q10.78 18.77 10.3 18.3L7 15H4Q3.58 15 3.29 14.71Q3 14.42 3 14V10Q3 9.57 3.29 9.29Q3.58 9 4 9H6.2L2.1 4.9Q1.83 4.62 1.83 4.2Q1.83 3.77 2.1 3.5Q2.38 3.22 2.8 3.22Q3.23 3.22 3.5 3.5L20.5 20.5Q20.78 20.77 20.78 21.2Q20.78 21.62 20.5 21.9Q20.23 22.18 19.8 22.18Q19.38 22.18 19.1 21.9ZM19 11.97Q19 9.9 17.9 8.19Q16.8 6.47 14.95 5.62Q14.58 5.45 14.4 5.09Q14.23 4.72 14.35 4.35Q14.5 3.95 14.89 3.77Q15.28 3.6 15.68 3.77Q18.1 4.85 19.55 7.05Q21 9.25 21 11.97Q21 12.8 20.85 13.61Q20.7 14.42 20.43 15.17Q20.23 15.72 19.81 15.86Q19.4 16 19.05 15.88Q18.7 15.75 18.49 15.43Q18.28 15.1 18.48 14.67Q18.75 14.02 18.88 13.36Q19 12.7 19 11.97ZM14.78 8.42Q15.6 8.95 16.05 10Q16.5 11.05 16.5 12Q16.5 12.12 16.5 12.25Q16.5 12.38 16.48 12.5Q16.43 12.82 16.12 12.92Q15.83 13.02 15.58 12.77L14.3 11.5Q14.15 11.35 14.07 11.16Q14 10.97 14 10.77V8.85Q14 8.55 14.26 8.41Q14.53 8.27 14.78 8.42ZM9.75 6.95Q9.6 6.8 9.6 6.6Q9.6 6.4 9.75 6.25L10.3 5.7Q10.78 5.22 11.39 5.49Q12 5.75 12 6.43V8Q12 8.35 11.7 8.47Q11.4 8.6 11.15 8.35Z",
  replay:
    "M3 13Q3 12.57 3.29 12.29Q3.58 12 4 12Q4.42 12 4.71 12.29Q5 12.57 5 13Q5 15.92 7.04 17.96Q9.08 20 12 20Q14.93 20 16.96 17.96Q19 15.92 19 13Q19 10.07 16.96 8.04Q14.93 6 12 6H11.85L12.7 6.85Q13 7.15 12.99 7.55Q12.98 7.95 12.7 8.25Q12.4 8.55 11.99 8.56Q11.58 8.57 11.28 8.27L8.7 5.7Q8.4 5.4 8.4 5Q8.4 4.6 8.7 4.3L11.28 1.72Q11.58 1.42 11.99 1.44Q12.4 1.45 12.7 1.75Q12.98 2.05 12.99 2.45Q13 2.85 12.7 3.15L11.85 4H12Q13.88 4 15.51 4.71Q17.15 5.43 18.36 6.64Q19.58 7.85 20.29 9.49Q21 11.12 21 13Q21 14.88 20.29 16.51Q19.58 18.15 18.36 19.36Q17.15 20.57 15.51 21.29Q13.88 22 12 22Q10.12 22 8.49 21.29Q6.85 20.57 5.64 19.36Q4.42 18.15 3.71 16.51Q3 14.88 3 13Z",
  close:
    "M12 13.4 7.1 18.3Q6.83 18.57 6.4 18.57Q5.98 18.57 5.7 18.3Q5.43 18.02 5.43 17.6Q5.43 17.18 5.7 16.9L10.6 12L5.7 7.1Q5.43 6.82 5.43 6.4Q5.43 5.97 5.7 5.7Q5.98 5.43 6.4 5.43Q6.83 5.43 7.1 5.7L12 10.6L16.9 5.7Q17.18 5.43 17.6 5.43Q18.03 5.43 18.3 5.7Q18.57 5.97 18.57 6.4Q18.57 6.82 18.3 7.1L13.4 12L18.3 16.9Q18.57 17.18 18.57 17.6Q18.57 18.02 18.3 18.3Q18.03 18.57 17.6 18.57Q17.18 18.57 16.9 18.3Z",
  back: "M10.8 12 14.7 15.9Q14.98 16.18 14.98 16.6Q14.98 17.02 14.7 17.3Q14.43 17.57 14 17.57Q13.58 17.57 13.3 17.3L8.7 12.7Q8.55 12.55 8.49 12.38Q8.43 12.2 8.43 12Q8.43 11.8 8.49 11.62Q8.55 11.45 8.7 11.3L13.3 6.7Q13.58 6.43 14 6.43Q14.43 6.43 14.7 6.7Q14.98 6.97 14.98 7.4Q14.98 7.82 14.7 8.1Z",
  auto: "M16.5 17V7Q16.5 6.57 16.79 6.29Q17.07 6 17.5 6Q17.93 6 18.21 6.29Q18.5 6.57 18.5 7V17Q18.5 17.43 18.21 17.71Q17.93 18 17.5 18Q17.07 18 16.79 17.71Q16.5 17.43 16.5 17ZM5.5 16.12V7.88Q5.5 7.43 5.8 7.15Q6.1 6.88 6.5 6.88Q6.62 6.88 6.78 6.9Q6.93 6.93 7.05 7.02L13.25 11.17Q13.48 11.32 13.59 11.54Q13.7 11.75 13.7 12Q13.7 12.25 13.59 12.46Q13.48 12.67 13.25 12.82L7.05 16.98Q6.93 17.07 6.78 17.1Q6.62 17.12 6.5 17.12Q6.1 17.12 5.8 16.85Q5.5 16.57 5.5 16.12Z",
  on: "M11.3 14.7 6.7 10.1Q6.43 9.82 6.43 9.4Q6.43 8.97 6.7 8.7Q6.98 8.42 7.4 8.42Q7.83 8.42 8.1 8.7L12 12.6L15.9 8.7Q16.18 8.42 16.6 8.42Q17.03 8.42 17.3 8.7Q17.57 8.97 17.57 9.4Q17.57 9.82 17.3 10.1L12.7 14.7Q12.55 14.85 12.38 14.91Q12.2 14.97 12 14.97Q11.8 14.97 11.62 14.91Q11.45 14.85 11.3 14.7Z",
  sound:
    "M19 11.97Q19 9.9 17.9 8.19Q16.8 6.47 14.95 5.62Q14.58 5.45 14.4 5.09Q14.23 4.72 14.35 4.35Q14.5 3.95 14.89 3.77Q15.28 3.6 15.68 3.77Q18.1 4.85 19.55 7.06Q21 9.27 21 11.97Q21 14.67 19.55 16.89Q18.1 19.1 15.68 20.18Q15.28 20.35 14.89 20.18Q14.5 20 14.35 19.6Q14.23 19.23 14.4 18.86Q14.58 18.5 14.95 18.32Q16.8 17.48 17.9 15.76Q19 14.05 19 11.97ZM7 15H4Q3.58 15 3.29 14.71Q3 14.42 3 14V10Q3 9.57 3.29 9.29Q3.58 9 4 9H7L10.3 5.7Q10.78 5.22 11.39 5.49Q12 5.75 12 6.43V17.57Q12 18.25 11.39 18.51Q10.78 18.77 10.3 18.3ZM16.5 12Q16.5 13.05 16.02 13.99Q15.55 14.92 14.78 15.53Q14.53 15.67 14.26 15.54Q14 15.4 14 15.1V8.85Q14 8.55 14.26 8.41Q14.53 8.27 14.78 8.42Q15.55 9.05 16.02 10Q16.5 10.95 16.5 12Z",
  captions:
    "M5 20Q4.17 20 3.59 19.41Q3 18.82 3 18V6Q3 5.18 3.59 4.59Q4.17 4 5 4H19Q19.83 4 20.41 4.59Q21 5.18 21 6V18Q21 18.82 20.41 19.41Q19.83 20 19 20ZM7 15H10Q10.43 15 10.71 14.71Q11 14.42 11 14V13.5Q11 13.27 10.85 13.12Q10.7 12.97 10.48 12.97H10.03Q9.8 12.97 9.65 13.12Q9.5 13.27 9.5 13.5Q9.5 13.5 9.5 13.5Q9.5 13.5 9.5 13.5H7.5Q7.5 13.5 7.5 13.5Q7.5 13.5 7.5 13.5V10.5Q7.5 10.5 7.5 10.5Q7.5 10.5 7.5 10.5H9.5Q9.5 10.5 9.5 10.5Q9.5 10.5 9.5 10.5Q9.5 10.72 9.65 10.88Q9.8 11.02 10.03 11.02H10.48Q10.7 11.02 10.85 10.88Q11 10.72 11 10.5V10Q11 9.57 10.71 9.29Q10.43 9 10 9H7Q6.58 9 6.29 9.29Q6 9.57 6 10V14Q6 14.42 6.29 14.71Q6.58 15 7 15ZM17 9H14Q13.58 9 13.29 9.29Q13 9.57 13 10V14Q13 14.42 13.29 14.71Q13.58 15 14 15H17Q17.43 15 17.71 14.71Q18 14.42 18 14V13.5Q18 13.27 17.85 13.12Q17.7 12.97 17.48 12.97H17.03Q16.8 12.97 16.65 13.12Q16.5 13.27 16.5 13.5Q16.5 13.5 16.5 13.5Q16.5 13.5 16.5 13.5H14.5Q14.5 13.5 14.5 13.5Q14.5 13.5 14.5 13.5V10.5Q14.5 10.5 14.5 10.5Q14.5 10.5 14.5 10.5H16.5Q16.5 10.5 16.5 10.5Q16.5 10.5 16.5 10.5Q16.5 10.72 16.65 10.88Q16.8 11.02 17.03 11.02H17.48Q17.7 11.02 17.85 10.88Q18 10.72 18 10.5V10Q18 9.57 17.71 9.29Q17.43 9 17 9Z",
  wide: "M3.6 18Q2.61 18 1.91 17.29Q1.2 16.59 1.2 15.6V8.4Q1.2 7.41 1.91 6.71Q2.61 6 3.6 6H20.4Q21.39 6 22.09 6.71Q22.8 7.41 22.8 8.4V15.6Q22.8 16.59 22.09 17.29Q21.39 18 20.4 18ZM3.6 15.6H20.4Q20.4 15.6 20.4 15.6Q20.4 15.6 20.4 15.6V8.4Q20.4 8.4 20.4 8.4Q20.4 8.4 20.4 8.4H3.6Q3.6 8.4 3.6 8.4Q3.6 8.4 3.6 8.4V15.6Q3.6 15.6 3.6 15.6Q3.6 15.6 3.6 15.6ZM3.6 15.6Q3.6 15.6 3.6 15.6Q3.6 15.6 3.6 15.6V8.4Q3.6 8.4 3.6 8.4Q3.6 8.4 3.6 8.4Q3.6 8.4 3.6 8.4Q3.6 8.4 3.6 8.4V15.6Q3.6 15.6 3.6 15.6Q3.6 15.6 3.6 15.6Z",
  narrow:
    "M3.6 20.4Q2.61 20.4 1.91 19.7Q1.2 18.99 1.2 18V6Q1.2 5.01 1.91 4.3Q2.61 3.6 3.6 3.6H20.4Q21.39 3.6 22.09 4.3Q22.8 5.01 22.8 6V18Q22.8 18.99 22.09 19.7Q21.39 20.4 20.4 20.4ZM3.6 18H20.4Q20.4 18 20.4 18Q20.4 18 20.4 18V6Q20.4 6 20.4 6Q20.4 6 20.4 6H3.6Q3.6 6 3.6 6Q3.6 6 3.6 6V18Q3.6 18 3.6 18Q3.6 18 3.6 18ZM3.6 18Q3.6 18 3.6 18Q3.6 18 3.6 18V6Q3.6 6 3.6 6Q3.6 6 3.6 6Q3.6 6 3.6 6Q3.6 6 3.6 6V18Q3.6 18 3.6 18Q3.6 18 3.6 18Z",
  full: "M5 19H7Q7.43 19 7.71 19.29Q8 19.57 8 20Q8 20.43 7.71 20.71Q7.43 21 7 21H4Q3.58 21 3.29 20.71Q3 20.43 3 20V17Q3 16.57 3.29 16.29Q3.58 16 4 16Q4.42 16 4.71 16.29Q5 16.57 5 17ZM19 19V17Q19 16.57 19.29 16.29Q19.58 16 20 16Q20.43 16 20.71 16.29Q21 16.57 21 17V20Q21 20.43 20.71 20.71Q20.43 21 20 21H17Q16.57 21 16.29 20.71Q16 20.43 16 20Q16 19.57 16.29 19.29Q16.57 19 17 19ZM5 5V7Q5 7.43 4.71 7.71Q4.42 8 4 8Q3.58 8 3.29 7.71Q3 7.43 3 7V4Q3 3.57 3.29 3.29Q3.58 3 4 3H7Q7.43 3 7.71 3.29Q8 3.57 8 4Q8 4.42 7.71 4.71Q7.43 5 7 5ZM19 5H17Q16.57 5 16.29 4.71Q16 4.42 16 4Q16 3.57 16.29 3.29Q16.57 3 17 3H20Q20.43 3 20.71 3.29Q21 3.57 21 4V7Q21 7.43 20.71 7.71Q20.43 8 20 8Q19.58 8 19.29 7.71Q19 7.43 19 7Z",
  lock: "M6 22Q5.18 22 4.59 21.41Q4 20.82 4 20V10Q4 9.17 4.59 8.59Q5.18 8 6 8H7V6Q7 3.92 8.46 2.46Q9.93 1 12 1Q14.08 1 15.54 2.46Q17 3.92 17 6V8H18Q18.82 8 19.41 8.59Q20 9.17 20 10V20Q20 20.82 19.41 21.41Q18.82 22 18 22ZM14 15Q14 14.17 13.41 13.59Q12.83 13 12 13Q11.18 13 10.59 13.59Q10 14.17 10 15Q10 15.82 10.59 16.41Q11.18 17 12 17Q12.83 17 13.41 16.41Q14 15.82 14 15ZM9 8H15V6Q15 4.75 14.12 3.88Q13.25 3 12 3Q10.75 3 9.88 3.88Q9 4.75 9 6Z",
} as const;

export function Icon({ name }: { name: keyof typeof ICONS }): ReactElement {
  return h(
    "svg",
    { className: "psp-icon", viewBox: "0 0 24 24", "aria-hidden": true, focusable: "false" },
    h("path", { d: ICONS[name], fill: "currentColor" }),
  );
}

// ---------------------------------------------------------------- choice

export interface ChoiceViewProps {
  choice: OpenChoice;
  labels: PlayerLabels;
  /** The option just decided, highlighted while the cut happens; the timer is gone then. */
  pickedId?: string | null;
  /** Fading out. */
  leaving?: boolean;
  onPick?: (optionId: string) => void;
  /** Options this viewer has picked in an earlier viewing: "c1.a". */
  before?: readonly string[];
  /** A small word under an option, by its name: "c1.a". */
  notes?: Readonly<Record<string, string>>;
  /** Id of the hint line (the group is described by it). */
  hintId?: string;
}

/** A question longer than this gets smaller letters, so that the options stay in sight. */
const LONG_PROMPT = 90;

/** Fraction of the timer used (0..1): the fill on the option the timer will take. */
export function timerFraction(choice: OpenChoice): number {
  if (!(choice.totalSeconds > 0)) return 1;
  return Math.min(1, Math.max(0, 1 - choice.secondsLeft / choice.totalSeconds));
}

/** So long before the end the option the timer will take lights up. */
const SOON_SECONDS = 3;

/** Between a button on the picture and the edge of the stage. */
const EDGE = 10;

/** A row ends between two words, behind a hyphen or a slash, and in Chinese, Japanese or Thai where no space stands; what is left has to stay whole. */
const WHOLE =
  /[^\s\u00ad\u200b/\p{Pd}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]{2,}/gu;
const isBroken = (label: HTMLElement): boolean => {
  const texts = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
  for (let text = texts.nextNode(); text; text = texts.nextNode())
    for (const { 0: word, index } of text.nodeValue!.matchAll(WHOLE)) {
      const range = document.createRange();
      range.setStart(text, index);
      range.setEnd(text, index + word.length);
      const rows = [...range.getClientRects()];
      if (rows.some(({ top }) => Math.abs(top - rows[0].top) > 2)) return true;
    }
  return false;
};

/**
 * Puts the options that have a place on the picture there: measured, because a button is as large as its text. Where they do not fit, or a word
 * would be broken, first with smaller letters, for a place may say whom an answer means; and then in a list.
 */
function placeOptions(choice: HTMLElement): void {
  const buttons = [...choice.querySelectorAll<HTMLElement>(".psp-option[data-place]")];
  const [stage, zone] = [choice.closest<HTMLElement>(".psp-stage"), choice.closest<HTMLElement>(".psp-zone")];
  const picture = stage?.querySelector<HTMLElement>(".psp-media") ?? stage;
  const list = choice.querySelector<HTMLElement>(".psp-options");
  if (!buttons.length || !stage || !zone || !picture || !list) return;
  /** So many stand in the list, and it has rows for them. */
  const listed = (n: number) => void (list.dataset.count = String(n));
  delete choice.dataset.crowded;
  listed(list.childElementCount - buttons.length);
  const top = zone.offsetTop;
  const seen = (axis: "x" | "y") => Number(getComputedStyle(stage).getPropertyValue(`--psp-seen-${axis}`)) || 1;
  const [seenX, seenY] = [seen("x"), seen("y")];
  const find = () => {
    if (buttons.some(isBroken)) return null;
    const spots = buttons.map((button) => {
      const [x, y] = button.dataset.place!.split(" ").map(Number);
      // the place counts on the whole picture, of which the stage may show a little less
      return {
        x: stage.clientWidth * (0.5 + (x - 0.5) / seenX) - EDGE,
        y: picture.offsetTop + picture.clientHeight * (0.5 + (y - 0.5) / seenY) - top,
        width: button.offsetWidth,
        height: button.offsetHeight,
      };
    });
    // the question and the options without a place stand below
    const below = choice.offsetHeight ? choice.offsetHeight + 12 : 0;
    return placeSpots(spots, { width: zone.clientWidth - 2 * EDGE, height: zone.clientHeight - below });
  };
  delete choice.dataset.fine;
  let found = find();
  if (!found) {
    choice.dataset.fine = "true";
    found = find();
  }
  if (!found) {
    delete choice.dataset.fine;
    choice.dataset.crowded = "true";
    listed(list.childElementCount);
  }
  buttons.forEach((button, index) => {
    button.style.left = found ? `${found[index].x + EDGE}px` : "";
    button.style.top = found ? `${found[index].y}px` : "";
  });
}

/** No word of an answer is broken: where one is, the letters are smaller, and then fewer answers stand beside each other. */
function keepWords(choice: HTMLElement): void {
  const list = choice.querySelector<HTMLElement>(".psp-options");
  if (!list) return;
  const labels = [...list.querySelectorAll<HTMLElement>(".psp-option-label")];
  const broken = () => labels.some(isBroken);
  const columns = (n: number) => {
    list.style.gridTemplate = n ? `none / repeat(${n}, minmax(0, 1fr))` : "";
    list.style.gridAutoFlow = n ? "row" : "";
    if (n === 1) list.dataset.rows = "true";
    else delete list.dataset.rows;
  };
  delete list.dataset.fine;
  columns(0);
  if (!broken()) return;
  list.dataset.fine = "true";
  // three rows at most: an answer out of sight is worse than a word in two pieces
  const least = Math.ceil(labels.length / 3);
  for (let n = getComputedStyle(list).gridTemplateColumns.split(" ").length - 1; n >= least && broken(); n -= 1) columns(n);
}

/** Up to so many seconds one acts and does not read: a finger counts as it comes down, not as it leaves, and beside the button too. */
export const QUICK_SECONDS = 3;
export const isQuick = (choice: OpenChoice): boolean => choice.timed && choice.totalSeconds <= QUICK_SECONDS;
/** How far beside a button on the picture a finger still means it: one taps the drawer and not the word on it. Alone it has more room. */
const REACH = { one: 96, more: 40 };
/** A finger beside a button means it only when the options have been there for a moment; on the button it counts after the 0.3 s of the format. */
export const BESIDE_AFTER_MS = 600;
/** The option on the picture that a finger at this point of the screen means, itself or the nearest within reach; null: none. */
export function optionNear(stage: Element, x: number, y: number): string | null {
  const buttons = [
    ...stage.querySelectorAll<HTMLElement>(".psp-choice[data-state=open]:not([data-crowded]) .psp-option[data-place]:not([data-locked])"),
  ];
  const far = (button: HTMLElement) => {
    const box = button.getBoundingClientRect();
    return Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
  };
  const [nearest] = buttons.sort((a, b) => far(a) - far(b));
  return nearest && far(nearest) <= (buttons.length > 1 ? REACH.more : REACH.one) ? nearest.dataset.option! : null;
}

export function ChoiceView(props: ChoiceViewProps): ReactElement {
  const { choice, labels, pickedId = null, leaving = false, onPick, before = [], notes = {}, hintId } = props;
  const root = useRef<HTMLDivElement>(null);
  const places = JSON.stringify(choice.options.map(({ place, label }) => [place, label]));
  const placed = choice.options.filter((option) => option.place).length;
  useLayoutEffect(() => {
    const element = root.current;
    const zone = element?.closest(".psp-zone");
    if (!element || !zone) return;
    const place = () => {
      placeOptions(element);
      keepWords(element);
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place);
    observer.observe(zone);
    return () => observer.disconnect();
  }, [places]);
  const small = (id: string) =>
    [notes[`${choice.id}.${id}`], before.includes(`${choice.id}.${id}`) && labels.before].filter(Boolean).join(" · ");
  const decided = pickedId !== null;
  // one line of time for every question, across the picture, from both ends to the middle
  const line = { transform: `scaleX(${(1 - timerFraction(choice)).toFixed(4)})` };
  const soon = choice.timed && !decided && choice.secondsLeft <= SOON_SECONDS ? choice.timeoutId : null;
  const quick = isQuick(choice);
  // said to those who cannot see the bar run; on the screen it says all there is to say, and the words belong to the writer
  const hint = !choice.timed ? null : choice.timeoutId === TIMEOUT ? labels.choiceHintTimeout : labels.choiceHint;
  const optionsStyle: Style = { "--psp-count": choice.options.length - placed };
  return h(
    "div",
    {
      ref: root,
      className: "psp-choice",
      "data-placed": placed === choice.options.length ? "all" : placed ? "some" : undefined,
      role: "group",
      "aria-label": labels.choice,
      "aria-describedby": hint === null ? undefined : hintId,
      "data-mode": choice.mode,
      "data-state": leaving ? "leaving" : decided ? "decided" : "open",
    },
    choice.prompt
      ? h(
          "p",
          { className: "psp-prompt", dir: "auto", "data-long": choice.prompt.length > LONG_PROMPT ? "true" : undefined },
          phrases(choice.prompt),
        )
      : null,
    choice.timed
      ? h(
          "div",
          { className: "psp-timer", "aria-hidden": true, style: decided ? { visibility: "hidden" } : undefined },
          h("span", { style: line }),
        )
      : null,
    h(
      "div",
      { className: "psp-options", "data-count": choice.options.length - placed, style: optionsStyle },
      choice.options.map((option) => {
        return h(
          "button",
          {
            key: option.id,
            type: "button",
            className: "psp-option",
            "data-option": option.id,
            "data-place": option.place?.join(" "),
            "data-soon": option.id === soon ? "true" : undefined,
            "data-locked": option.locked ? "true" : undefined,
            "aria-disabled": option.locked ? true : undefined,
            "data-picked": option.id === pickedId ? "true" : undefined,
            "aria-keyshortcuts": String(option.number),
            tabIndex: decided || leaving ? -1 : undefined,
            onPointerDown:
              quick && onPick && !decided && !leaving && !option.locked
                ? (event: PointerEvent) => event.button === 0 && onPick(option.id)
                : undefined,
            onClick: onPick && !decided && !leaving && !option.locked ? () => onPick(option.id) : undefined,
          },
          h("span", { className: "psp-option-key", "aria-hidden": true }, option.number),
          option.locked ? h(Icon, { name: "lock" }) : null,
          h(
            "span",
            { className: "psp-option-body" },
            h("span", { className: "psp-option-label", dir: "auto" }, phrases(option.label)),
            small(option.id) ? h("small", { className: "psp-option-before", dir: "auto" }, small(option.id)) : null,
            option.lockedText ? h("small", { className: "psp-option-locked", dir: "auto" }, option.lockedText) : null,
          ),
        );
      }),
    ),
    hint === null ? null : h("p", { className: "psp-unseen", id: hintId }, hint),
  );
}

// ---------------------------------------------------------------- header, captions, guide

export function HeaderView(props: { title: string; number: number | null; labels: PlayerLabels }): ReactElement {
  const { title, number, labels } = props;
  const episode = number === null ? "" : formatLabel(labels.episode, { number });
  return h(
    "div",
    { className: "psp-header" },
    h("span", { className: "psp-header-title", dir: "auto" }, [episode, title].filter(Boolean).join(" · ")),
  );
}

/** One cue; its line breaks are kept (story-player.css). `placed`: it stands where somebody has put it on the picture, and not above what is below it. */
export function CaptionView({
  text,
  language,
  asLine = false,
  look,
  placed = false,
}: {
  text: string;
  language?: string;
  asLine?: boolean;
  look?: CaptionLook;
  placed?: boolean;
}): ReactElement {
  const rows = captionRows(text);
  const at = placed ? look?.place : undefined;
  return h(
    "p",
    {
      className: "psp-caption",
      lang: language,
      dir: "auto",
      "data-line": asLine ? "true" : undefined,
      "data-placed": at ? "true" : undefined,
      style: { ...(look?.align && { textAlign: look.align }), ...(at && placeOf(at)) },
    },
    h(
      "span",
      { style: look && wordsOf(look) },
      look?.fill
        ? h(
            "span",
            { style: { backgroundImage: look.fill, backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" } },
            rows,
          )
        : rows,
    ),
  );
}
/**
 * The picture may be larger than the page on both sides (`--psp-seen-x`: how much of it is seen) and end above its foot (`--psp-picture`); words stay
 * on the page. While the bar is there they rise above it, wherever somebody has put them (`--psp-clear`: so much of the foot is taken).
 */
function placeOf({ left, width, top, bottom, middle }: NonNullable<CaptionLook["place"]>): CSSProperties {
  const side = (share: number) => `max(4%, calc(50% + ${((share - 0.5) * 100).toFixed(2)}% / var(--psp-seen-x, 1)))`;
  const high = top === undefined ? "var(--psp-picture, 100%)" : "var(--psp-picture, 9999px)";
  return {
    left: side(left),
    right: side(1 - left - width),
    ...(top !== undefined
      ? {
          top: `max(4%, calc(${high} * ${top.toFixed(4)}))`,
          transform: `translateY(min(${middle ? "-50%" : "0px"}, calc(var(--psp-height, 9999px) - ${high} * ${top.toFixed(
            4,
          )} - 100% - var(--psp-clear, -999px))))`,
        }
      : { bottom: `max(4%, calc(100% - ${high} * ${(1 - bottom!).toFixed(4)}), var(--psp-clear, 0px))` }),
  };
}
const wordsOf = ({ scale, color, font, weight, italic, underline, spacing, leading, edge, box, shadow }: CaptionLook): CSSProperties => ({
  ...(scale && { fontSize: `max(${leastOf(scale)}px, calc(var(--psp-u) * ${(17 * scale).toFixed(2)}px))` }),
  ...(color && { color }),
  ...(font && { fontFamily: font }),
  ...(weight && { fontWeight: weight }),
  ...(italic !== undefined && { fontStyle: italic ? "italic" : "normal" }),
  ...(underline && { textDecoration: "underline" }),
  ...(spacing !== undefined && { letterSpacing: `${spacing}em` }),
  ...(leading && { lineHeight: leading }),
  ...(edge && { WebkitTextStroke: `${edge[0]}em ${edge[1]}`, paintOrder: "stroke fill" }),
  ...(box && { background: box, padding: "0.1em 0.35em", borderRadius: "0.15em", display: "inline-block" }), // one ground behind all its lines, as in Cut
  ...(shadow && { textShadow: shadow }),
});

export function SafeAreaView({ labels }: { labels: PlayerLabels }): ReactElement {
  return h(
    "div",
    { className: "psp-safe", "aria-hidden": true },
    h("div", { className: "psp-safe-band psp-safe-top" }, h("span", null, labels.safeAreaTop)),
    h("div", { className: "psp-safe-band psp-safe-bottom" }, h("span", null, labels.safeAreaBottom)),
  );
}

// ---------------------------------------------------------------- cards

/** From this many lines on, a text is read from the left edge; one or two stay centred. */
const LEFT_FROM_LINES = 3;

/**
 * A scene as one reads it before anything is drawn: who speaks stands small above their words, what is seen and what is told in the serif, line
 * after line. It says of itself whether it is long, measured as it stands (the letters grow with the stage).
 */
function CardText({ lines }: { lines: readonly Line[] }): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const line = Number.parseFloat(getComputedStyle(element).lineHeight);
      element.toggleAttribute("data-long", line > 0 && element.offsetHeight / line > LEFT_FROM_LINES - 0.5);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [lines]);
  return h(
    "div",
    { className: "psp-card-text", ref },
    lines.map((line, n) => {
      const { name, words } = shownLine(line);
      return h(
        "p",
        { key: n, dir: "auto", "data-kind": name ? "said" : undefined, style: { "--n": n } as Style },
        name ? h("b", { dir: "auto" }, name) : null,
        phrases(isSeen(words) ? words.slice(1, -1).trim() : words),
      );
    }),
  );
}

/**
 * A scene without a clip: its title and text, until the viewer continues.
 * Without `onNext` it stands behind the options of a choice.
 */
export function CardView(props: {
  title: string;
  text?: string;
  /** Who speaks in the story, where it says so. */
  names?: Names;
  labels: PlayerLabels;
  onNext?: () => void;
  /** It goes on by itself; this ends that. */ onAuto?: () => void;
}): ReactElement {
  const { title, text, names, labels, onNext, onAuto } = props;
  const lines = useMemo(() => linesOf(text ?? "", names), [text, names]);
  return h(
    "section",
    { className: "psp-card", "data-behind": onNext ? undefined : "true" },
    h(
      "div",
      { className: "psp-card-body", tabIndex: onNext && text ? 0 : undefined },
      title ? h("h2", { className: "psp-card-title", dir: "auto" }, title) : null,
      lines.length ? h(CardText, { lines }) : null,
    ),
    onNext
      ? h(
          "button",
          { type: "button", className: "psp-button psp-button-primary", onClick: onNext, "aria-keyshortcuts": "Space" },
          labels.next,
        )
      : null,
    onNext && onAuto ? h(AutoButton, { on: true, labels, onAuto }) : null,
  );
}

/** Lines and cards that go on by themselves: on or off. */
export function AutoButton({ on, labels, onAuto }: { on: boolean; labels: PlayerLabels; onAuto?: () => void }): ReactElement {
  const onClick = (event: { detail: number; currentTarget: HTMLElement }) => {
    onAuto?.();
    if (event.detail > 0) event.currentTarget.blur(); // after a touch or a click the space bar turns the lines again, and not this
  };
  return h(
    "button",
    { type: "button", className: "psp-auto", "aria-pressed": on, title: labels.autoHint, onClick },
    h(Icon, { name: "auto" }),
    h("span", null, labels.auto),
  );
}

/** A line of a scene told in pictures. A tap anywhere in the picture goes on; the buttons are for hands that look for one, and for a line back. */
export function LineView(props: {
  name: string;
  words: string;
  labels: PlayerLabels;
  onNext: () => void;
  onPrevious?: () => void;
  auto?: boolean;
  onAuto?: () => void;
  /** It goes, because a clip follows. */ leaving?: boolean;
  /** One reads from the right. */
  fromRight?: boolean;
}): ReactElement {
  const { name, labels, onNext, onPrevious, auto = false, onAuto, leaving = false, fromRight = false } = props;
  const words = wordsUnder(props.words);
  return h(
    "div",
    { className: "psp-line", "data-state": leaving ? "leaving" : undefined },
    h(
      "div",
      { className: "psp-line-text", "aria-live": "polite", tabIndex: 0 },
      name ? h("p", { className: "psp-line-name", dir: "auto" }, name) : null,
      words ? h("p", { className: "psp-line-words", dir: "auto" }, phrases(words)) : null,
    ),
    h(
      "div",
      { className: "psp-line-turn" },
      h(AutoButton, { on: auto, labels, onAuto }),
      onPrevious
        ? h(
            "button",
            {
              type: "button",
              "aria-label": labels.lineBack,
              "aria-keyshortcuts": fromRight ? "ArrowRight" : "ArrowLeft",
              onClick: onPrevious,
            },
            h(Icon, { name: "back" }),
          )
        : null,
      h(
        "button",
        {
          type: "button",
          className: "psp-line-on",
          "data-auto": auto ? "true" : undefined,
          "aria-label": labels.next,
          "aria-keyshortcuts": fromRight ? "Space ArrowLeft" : "Space ArrowRight",
          onClick: onNext,
        },
        h(Icon, { name: "on" }),
      ),
    ),
  );
}

/** "Ending", "Hidden ending", "Dead end", or "To be continued" when the story goes on in another episode. */
export function endingTag(
  ending: Pick<PlaybackEnding, "hidden" | "setback" | "continues">,
  labels: Pick<PlayerLabels, "endingTag" | "hiddenEndingTag" | "setbackTag" | "continues">,
): string {
  return ending.setback
    ? labels.setbackTag
    : ending.continues
    ? labels.continues
    : ending.hidden
    ? labels.hiddenEndingTag
    : labels.endingTag;
}

export function EndView(props: {
  ending: PlaybackEnding;
  labels: PlayerLabels;
  onReplay?: () => void;
  /** Back to the last choice: the main button of a setback. */
  onBack?: () => void;
  /** To an ending that nobody here has seen: the main button, unless the way has only broken off. */
  door?: { words: string; onGo: () => void } | null;
  /** The children hold the main button: "replay" comes after them, as the second choice. */
  replayLast?: boolean;
  titleId?: string;
  children?: ReactNode;
}): ReactElement {
  const { ending, labels, onReplay, onBack, door, titleId, children } = props;
  const back =
    ending.setback && onBack
      ? h("button", { key: "back", type: "button", className: "psp-button psp-button-primary", onClick: onBack }, labels.backToChoice)
      : null;
  const onward =
    door && !back
      ? h(
          "button",
          {
            key: "door",
            type: "button",
            className: props.replayLast ? "psp-button psp-door" : "psp-button psp-button-primary psp-door",
            onClick: door.onGo,
          },
          h("small", null, labels.door),
          h("span", { dir: "auto" }, phrases(door.words)),
        )
      : null;
  const replayLast = props.replayLast || back !== null || onward !== null;
  const tag = endingTag(ending, labels);
  const replay = h(
    "button",
    {
      key: "replay",
      type: "button",
      className: replayLast ? "psp-button" : "psp-button psp-button-primary",
      onClick: onReplay,
      "aria-keyshortcuts": "R",
    },
    h(Icon, { name: "replay" }),
    h("span", null, labels.replay),
  );
  return h(
    "section",
    { className: "psp-end", "aria-labelledby": titleId },
    h(
      "div",
      { className: "psp-end-body" },
      ending.title === tag ? null : h("span", { className: "psp-end-tag" }, tag),
      h("h2", { className: "psp-end-title", id: titleId, dir: "auto" }, phrases(ending.title)),
      ending.summary ? h("p", { className: "psp-end-text", dir: "auto" }, phrases(ending.summary)) : null,
      // first the words alone, at the foot of the last picture; then what one can do next, and they move up for it
      h(
        "div",
        { className: "psp-end-rest" },
        h(
          "div",
          null,
          ending.author ? h("p", { className: "psp-end-by", dir: "auto" }, formatLabel(labels.endingBy, { name: ending.author })) : null,
          back ?? onward ?? (replayLast ? null : replay),
          children !== undefined && children !== null && children !== false ? h("div", { className: "psp-end-slot" }, children) : null,
          replayLast ? replay : null,
        ),
      ),
    ),
  );
}

/** Why the story cannot be played, or cannot go on (then with a way back to the start). */
export function ErrorView(props: { messages: readonly string[]; labels: PlayerLabels; onReplay?: () => void }): ReactElement {
  const { labels, onReplay } = props;
  const messages = [...new Set(props.messages)];
  const shown = messages.slice(0, 3);
  return h(
    "div",
    { className: "psp-error", role: "alert" },
    h(
      "div",
      { className: "psp-error-body" },
      h("p", { className: "psp-error-title" }, labels.errorTitle),
      h(
        "ul",
        { className: "psp-error-list" },
        shown.map((text) => h("li", { key: text }, text)),
      ),
      messages.length > shown.length
        ? h("p", { className: "psp-error-more" }, formatLabel(labels.errorMore, { n: messages.length - shown.length }))
        : null,
      onReplay ? h("button", { type: "button", className: "psp-button psp-button-primary", onClick: onReplay }, labels.replay) : null,
    ),
  );
}

export function LoadErrorView(props: { scene: string; labels: PlayerLabels; onRetry?: () => void }): ReactElement {
  const { scene, labels, onRetry } = props;
  return h(
    "div",
    { className: "psp-error psp-error-load", role: "alert" },
    h(
      "div",
      { className: "psp-error-body" },
      h("p", { className: "psp-error-title" }, labels.loadErrorTitle),
      scene ? h("p", { className: "psp-error-text" }, formatLabel(labels.loadErrorText, { scene })) : null,
      h("button", { type: "button", className: "psp-button psp-button-primary", onClick: onRetry }, labels.retry),
    ),
  );
}

// ---------------------------------------------------------------- status

export function BufferingView({ labels }: { labels: PlayerLabels }): ReactElement {
  return h(
    "div",
    { className: "psp-buffering", role: "status", "aria-label": labels.buffering },
    h("span", { className: "psp-spinner", "aria-hidden": true }),
  );
}

/** `short`: the sign alone. */
export function SoundView(props: { labels: PlayerLabels; short?: boolean; onEnable?: () => void }): ReactElement {
  const { labels, short, onEnable } = props;
  return h(
    "button",
    { type: "button", className: "psp-sound", "aria-label": labels.tapForSound, onClick: onEnable },
    h(Icon, { name: "soundOff" }),
    short ? null : h("span", null, labels.tapForSound),
  );
}

/** Big centre button: "Tap to play" (autoplay blocked / not started) or the resume button while paused. */
export function CenterButtonView(props: { kind: "start" | "resume"; labels: PlayerLabels; onPress?: () => void }): ReactElement {
  const { kind, labels, onPress } = props;
  const label = kind === "start" ? labels.tapToPlay : labels.play;
  return h(
    "button",
    { type: "button", className: "psp-center", "data-kind": kind, "aria-label": label, onClick: onPress },
    h("span", { className: "psp-center-disc" }, h(Icon, { name: "play" })),
    kind === "start" ? h("span", { className: "psp-center-label" }, label) : null,
  );
}
