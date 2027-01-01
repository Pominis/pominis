import { story } from "./story.ts"; // pominis:hook
import type { MessageEntry, MessageKey } from "../../types.ts";
import { common } from "./common.ts";

/** A text that is missing in English is an error of the type check. */
export const enUS: Record<MessageKey, MessageEntry> = {
  ...common,
  ...story, // pominis:hook
};
