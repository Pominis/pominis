import { story } from "./story.ts"; // pominis:hook
import { common } from "./common.ts";

/** Canonical copy. Every other locale must provide the same keys. */
export const zhCN = {
  ...common,
  ...story, // pominis:hook
} as const;
