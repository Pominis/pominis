/** Parts of the page that have tests of their own (test/board.test.mjs), built beside the page. */
export { openStory } from "ours:core";
export {
  UNIT,
  untouched,
  nearBox,
  rowsOf,
  ABOVE,
  apart,
  boardPlaces,
  cardSize,
  clearOf,
  closedUp,
  kept,
  readingOrder,
  roomBeside,
  storyRoom,
  tidyBoard,
} from "../studio/features/story/board/places.ts";
export { RevisionConflict, StorySync } from "../studio/features/story/model/sync.ts";
export { Held } from "./held.ts";
export { whatIsThere } from "./storyboard.ts";
export * from "ours:by-hand";
export { kindsOf, lateOps, optionOps } from "../studio/features/story/model/kinds.ts";
export {
  lineOps,
  newLinesOps,
  linesOps,
  movesElsewhereOps,
  pastedLines,
  pictureEverywhereOps,
  removeLineOps,
  usesOfFiles,
} from "../studio/features/story/model/room.ts";
export { deedsOf, laterIn } from "../studio/features/story/model/memory.ts";
export { heardOps, namedOps, speaksOps } from "../studio/features/story/model/speakers.ts";
export { changePictureOps } from "../studio/features/story/model/media.ts";
export { inverseOf } from "../studio/features/story/model/undo.ts";
export { MusicPlayer, UNDER } from "../studio/features/story/player/music.ts";
export { fillBox, footOf, placeSpots, roomOf } from "../studio/features/story/player/layout.ts";
export { typeset } from "../studio/features/story/player/quotes.ts";
export { PlayerController } from "../studio/features/story/player/controller.ts";
export { inHand } from "../studio/features/story/player/videoPool.ts";
export { SMALL_PICTURE, Sizes } from "../studio/features/story/player/sizes.ts";
export { VoicePlayer } from "../studio/features/story/player/voice.ts";
export { doorOf, pickedBefore } from "../studio/features/story/player/door.ts";
export { NOTHING_SEEN, explored, keepExploration, readExploration } from "../studio/features/story/player/exploration.ts";
export { hundredth, oddsOf } from "../studio/features/story/model/odds.ts";
export { dressCues, nextEpisodeUrl, packageUrls, readPackage } from "../player/viewer.ts";
export { addedIn, answeredThere, unhurried, wayThere } from "../player/added.ts";
export { hostPlayer } from "../player/host.ts";
export { autoWanted, keepPlace, keptPlace, rememberAuto, stillThere, whereNow } from "../player/place.ts";
export { wordsFor } from "../player/words.ts";
export { isHere, shownAddress } from "../player/send.ts";
export { nearest, toldIn, writing } from "../studio/features/story/player/languages.ts";
export { keyAction, pressMeans } from "../studio/features/story/player/keyboard.ts";
export { clockOf, pointAt, wayOf } from "../studio/features/story/core/way.ts";
export { catalogs } from "../studio/i18n/messages.ts";
import { es } from "./words/es.ts";
import { ja } from "./words/ja.ts";
import { ko } from "./words/ko.ts";
export const pagesSay = { ja, ko, es };
export { stepWords } from "../../../pominis/page/steps.ts";
export { canWrite, claudeAlone, unsureOf, writerOf } from "../../../pominis/page/assistant.ts";
export { clipsOps } from "../studio/features/story/model/ownClips.ts";
export * from "../studio/features/story/model/takes.ts";
export { indexProject, resolveSceneClips } from "../studio/features/story/model/clips.ts";
export { addressesOf, playtestMedia } from "../studio/features/story/model/playtestFiles.ts";
export { leastOf } from "../studio/features/story/core/look.ts";
