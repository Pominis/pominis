/** What the sheet after an ending shows (TalkSheet.tsx), without React. */
import type { PlaybackEnding, Talk } from "../core/playback.ts";

export interface Words {
  text: string;
  mine: boolean;
}

/** The exchange so far, as one line of messages. */
export function wordsOf(talk: readonly Talk[]): Words[] {
  return talk.flatMap(({ message, replies, picked, answer }) => [
    { text: message, mine: false },
    ...(picked === null ? [] : [{ text: replies.find((reply) => reply.id === picked)?.label ?? "", mine: true }]),
    ...(answer ? [{ text: answer, mine: false }] : []),
  ]);
}

/** Whether an ending has something to open, or something that was opened and can be read again. */
export function hasAfter({ after, talk }: PlaybackEnding): boolean {
  return after !== null || talk.length > 0;
}

/** Who writes, or what else it is called; "" when it has no name. */
export function nameOf({ after, talk }: PlaybackEnding): string {
  return talk[0]?.character ?? after?.name ?? "";
}

/** Which of the remarks on the end card is by the character one can talk to; -1: none. A tap on it opens the talk. */
export function remarkThatTalks(ending: PlaybackEnding): number {
  const name = nameOf(ending);
  const talks = ending.talk.length > 0 || Boolean(ending.after?.own);
  return talks && name ? ending.remarks.findIndex(({ by }) => by === name) : -1;
}

/** The face of who writes: the picture of the message's node. */
export function faceOf(
  { after, talk }: PlaybackEnding,
  pictures: Readonly<Record<string, readonly { url: string }[]>> | undefined,
): string | null {
  const node = talk[0]?.node ?? after?.node;
  return node === undefined || !pictures || !Object.hasOwn(pictures, node) ? null : pictures[node][0]?.url ?? null;
}
