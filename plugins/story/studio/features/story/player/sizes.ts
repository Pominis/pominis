/**
 * Two sizes of one clip. The format knows nothing of it: whoever keeps a story may have made a smaller file of a clip, the same pictures and the
 * same sound, and says so when it hands the story over (`small` in `pominisEpisode`). Here it is decided which of the two is fetched, once, when
 * a clip begins to be fetched; what is being fetched or shown keeps its size to its end.
 *
 * The small one: where the picture is as small as a phone's, for whoever has asked their browser to save data, and on a line that does not carry
 * the whole one. How much the line carries is what came in of the clips before; until something is known of it, it is the whole one.
 */

/** A clip that has a small file: its address, and what a second of each weighs in bits. */
export interface TwoSizes {
  small: string;
  needs: number;
  whole: number;
}

/** A picture whose shorter side is up to so many points is as small as on a phone, also on one that lies on its side: the largest are 440 wide. */
export const SMALL_PICTURE = 440;
/** The line has to carry so many times what a clip weighs on average: its heavy moments weigh more, and the answers behind the next question want some, too. */
const ROOM = 1.5;
/** Once it was too slow, so much more before it is trusted with the whole ones again. */
const ROOM_AGAIN = 2;
/** Below so many times what the clips weigh that come in the line is a tight one. */
const TIGHT = 2.5;
/** Nothing is said of the line before it was watched for so long. */
const WATCHED_MS = 800;
/** What the line did so long ago counts half. */
const HALF_MS = 4000;

export class Sizes {
  /** What came in, in bits, and in how much time; the older the less. */
  private came = 0;
  private took = 0;
  private slow = false;
  /** What a second of the last piece weighed. */
  private weighs = 0;

  /** `clips`: by the address of the whole clip. `side`: the shorter side of the picture as it is now, in points. */
  constructor(
    private readonly clips: ReadonlyMap<string, TwoSizes>,
    private readonly side: () => number,
    private readonly saves: () => boolean = savesData,
  ) {}

  /** The file that is to be fetched of this clip, as things are now. */
  of(clip: string): string {
    const two = this.clips.get(clip);
    if (!two) return clip;
    return this.side() <= SMALL_PICTURE || this.saves() || this.tooSlowFor(two) ? two.small : clip;
  }

  /** For a picture as large as a stamp. */
  least(clip: string): string {
    return this.clips.get(clip)?.small ?? clip;
  }

  /** So many seconds of the clip came in so much time, while nothing held the browser back; `file`: which of the two. */
  heard(clip: string, file: string, seconds: number, ms: number): void {
    const two = this.clips.get(clip);
    if (!two || !(ms > 0) || !(seconds >= 0)) return;
    const fades = 0.5 ** (ms / HALF_MS);
    this.weighs = file === clip ? two.whole : two.needs;
    this.came = this.came * fades + seconds * this.weighs;
    this.took = this.took * fades + ms;
  }

  get tight(): boolean {
    return this.took >= WATCHED_MS && this.line < this.weighs * TIGHT;
  }

  /** Bits a second. */
  private get line(): number {
    return (this.came / this.took) * 1000;
  }

  private tooSlowFor({ whole }: TwoSizes): boolean {
    if (this.took < WATCHED_MS) return this.slow;
    this.slow = this.line < whole * (this.slow ? ROOM_AGAIN : ROOM);
    return this.slow;
  }
}

/** The browser was told to save data, or says itself that its line is one of the slowest. */
function savesData(): boolean {
  const line =
    typeof navigator === "undefined"
      ? undefined
      : (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return line?.saveData === true || line?.effectiveType === "2g" || line?.effectiveType === "slow-2g";
}
