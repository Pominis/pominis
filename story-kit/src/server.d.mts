/** The types of server.mjs. */
import type { Finding, Manifest, StoryStats, Weights } from './core.mjs';

/** Why a story was refused: `code` for a program, `message` with the file it is about. */
export declare class OpenError extends Error {
  code: 'no_zip' | 'no_story' | 'newer' | 'damaged' | 'too_large';
}
export interface OpenedPackage {
  /** The story, checked for its shape. */
  manifest: Manifest;
  /** The text of CREDITS.md beside it, where there is one. */
  credits: Uint8Array | null;
  /** How many episodes lie behind this one in the ZIP. */
  further?: number;
  /** A story.json alone, whose pictures and sounds did not come along. */
  bare?: boolean;
  /** Reads every file the story lists and compares it with its size and hash; writes nothing. */
  verify(only?: readonly string[] | null): Promise<Manifest>;
  /** The same, and lays the files below `folder`. */
  extract(folder: string, only?: readonly string[] | null): Promise<Manifest>;
  close(): Promise<void>;
}
/** Something a ZIP can be read from without having all of it here. */
export interface Readable {
  size: number;
  read(from: number, length: number): Promise<Uint8Array>;
  /** `to`: the last byte. */
  stream(from: number, to: number): AsyncIterable<Uint8Array>;
  close(): Promise<void>;
}
/** Opens a ZIP and believes nothing in it. `which`: the episode, counted from 0. Throws OpenError. */
export declare function openPackage(path: string | Readable, which?: number): Promise<OpenedPackage>;

/** A finding with its sentence, and its line where the text of the file is known. */
export interface Told extends Pick<Finding, 'code' | 'level' | 'place' | 'params'> {
  text: string;
  line?: number;
}
/** What is wrong with a story and with its files, which lie in `folder`. `language`: of the sentences, `zh…` is Chinese, everything else English. */
export declare function check(
  source: { story: unknown; text: string; folder: string; draft?: boolean; file?: string | null },
  language?: string,
): Promise<{ findings: Told[]; stats: StoryStats | null; speaks: string[] } & Weights>;
export { sentence } from './core.mjs';
