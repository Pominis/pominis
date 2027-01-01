/**
 * Saving the story: every edit is applied locally
 * at once and queued; the queue is sent through `apply(expectedRevision, ops)`
 * 800 ms after the last edit (2 s when only positions changed), or at once by
 * `flush()` (leaving the page, before a restore).
 *
 * On a revision conflict the current server state is read, the unsaved
 * operations are applied on top of it and the save is retried, up to
 * `retries` times; after that, or when the operations no longer apply, the
 * state becomes "conflict" and the page asks the creator to reload. When the
 * outcome of a send is unknown (the connection dropped), the next attempt
 * first reads the server: if it already holds exactly the result of the lost
 * send, that send counts as saved instead of being applied twice.
 *
 * Nothing is dropped silently: until a save is confirmed, its operations stay
 * in the queue and the local story keeps showing them. Pure apart from the
 * injected transport and timers.
 */
import { applyOps, deepEqual, type Op, type OpError, type SceneNode, type Story } from "../core/index.ts";
import { fromFile } from "../core/upgrade.ts";
import { mergeStory } from "../../../../merge.mjs";

export interface ServerState {
  revision: number;
  story: Story | null;
  /** The last revision that neither this Studio's pages nor what somebody has pressed there has written: an assistant, another program. */
  elsewhere?: number;
}
/** Whether somebody else has written since then; where nobody says whose it was, it counts as theirs. */
export const byOthers = (now: ServerState, since: number): boolean => (now.elsewhere ?? now.revision) > since;

/** Thrown by a transport when the server refused the expected revision (409 revision_conflict). */
export class RevisionConflict extends Error {
  constructor() {
    super("revision_conflict");
    this.name = "RevisionConflict";
  }
}

export interface SyncTransport {
  apply(expectedRevision: number, ops: Op[]): Promise<ServerState>;
  read(): Promise<ServerState>;
}

/** So often it is tried again while nobody answers. */
const AWAY = 4000;
export type SaveState = "saved" | "pending" | "saving" | "failed" | "conflict";

export interface EditOptions {
  /** Only positions changed: saved after the longer delay. */
  layout?: boolean;
  /** Edits with the same key replace each other while still queued (typing into one field). */
  merge?: string;
}

export type EditResult = { ok: true } | { ok: false; error: OpError | null };

