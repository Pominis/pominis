/** The texts of the page, each in the five languages OpenFilm speaks. */
export type Locale = "zh-CN" | "en-US" | "ja" | "ko" | "es";
export type MessageParams = Record<string, string | number>;
export type MessageEntry = string | { one: string; other: string };
export type MessageKey = keyof typeof import("./messages/zh-CN/index.ts").zhCN;
