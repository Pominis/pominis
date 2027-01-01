/** The story's own rules (studio/features/story/core), and what a check found said in a sentence, from the page's own words. */
export * from "../studio/features/story/core/index.ts";
import { story as en } from "../studio/i18n/messages/en-US/story.ts";
import { story as zh } from "../studio/i18n/messages/zh-CN/story.ts";
import type { Finding } from "../studio/features/story/core/index.ts";
/** `language`: "zh…" is Chinese, everything else English. */
export const findingText = (finding: Pick<Finding, "code" | "params">, language = "en"): string =>
  String((/^zh(?![a-z])/i.test(language) ? zh : en)[`story.finding.${finding.code}` as keyof typeof en] ?? finding.code).replace(
    /\{(\w+)\}/g,
    (whole, name: string) => String(finding.params?.[name] ?? whole),
  );
export const sentence = findingText;
export { createPlayback, stepPlayback } from "../studio/features/story/core/playback.ts";
export { saidCaptions } from "../studio/features/story/core/said.ts";
export { closedUp, roomBeside, SHOTS, storyRoom } from "../studio/features/story/board/places.ts";
export { pictureSeconds } from "../studio/features/story/core/moving.ts";
/** The captions of a film that came, and how one of its files is read. */
export { parseVtt } from "../studio/features/story/player/vtt.ts";
export { hueOf } from "../studio/features/story/player/pages.ts";
export { isPackagePath } from "../studio/features/story/core/shape.ts";
export { forFile, fromFile, isNewer, upgradeManifest } from "../studio/features/story/core/upgrade.ts";
/** One stop at a time, for what looks at all ways of a story: meeting.mjs. */
export { beginning, explore, goOn, routeSteps, waysOn } from "../studio/features/story/core/routes.ts";
export { narratorIn, voiceFromWords, voiceInWords } from "../studio/features/story/core/notes.ts";
export { judge } from "../studio/features/story/core/rules.ts";
