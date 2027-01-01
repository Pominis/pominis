/**
 * Story player: public surface.
 *
 *   StoryPlayer            the component (play-test and the public web player)
 *   useStoryPlayback       its React binding, for hosts that need the controller
 *   PlayerController       machine + media + clock, without React
 *   DEFAULT_PLAYER_LABELS  every string, English; hosts pass translations
 *   ChoiceView ...         presentational pieces (the inspector preview can reuse ChoiceView)
 *
 * The playback rules themselves live in ../core/playback.ts (pure).
 */
export { StoryPlayer } from "./StoryPlayer.tsx";
export { hasVoices } from "./voice.ts";
export { useExploration } from "./useExploration.ts";
export { DEFAULT_PLAYER_LABELS, mergeLabels, type PlayerLabels } from "./labels.ts";
export { SAFE_BOTTOM, SAFE_TOP, stageBox } from "./layout.ts";
export { ChoiceView, LineView } from "./views.ts";
export type { OpenChoice } from "../core/playback.ts";
