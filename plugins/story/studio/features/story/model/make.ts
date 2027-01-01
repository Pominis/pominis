/**
 * Pictures, voices and music for the whole story as the page shows them:
 * what the service says, and the few numbers and sentences that follow from it. Pure.
 */

import { CREDITS, coins } from "../../../../coins.mjs";
import { getActiveLocale } from "../../../i18n/messages.ts";
import type { Op } from "../core/index.ts";

export type MakeMode = "ask" | "auto" | "full";
export type MakeKind = "picture" | "voice" | "music" | "video";
export type MakeRole = "image" | "voice" | "music" | "video";

export interface SpendLimit {
  amount: number;
  currency: "USD" | "CNY" | "credits";
}

/** What a service asks: for one picture, a second of speech or video, a piece of music. */
export interface Price {
  currency: string;
  picture?: number;
  second?: number;
  /** Of speech: each sign beside the seconds. */ character?: number;
  piece?: number;
  source: string;
  read: string | null;
}

export interface MakeService {
  id: string;
  name: string;
  codex: boolean;
  /** A model on one's own computer. */
  own: boolean;
  price: Price | null;
  /** Of a video: from the shortest to the longest it makes, or only these. */
  seconds?: [number, number];
  only?: number[];
}

export interface MakeChoice {
  image: string | null;
  voice: string | null;
  music: string | null;
  video?: string | null;
  style: string;
  narration: boolean;
  withMusic: boolean;
}

export interface Tally {
  made: number;
  total: number;
  making: number;
  failed: number;
}

export interface MakeRow {
  node: string;
  kind: MakeKind;
  name: string;
  state: "made" | "making" | "failed" | "empty" | "changed";
  failed: boolean;
}

/** What a scene still needs, with what no longer fits, and what that costs. */
export interface SceneRest {
  nodes: string[];
  count: Record<MakeKind, number>;
  /** Of video. */
  seconds: number;
  minutes: number;
  amount: number | null;
  /** What the things with a price come to when others have none. */
  part?: number | null;
  currency: string;
  free: boolean;
  again: number;
  /** The run on its way makes these, too. */
  coming?: boolean;
}

export interface Spent {
  money: Record<string, number>;
  count: Partial<Record<MakeKind, number>>;
  /** Things whose price nobody knows. */
  unknown: number;
}

/** What stands on a button, as the server rounds it (pominis/money/prices.mjs): to the cent, a single thing up to the next one. */
export function withReserve(sum: number, currency = "USD"): number {
  if (currency === CREDITS) return Math.ceil(sum - 1e-6);
  return sum <= 0 ? 0 : (sum < 0.1 ? Math.ceil(sum * 100 - 1e-9) : Math.round(sum * 100)) / 100;
}
/** What a line costs at most to be said, with a service that has a price for it: how long it becomes is known when it is said, so it is reckoned slowly read. */
export function spokenFor({ price }: Pick<MakeService, "price">, words: string): number | null {
  if (price?.second === undefined) return null;
  const wide = words.match(/[⺀-鿿가-힯぀-ヿ＀-￯]/g)?.length ?? 0;
  return price.second * (6 + wide * 0.6 + (words.length - wide) * 0.2) + (price.character ?? 0) * words.length;
}
/** The length a service makes that is not shorter than this. */
export function lengthOf(service: MakeService | undefined, asked: number): number {
  if (service?.only?.length) return service.only.find((one) => one >= asked) ?? Math.max(...service.only);
  return service?.seconds ? Math.min(service.seconds[1], Math.max(service.seconds[0], Math.ceil(asked))) : Math.ceil(asked);
}
/** What was asked for this picture in this scene and is not in its place yet: the last wish. */
export const waitingFor = (orders: Record<string, Redraw> | undefined, scene: string, item: string): [string, Redraw] | undefined =>
  Object.entries(orders ?? {})
    .filter(([, entry]) => entry.of === item && !entry.taken && (entry.all || entry.scene === scene))
    .at(-1);