export interface SyncOptions {
  delay?: number;
  layoutDelay?: number;
  retries?: number;
  /** True when a failed send may still have reached the server (no answer). */
  uncertain?: (error: unknown) => boolean;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

interface Entry {
  ops: Op[];
  layout: boolean;
  merge?: string;
}

const flatten = (entries: readonly Entry[]) => entries.flatMap((entry) => entry.ops);

export class StorySync {
  private base: ServerState;
  private current: Story | null;
  private inFlight: Entry[] = [];
  private pending: Entry[] = [];
  private timer: unknown = null;
  private sending: Promise<void> | null = null;
  private unsure = false;
  private readonly listeners = new Set<() => void>();
  private readonly delay: number;
  private readonly layoutDelay: number;
  private readonly retries: number;
  private readonly uncertain: (error: unknown) => boolean;
  private readonly setTimer: (run: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;

  state: SaveState = "saved";
  error: unknown = null;
  /** Counts saves that had to be re-applied on what somebody else has written; a cut of one's own that was exported meanwhile is nobody else's. */
  rebases = 0;
  /** Counts how often something written elsewhere came in (an assistant, another window), with or without own work on top. */
  adopts = 0;
  /** Where somebody else had changed the very thing one was changing: the person's words stay. */
  clashes = 0;
  /** What the other one had written there, so that it can be said. */
  clashed = "";
  /** Counts how often a line written here a moment ago was replaced by somebody else, and what it said: nobody loses words without hearing of it. */
  overwritten = 0;
  replaced = "";
  /** The lines written here and saved, by scene, with the time they were saved. */
  private readonly written = new Map<string, { line: string; at: number }[]>();

  private readonly transport: SyncTransport;

  constructor(transport: SyncTransport, initial: ServerState, options: SyncOptions = {}) {
    this.transport = transport;
    this.base = initial;
    this.current = initial.story;
    this.delay = options.delay ?? 800;
    this.layoutDelay = options.layoutDelay ?? 2000;
    this.retries = options.retries ?? 3;
    this.uncertain = options.uncertain ?? (() => false);
    this.setTimer = options.setTimer ?? ((run, ms) => setTimeout(run, ms));
    this.clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  }

  get story(): Story | null {
    return this.current;
  }

  get revision(): number {
    return this.base.revision;
  }

  /** Something is queued or being sent. */
  get dirty(): boolean {
    return this.pending.length > 0 || this.inFlight.length > 0;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    for (const listener of [...this.listeners]) listener();
  }

  /** Applies operations locally and queues them. Nothing changes when one does not apply. */
  edit(ops: Op[], options: EditOptions = {}): EditResult {
    if (this.state === "conflict") return { ok: false, error: null };
    if (!ops.length) return { ok: true };
    const last = this.pending[this.pending.length - 1];
    const merging = options.merge !== undefined && last?.merge === options.merge;
    const result = merging
      ? applyOps(this.base.story, [...flatten(this.inFlight), ...flatten(this.pending.slice(0, -1)), ...ops])
      : applyOps(this.current, ops);
    if (!result.ok) return { ok: false, error: result.error };
    this.current = result.story;
    const entry: Entry = { ops, layout: options.layout === true };
    if (options.merge !== undefined) entry.merge = options.merge;
    if (merging) this.pending[this.pending.length - 1] = entry;
    else this.pending.push(entry);
    if (this.state !== "saving") this.state = "pending";
    this.error = null;
    this.schedule();
    this.emit();
    return { ok: true };
  }

  private schedule() {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    if (!this.pending.length || this.sending) return;
    const layoutOnly = this.pending.every((entry) => entry.layout);
    this.timer = this.setTimer(
      () => {
        this.timer = null;
        void this.flush();
      },
      layoutOnly ? this.layoutDelay : this.delay,
    );
  }

  /** Sends what is queued now; resolves once it is saved, failed or in conflict. */
  async flush(): Promise<void> {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    while (this.sending) await this.sending;
    if (!this.pending.length || this.state === "conflict") return;
    this.sending = this.send();
    try {
      await this.sending;
    } finally {
      this.sending = null;
    }
    if (this.pending.length && this.state === "pending") this.schedule();
  }

  /** After "failed": try the queued operations again. */
  retry(): Promise<void> {
    if (this.state === "failed") {
      this.state = "pending";
      this.emit();
    }
    return this.flush();
  }

  private async send(): Promise<void> {
    this.inFlight = this.pending;
    this.pending = [];
    this.state = "saving";
    this.error = null;
    this.emit();
    let conflicts = 0;
    for (;;) {
      try {
        if (this.unsure) {
          const fresh = await this.transport.read();
          this.unsure = false;
          if (fresh.revision !== this.base.revision) {
            const lost = applyOps(this.base.story, flatten(this.inFlight));
            if (lost.ok && deepEqual(lost.story, fresh.story)) {
              this.settle(fresh);
              return;
            }
            if (!this.rebase(fresh)) return;
          }
        }
        const saved = await this.transport.apply(this.base.revision, flatten(this.inFlight));
        this.settle(saved);
        return;
      } catch (error) {
        if (error instanceof RevisionConflict && conflicts < this.retries) {
          conflicts += 1;
          let fresh: ServerState;
          try {
            fresh = await this.transport.read();
          } catch (readError) {
            this.stop("failed", readError);
            return;
          }
          if (!this.rebase(fresh)) return;
          continue;
        }
        if (error instanceof RevisionConflict) {
          this.stop("conflict", error);
          return;
        }
        if (this.uncertain(error)) this.unsure = true;
        this.stop("failed", error);
        return;
      }
    }
  }

  /** Every line of a scene's text, whichever language it stands in. */
  private static linesOf(story: Story | null, node: string): string[] {
    const text = (story?.nodes[node] as SceneNode | undefined)?.text;
    return (typeof text === "string" ? [text] : Object.values(text ?? {})).flatMap((one) => String(one).split("\n"));
  }

  /** What was written here with this save. */
  private noteWritten(before: Story | null, after: Story | null) {
    for (const node of Object.keys(after?.nodes ?? {})) {
      if (after!.nodes[node] === before?.nodes[node]) continue;
      const had = new Set(StorySync.linesOf(before, node));
      const now = StorySync.linesOf(after, node);
      const fresh = now.filter((line) => line.trim() && !had.has(line)).map((line) => ({ line, at: Date.now() }));
      this.written.set(node, [...(this.written.get(node) ?? []).filter((one) => now.includes(one.line)), ...fresh]);
    }
  }

  /** Something from elsewhere is about to be shown: a line written here in the last minutes that is not in it any more. */
  private noteReplaced(next: Story | null) {
    for (const [node, list] of this.written) {
      const now = StorySync.linesOf(next, node);
      const gone = list.filter((one) => !now.includes(one.line));
      if (!gone.length) continue;
      this.written.set(
        node,
        list.filter((one) => now.includes(one.line)),
      );
      const last = gone.filter((one) => Date.now() - one.at < 2 * 60_000).at(-1);
      if (last) {
        this.overwritten += 1;
        this.replaced = last.line;
      }
    }
  }

  /** The send was confirmed by `saved`; keep what was queued meanwhile on top of it. */
  private settle(saved: ServerState) {
    this.noteWritten(this.base.story, saved.story);
    this.base = saved;
    this.inFlight = [];
    const replay = applyOps(saved.story, flatten(this.pending));
    if (!replay.ok) {
      this.stop("conflict", replay.error);
      return;
    }
    this.current = replay.story;
    this.state = this.pending.length ? "pending" : "saved";
    this.emit();
  }

  /** Re-applies everything unsaved on a newer server state; false (and "conflict") when it no longer applies. */
  private rebase(fresh: ServerState): boolean {
    const replay = applyOps(fresh.story, [...flatten(this.inFlight), ...flatten(this.pending)]);
    if (!replay.ok) {
      this.stop("conflict", replay.error);
      return false;
    }
    // the operations write a whole text; what somebody else did to its other lines stays, and on the same line one's own words win
    const both =
      this.base.story && this.current && fresh.story
        ? mergeStory(JSON.stringify(this.base.story), JSON.stringify(this.current), JSON.stringify(fresh.story))
        : null;
    const merged = both ? (fromFile(JSON.parse(both.text)) as Story) : replay.story;
    if (both?.clash) {
      this.clashes += 1;
      this.clashed = both.lost.at(-1) ?? "";
    }
    this.noteReplaced(merged);
    if (both && !deepEqual(merged, replay.story)) {
      const nodes = Object.keys(merged!.nodes).filter(
        (id) =>
          merged!.nodes[id].kind === "scene" &&
          replay.story!.nodes[id] &&
          !deepEqual((merged!.nodes[id] as SceneNode).text, (replay.story!.nodes[id] as SceneNode).text),
      );
      const ops = nodes.map(
        (node): Op => ({ op: "setField", node, field: "text", value: (merged!.nodes[node] as SceneNode).text ?? null }),
      );
      const again = applyOps(replay.story, ops);
      if (ops.length && again.ok) {
        this.pending.push({ ops, layout: false });
        replay.story = again.story;
      }
    }
    if (byOthers(fresh, this.base.revision)) this.rebases += 1;
    this.base = fresh;
    this.current = replay.story;
    this.adopts += 1;
    this.emit();
    return true;
  }

  private stop(state: "failed" | "conflict", error: unknown) {
    this.pending = [...this.inFlight, ...this.pending];
    this.inFlight = [];
    this.state = state;
    this.error = error;
    this.emit();
    if (state !== "failed" || !this.uncertain(error)) return;
    /* nobody answered: the net is away, and it saves by itself as soon as it is back */
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.retry();
    }, AWAY);
  }

  /** Takes the server's state as is and drops everything unsaved (reload, restore). */
  reset(state: ServerState) {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    this.base = state;
    this.current = state.story;
    this.pending = [];
    this.inFlight = [];
    this.unsure = false;
    this.state = "saved";
    this.error = null;
    this.emit();
  }

  /** A fresh read while idle; taken only when nothing is queued. True when the story changed. */
  adopt(state: ServerState): boolean {
    if (this.dirty || this.sending || this.state === "conflict" || this.state === "failed") return false;
    if (state.revision === this.base.revision) return false;
    this.adopts += 1;
    this.noteReplaced(state.story);
    this.reset(state);
    return true;
  }

  dispose() {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    this.listeners.clear();
  }
}
