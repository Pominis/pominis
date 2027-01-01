import { pickText, type Story } from "ours:core";
/** A text of the story in its own language. */
export const say = (story: Story, text: unknown) =>
  text === undefined ? "" : pickText(text as never, story.languages.default, story.languages.default) ?? "";