/** A picture that is drawn again (by the node of the new one): from which one, in which scene or in all, and how far it is. */
export interface Redraw {
  of: string;
  scene: string;
  /** Which picture of the scene, from 1. */
  number?: number;
  all: boolean;
  how: string;
  /** It has taken the old one's place, or nobody wants it any more. */
  taken: boolean;
  /** How often it was sent. */
  attempt?: number;
  /** Why it was not made, and what that means for the purse. */
  said?: string;
  state: MakeRow["state"];
  failed: boolean;
  open: SceneRest | null;
}

export interface Making {
  /** The project has a story. */
  story: boolean;
  /** Null: nobody has chosen; it is then as "auto". */
  mode: MakeMode | null;
  limit: (SpendLimit & { since: string }) | null;
  choice: MakeChoice;
  services: Record<MakeRole, MakeService[]>;
  /** `ready`: it could draw, but is not among the services yet. */
  codex: "connected" | "ready" | "signed_out" | "missing";
  /** Its sign-in is open in the browser. */
  codexSigningIn?: boolean;
  /** A connection to OpenRouter is there, so speech and music can come from it, too. */
  openrouterKey: boolean;
  voices: { id: string; name: string; about: string; gender?: string }[];
  run: {
    id: string;
    at: string;
    state: "running" | "pausing" | "paused" | "done";
    why: "user" | "over" | "limit" | "ask" | "price_unknown" | "no_plan" | "service" | null;
    /** One plain sentence. */ said: string;
    /** The service's own words. */ detail?: string;
  } | null;
  scenes: Record<string, { picture: Tally; voice: Tally; nodes: MakeRow[]; open: SceneRest | null }>;
  /** What filming a scene still needs: its shots, and the pictures of who is seen in them. */
  films?: Record<string, SceneRest>;
  redraws?: Record<string, Redraw>;
  /** Lines that are said again; `of` is the whole line. */
  lines?: Record<string, Redraw>;
  /** Clips made on the canvas or by an assistant that have gone to their lines, and the way back of each. */
  landed?: { file: string; at: number; scene: string; forward: Op[]; inverse: Op[] }[];
  /** The voice each person was given last. */
  said?: Record<string, string>;
  /** People, places, things and music: they belong to the whole story. */
  sheets: MakeRow[];
  cast: { who: string; voice: string; speaks: string; seen: boolean }[];
  missing: number;
  /** Things that are there and no longer fit what was changed since. */
  again: number;
  changed?: string[];
  unplanned: string[];
  /** What was made has cost this; what was ordered and is not there yet will cost that. */
  spent: Spent;
  ordered: Spent;
  since: Spent;
  agreed: { amount: number | null; currency: string; count: Partial<Record<MakeKind, number>>; spent: Spent } | null;
  /** What the assistant has asked the price of, until somebody has answered it. */
  offer: Offer | null;
  /** After a key was connected: the dollars left on it; null: it has no limit of its own. */
  left?: number | null;
}

export type Offer = Pick<Quote, "id" | "count" | "amount" | "currency" | "unknown" | "minutes" | "scenes"> & {
  turn?: string;
  again: boolean;
  nodes: string[] | null;
};

export interface Quote {
  id: string;
  count: Record<MakeKind, number>;
  /** People, places and things among the pictures. */
  sheets: number;
  /** What is there and no longer fits: made again. */
  again: string[];
  scenes: number;
  amount: number | null;
  currency: string;
  unknown: Partial<Record<MakeKind, number>>;
  free: boolean;
  minutes: number;
  say: string;
  choice: MakeChoice;
}

/** "$2.95", "412 credits"; small amounts keep what they have ("$0.034"). Rounded up, so that nothing costs more than it says. */
export function money(amount: number, currency: string, digits = 2): string {
  const places = amount > 0 && amount < 0.1 ? Math.max(digits, 3) : digits;
  const shown = (Math.ceil(amount * 10 ** places - 1e-6) / 10 ** places).toFixed(places);
  return coins(Number(shown), currency, getActiveLocale(), places > digits && shown.endsWith("0") ? places - 1 : places);
}
