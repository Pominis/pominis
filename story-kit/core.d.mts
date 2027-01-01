/** The types of core.mjs, made from its sources by build.mjs. What is not named here may change. */
/** Converts a manifest written before the format became version 1. Any other value is returned unchanged. */
export declare function upgradeManifest(raw: JsonObject): JsonObject;
export type JsonObject = {
    [key: string]: unknown;
};
/** Whether the story was written by a newer Studio, or in a newer version of the format, than this one. */
export declare function isNewer(raw: unknown): boolean;
/**
 * Positions in the text of a file, which parsing loses. The text must be valid JSON. Returns { lineOf, twice }.
 *   lineOf("/nodes/hall/next") → 19, the line of that place, or of its nearest parent if it does not exist;
 *   twice → [{ place, line, first }], names that occur twice in one object, with both lines. A JSON parser keeps only one of them, usually the last.
 */
export declare function readPlaces(text: string): {
    lineOf: (place: string) => number | undefined;
    twice: {
        place: string;
        line: number;
        first: number;
    }[];
};
/** The text for a viewer who reads `language`: the exact tag, else the same language in the same script, else the same language, else the default language. */
export declare function pickText(text: Text | undefined, defaultLanguage: string, language?: string): string;
/** Plain text in the default language, or one text per language. */
export type Text = string | Record<string, string>;
/** The story's language for a viewer who reads the languages `reads`, best first: the best one the story has, else its default. */
export declare const toldIn: (story: StoryBody, reads: readonly string[]) => string;
/** What a package and a Studio project have in common: the story itself. */
export interface StoryBody {
    /** Which story it is: made once, by chance, and it stays; a draft may not have it yet. */
    storyId?: string;
    series?: Series;
    episode: Episode;
    languages: Languages;
    /** Where it can be played. Nobody asks for it: a viewer may open it, or send it on. */
    url?: string;
    credits?: Credits;
    /** The whole line of stories it comes from, the first one first; the last is the one it was changed from. */
    parents?: Parent[];
    variables?: Record<string, Variable>;
    /** Who speaks: these and nobody else. Left out, a name is guessed from its form. */
    people?: Person[];
    start?: string;
    nodes: Record<string, StoryNode>;
    x?: unknown;
}
export interface Series {
    id: string;
    title: Text;
    x?: unknown;
}
export interface Episode {
    title: Text;
    aspect: Aspect;
    id?: string;
    number?: number;
    synopsis?: Text;
    /** What kind of work it is, in a word or two, as it stands over the title: "Interactive drama", "A lesson". */
    genre?: Text;
    /** The storyId of the next episode. */
    next?: string;
    x?: unknown;
}
export type Aspect = (typeof ASPECTS)[number];
declare const ASPECTS: readonly ["9:16", "16:9"];
export interface Languages {
    default: string;
    text?: string[];
    x?: unknown;
}
export interface Credits {
    author?: Text;
    /** A page of the author's. */
    url?: string;
    license?: string;
    /** Whether others may change the story, for example write an ending of their own, and pass on what comes of it. Left out: nobody has said. */
    remix?: boolean;
    ai?: (typeof AI_MARKS)[number];
    /** Whose sounds, music and pictures are in it, each with its licence and where it is found. */
    sources?: Source[];
    /** The program it was made with, where whoever made it lets that be said. */
    tool?: {
        name: Text;
        url?: string;
        x?: unknown;
    };
    x?: unknown;
}
declare const AI_MARKS: readonly ["none", "assisted", "generated"];
export interface Source {
    name: Text;
    by?: string;
    license?: string;
    url?: string;
    x?: unknown;
}
/** A story this one was made from. */
export interface Parent {
    storyId?: string;
    title: Text;
    author?: Text;
    /** Where that one can be played. */
    url?: string;
    /** "c6.d": the options of this story at which it leaves that one. */
    options?: string[];
    x?: unknown;
}
export interface Variable {
    type: (typeof VARIABLE_TYPES)[number];
    initial: Value;
    min?: number;
    max?: number;
    values?: string[];
    carry?: (typeof CARRY)[number];
    x?: unknown;
}
declare const VARIABLE_TYPES: readonly ["int", "bool", "enum"];
export type Value = number | boolean | string;
declare const CARRY: readonly ["in", "out", "both"];
/** Somebody who speaks in the story, by the name that stands before their lines (lines.ts `namesIn`). */
export interface Person {
    name: Text;
    x?: unknown;
}
export type StoryNode = SceneNode | ChoiceNode | BranchNode | EndingNode | ExtensionNode;
export interface SceneNode {
    kind: "scene";
    title?: Text;
    text?: Text;
    /** The music from here on, by name, or `silence`; left out, what plays goes on. */
    music?: string;
    do?: Change[];
    next?: string;
    choiceAt?: (typeof CHOICE_AT)[number];
    x?: unknown;
}
export interface Change {
    set?: string;
    to?: Value;
    add?: string;
    by?: number;
    once?: boolean;
    x?: unknown;
}
declare const CHOICE_AT: readonly ["tail", "end"];
export interface ChoiceNode {
    kind: "choice";
    title?: Text;
    prompt?: Text;
    timer?: number;
    default?: string;
    timeout?: Path;
    options: ChoiceOption[];
    x?: unknown;
}
/** Where a pick, a time-out or an outcome leads. */
export interface Path {
    to?: string;
    do?: Change[];
    x?: unknown;
}
export interface ChoiceOption extends Path {
    id: string;
    label: Text;
    /** Where the middle of its button stands on the picture: shares of its width and height. */
    place?: [x: number, y: number];
    if?: Condition;
    otherwise?: (typeof OTHERWISE)[number];
    lockedText?: Text;
    notice?: Text;
}
export interface Condition {
    all?: Condition[];
    any?: Condition[];
    not?: Condition;
    visited?: string;
    picked?: string;
    var?: string;
    is?: Operator;
    value?: Value;
    other?: string;
    x?: unknown;
}
export type Operator = (typeof OPERATORS)[number];
declare const OPERATORS: readonly ["==", "!=", "<", "<=", ">", ">="];
declare const OTHERWISE: readonly ["hidden", "locked"];
export interface BranchNode {
    kind: "branch";
    title?: Text;
    cases: BranchCase[];
    else?: string;
    x?: unknown;
}
export interface BranchCase {
    if: Condition;
    to?: string;
    x?: unknown;
}
export interface EndingNode {
    kind: "ending";
    title: Text;
    summary?: Text;
    /** Who wrote the way to it, where it was somebody else than the author of the story. */
    author?: Text;
    /** Done on entering it, as at a scene: what the next episode is told of how this one ended. */
    do?: Change[];
    hidden?: boolean;
    /** No ending at all: the way breaks off here and the viewer goes back to the choice. */
    setback?: boolean;
    continues?: boolean;
    /** The episode that goes on from this ending, where it is not `episode.next`. */
    next?: string;
    /** What characters think of the viewer: the first three whose condition holds stand on the end card. */
    remarks?: Remark[];
    after?: string;
    x?: unknown;
}
export interface Remark {
    by: Text;
    text: Text;
    if?: Condition;
    x?: unknown;
}
export interface ExtensionNode {
    kind: `${string}.${string}`;
    version: number;
    title?: Text;
    config?: JsonObject;
    outcomes: Record<string, Path>;
    fallback: {
        outcome: string;
        text: Text;
        x?: unknown;
    };
    x?: unknown;
}
/** Whether a name is a valid path in a package: below its folder, in characters that every system and web host accepts. The player requests nothing else. */
export declare function isPackagePath(value: string): boolean;
/** Whether a viewer may open this address: https, a plain host, and characters encoded as a browser writes them. */
export declare function isAddress(value: unknown): value is string;
/** Whether this is a BCP 47 language tag: `en`, `zh-Hans`, `pt-BR`. */
export declare function isLanguageTag(value: unknown): value is string;
/** Everything wrong with the shape of a story: sections 2 to 5 and 9 of the format. Accepts any value and never throws. `published`: check it as a package, which has `storyId`, `clips` and `files`; `bytes`: the size of its file. */
export declare function checkShape(raw: unknown, options?: ShapeOptions): Finding[];
export interface ShapeOptions {
    /** A published story also needs `storyId`, `clips` and `files`; without this a draft is accepted. */
    published?: boolean;
    /** Size of the file, when it is known. */
    bytes?: number;
}
export interface Finding {
    code: FindingCode;
    level: FindingLevel;
    place: string;
    node?: string;
    /** Option id, outcome id or "timeout". */
    option?: string;
    params?: Record<string, unknown>;
    fix?: Patch[];
}
export type FindingCode = (typeof FINDING_CODES)[number];
export declare const FINDING_CODES: readonly ["shape_format", "shape_type", "shape_encoding", "shape_size", "shape_depth", "shape_required", "shape_unknown_field", "shape_value", "shape_limit", "shape_id", "shape_story_id", "shape_own_parent", "shape_language", "shape_url", "shape_text_default", "shape_text_length", "shape_range", "shape_enum", "shape_start", "shape_kind", "shape_link_missing", "shape_link_unknown", "shape_options", "shape_option_place", "shape_reserved_id", "shape_duplicate_id", "shape_timer", "shape_timer_path", "shape_default", "shape_condition", "shape_condition_size", "shape_operator", "shape_compare", "shape_unknown_variable", "shape_unknown_pick", "shape_variable_value", "shape_change", "shape_outcomes", "shape_unknown_outcome", "shape_config", "shape_message_place", "shape_setback", "shape_next", "shape_after_kind", "shape_after_entry", "shape_place", "shape_path", "shape_path_twice", "shape_file_missing", "shape_file_size", "shape_hash", "shape_seconds", "shape_picture_scene", "shape_picture_from", "shape_sound_scene", "shape_sound_from", "shape_voice_scene", "shape_voice_lines", "dead_end", "dead_end_fallback", "never_ends", "instant_loop", "no_option", "never_shown", "never_available", "never_taken", "ending_unreachable", "always_skipped", "after_only", "setback_by_default", "setback_only", "same_either_way", "caption_none", "caption_gap", "picture_unused", "sound_unused", "music_missing", "text_gap", "speaker_unknown", "notes_closed", "not_fully_checked", "label_empty", "name_doubtful", "scene_no_clip", "scene_stale", "clip_aspect", "picture_missing", "picture_long", "sound_missing", "voice_missing", "voice_none", "route_untested"];
export type FindingLevel = "error" | "warning";
export interface Patch {
    op: "add" | "remove" | "replace";
    path: string;
    value?: unknown;
}
/** Tries every state a viewer can be in (section 7 of the format): { findings, states, complete }. The story must have passed `checkShape`. Stops after `limit` states and reports that. */
export declare function walkStory(story: StoryBody, limit?: number): Walk;
export interface Walk {
    findings: Finding[];
    states: number;
    /** False when the walk stopped at the limit. */
    complete: boolean;
}
/** Media that a story uses and its package does not contain. None of it stops a viewer. */
export declare function packageGaps(story: Packed): Finding[];
/** A story with what its package holds; of pictures, sounds and music only what the checks below read. */
export type Packed = StoryBody & Pick<Manifest, "clips" | "notes"> & {
    pictures?: Comes;
    sounds?: Comes;
    music?: Record<string, unknown>;
};
/** `manifest.json`. A draft may have no `storyId`, `clips` or `files`. */
export interface Manifest extends StoryBody {
    /** Where story.schema.json lies, for an editor of text. */
    $schema?: string;
    format: typeof FORMAT;
    formatVersion: typeof FORMAT_VERSION;
    notes?: Notes;
    /** How long the shortest and the longest path take, as the packer has measured them. */
    seconds?: [least: number, most: number];
    cover?: PictureFile;
    clips?: Record<string, PackageClip>;
    /** By scene. A scene with a clip shows the clip. */
    pictures?: Record<string, PackagePicture[]>;
    /** By the name scenes use. */
    music?: Record<string, PackageMusic>;
    /** By scene. */
    sounds?: Record<string, PackageSound[]>;
    voices?: PackageVoices;
    files?: PackageFile[];
}
declare const FORMAT = "interactive-story";
declare const FORMAT_VERSION = 1;
/** What somebody needs who writes on in this story, and no viewer is told: in a package only where others may (`credits.remix`). */
export interface Notes {
    /** What is really behind the story. */
    truth?: Text;
    /** How every picture of it looks: light, lens, colour. */
    style?: Text;
    cast?: CastMember[];
    x?: unknown;
}
/** Somebody or something a writer has to know: see `Notes`. */
export interface CastMember {
    /** For a person the one in `people`. */
    name: Text;
    /** Left out: a person. */
    kind?: (typeof CAST_KINDS)[number];
    /** The viewer plays this one. */
    you?: boolean;
    /** Who it is and what they want. */
    about?: Text;
    /** What one sees of it, as somebody needs it who draws it. */
    look?: Text;
    /** A picture that shows just that. */
    picture?: string;
    /** How they sound, in words. */
    voice?: Text;
    /** By language: the voice that has spoken their lines, where a service made it. */
    voices?: Record<string, {
        service: string;
        id: string;
        name?: string;
        x?: unknown;
    }>;
    x?: unknown;
}
declare const CAST_KINDS: readonly ["person", "place", "thing", "narrator"];
/** A picture, or the video of one: one file, or one per language, chosen as the language of a text is. */
export type PictureFile = string | Record<string, string>;
export interface PackageClip {
    file: string;
    seconds: number;
    /** By language. */
    captions?: Record<string, string>;
    /** The language that is spoken in it: who hears the story in another one is told the scene in pictures, where it has them. */
    spoken?: string;
    /** Its own music is in it: that of the story is not heard under it. */
    music?: boolean;
    /** How its captions look: all of them, and single ones in the language that is spoken, by their number from 1. */
    captionLook?: {
        all?: CaptionLook;
        own?: Record<string, CaptionLook>;
        x?: unknown;
    };
    x?: unknown;
}
export interface CaptionLook {
    /** How large against what a line has: 1 is as large. */
    scale?: number;
    color?: string;
    /** A run of colours over the words, in place of one. */
    fill?: string;
    font?: string;
    weight?: number;
    italic?: boolean;
    underline?: boolean;
    /** Between letters, in em. */
    spacing?: number;
    /** From row to row, against their size. */
    leading?: number;
    align?: "left" | "center" | "right";
    /** An edge round the letters: how wide in em, and its colour. */
    edge?: [number, string];
    /** What lies behind the words. */
    box?: string;
    shadow?: string;
    /** Where on the picture, in shares of it: from the left, how wide, and its top or its bottom edge. `middle`: `top` is the middle of the words. */
    place?: {
        left: number;
        width: number;
        top?: number;
        bottom?: number;
        middle?: boolean;
    };
}
export interface PackagePicture extends Moment {
    file: PictureFile;
    /** It moves: a video that begins with just this picture, plays once without a sound and stands on its last frame. */
    video?: PictureFile;
    /** So many seconds of the video are to be seen: its line does not go on by itself before. */
    stays?: number;
    /** It comes over the one before and not with a cut. */
    dissolve?: boolean;
    /** What it shows, for people who cannot see it. */
    alt?: Text;
    x?: unknown;
}
/** When something comes: with a line of the scene's text (from 1), or when this share of it (0 to 1) has been said or read. */
export interface Moment {
    from?: number;
    at?: number;
}
export interface PackageMusic {
    file: string;
    /** Length of the loop: decoders add silence at the end of a file. */
    seconds: number;
    x?: unknown;
}
/** A sound that is heard once over the pictures of a scene, in every language the same. */
export interface PackageSound extends Moment {
    file: string;
    /** The place itself (rain, a hall, a room): over and over from its line to the end of the scene, and on into the next scene that has the same one. `seconds`: how long one round is. */
    loop?: boolean;
    seconds?: number;
    x?: unknown;
}
/** By scene and language: a sound file for each line of the text in that language, null where nobody speaks. */
export type PackageVoices = Record<string, Record<string, Array<string | null>>>;
export interface PackageFile {
    path: string;
    bytes: number;
    sha256: string;
    /** How long a sound or a video lasts. */
    seconds?: number;
    x?: unknown;
}
export type Comes = Record<string, readonly {
    from?: number;
}[]>;
/**
 * `speaker_unknown`: a line begins like speech, but by nobody in `people`. Reported once for each such name, at its first line, if it is as short as
 * a name, occurs more than once, or would count as a name in a player without `people`. `fix`: the complete list of who speaks.
 */
export declare function unknownSpeakers(story: StoryBody): Finding[];
/** What difference each choice of a story makes. The story must have passed `checkShape`. `clips` and `voices` give the length of a path; `limit`: the most states to try. */
export declare function weigh(story: StoryBody, clips?: ClipMap | null, voices?: VoiceSeconds, limit?: number): Weights;
/**
 * Clip of each node by id. `null` means clip information is unknown (no
 * resolver yet); a missing entry means the node has no clip.
 */
export type ClipMap = Record<string, Clip>;
/** What is known about a node's clip. */
export interface Clip {
    seconds: number;
    stale?: boolean;
    url?: string;
    width?: number;
    height?: number;
    /** A scene that was cut: the language that is spoken in it. Who reads another one gets the pictures, when those speak it. */
    language?: string;
    /** The music is in it. */
    music?: boolean;
}
/** How long the voices of a story are: by scene, language and line as it is written. */
export type VoiceSeconds = Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>>;
export interface Weights {
    /** Every choice of the story in its order; one of which nothing can be said has only its `node`. */
    choices: Weight[];
    /** Endings whose last clip or picture is also that of another ending, on whatever path one comes. */
    sameLast: string[];
}
export interface Weight {
    node: string;
    same?: true;
    /** null: nobody can say how long, because the viewer decides it, or a clip is not there yet. */
    seconds?: number | null;
    /** With `same` and `seconds`: the place from which on all is the same, where it is one. */
    meets?: string;
    /** Choices, scenes and endings, in the order of the story. */
    later?: string[];
    next?: true;
    endings?: string[];
}
/** The number of scenes, choices, endings and paths, and the length of the shortest and the longest path. */
export declare function storyStats(story: StoryBody, clips?: ClipMap | null, routeSet?: RouteSet): StoryStats;
export interface RouteSet {
    routes: Route[];
    /** The list stopped at ROUTE_CAP. */
    capped: boolean;
    /** The story has a loop: one route per ending is listed. */
    loops: boolean;
}
export interface Route {
    key: string;
    /** The nodes on it, branches and skipped choices included. */
    nodes: string[];
    endingId: string;
    /** Length when every timer runs out, with a guess for what is read; null while nothing is known of the clips. */
    seconds: number | null;
}
export interface StoryStats {
    scenes: number;
    choices: number;
    branches: number;
    endings: number;
    extensions: number;
    routes: number;
    routesCapped: boolean;
    loops: boolean;
    /** Shortest and longest route; null when there is none or a length is unknown. */
    minSeconds: number | null;
    maxSeconds: number | null;
}
/** A finding (`code`, `params`) as a sentence. `language`: "zh…" is Chinese, everything else English. `story`: only needed to recognize a newer one.
 * @returns {string} */
export declare function sentence({ code, params }: {
    code: string;
    params?: Record<string, unknown>;
}, language?: string, story?: unknown): string;
/** Who speaks in this story, by every name in every language, for `linesOf`; undefined if the story has no `people`. */
export declare function namesIn({ people }: Pick<StoryBody, "people">): Names;
/** Who speaks, where the story says it (`people`), by every name they are given in any language; undefined: it does not say it. */
export type Names = ReadonlySet<string> | undefined;
/** The lines of a text, trimmed and without empty ones. `names`: who speaks in the story (`namesIn`). */
export declare function linesOf(text: string, names?: Names): Line[];
export interface Line {
    /** Who says it; "" when nobody does. */
    name: string;
    words: string;
    /** Name and words as they are written. */
    whole: string;
}
/**
 * A line as a viewer reads it, without the direction for the speaker ("Leo (quietly): ..."). A line that nobody says keeps its brackets, and so
 * does a line that has nothing else.
 */
export declare function shownLine({ name, words }: Pick<Line, "name" | "words">): Pick<Line, "name" | "words">;
/** The same, over a picture: a line that is only a description in brackets has no text there. */
export declare function overPicture(line: Pick<Line, "name" | "words">): Pick<Line, "name" | "words">;
/** How long a text without a voice is shown when the story advances by itself. Chinese, Japanese and Korean characters count three times. */
export declare function readingSeconds(text: string): number;
/** Which of a scene's pictures is shown at a line (both counted from 0) once `share` of the line has passed. `from` in the pictures counts lines from 1. */
export declare function pictureAt(pictures: readonly Moment[], line: number, share?: number): number;
/** A state machine for this story, in `idle`, or in `error` if the host found problems. Send `restart` to start. */
export declare function createPlayback(story: StoryBody, clips?: ClipMap | null, options?: PlaybackOptions): PlaybackState;
export interface PlaybackOptions {
    start?: PlaybackStart;
    /** Route key to play automatically: its options are taken when a timer runs out. */
    forcedRoute?: string | null;
    /** The viewer's language; texts without it come in the story's default language. */
    language?: string;
    /** Values from the episode before (`carry`). */
    handed?: Record<string, unknown>;
    /** By scene; a scene with a clip shows the clip. */
    pictures?: Readonly<Record<string, readonly ScenePicture[]>>;
    /** By scene; heard only where the scene is told in pictures. */
    sounds?: Readonly<Record<string, readonly SceneSound[]>>;
    /** By scene and language: the address of each line's voice, null where nobody speaks. */
    voices?: Readonly<Record<string, Readonly<Record<string, readonly (string | null)[]>>>>;
    /** Lines and cards without a voice go on by themselves, after the time it takes to read them (event `auto` changes it). */
    auto?: boolean;
    /** Extension kinds the host can run itself, with their version; every other one shows its fallback. */
    extensions?: Readonly<Record<string, number>>;
    problems?: readonly Finding[];
}
/**
 * From the beginning, at a node (`at` seconds into a scene, or lines where it is told in pictures), or `secondsBefore`
 * the options of a choice appear (at the last line where the scene before it is told in pictures).
 * `picks`: what was taken at the choices shown on the way there, from the beginning. The place is then reached
 * in just the state of that time; without them, or when they no longer lead there, a way is found. `played`: seconds
 * watched on another day, for the `end` event.
 */
export type PlaybackStart = "beginning" | (({
    node: string;
    at?: number;
} | {
    choice: string;
    secondsBefore: number;
}) & {
    picks?: readonly string[];
    played?: number;
});
/** A picture of a scene as the host has it. */
export interface ScenePicture extends Moment {
    url: string;
    /** It moves: a video that begins with this picture. */
    video?: string;
    dissolve?: boolean;
    alt?: Text;
    /** So many seconds of its video are to be seen before its line goes on by itself. */
    stays?: number;
}
/** A sound of a scene as the host has it: heard once; or, with `loop`, the place itself, which goes on (`placeSound`). */
export interface SceneSound extends Moment {
    url: string;
    loop?: boolean;
    seconds?: number;
}
export interface PlaybackState {
    readonly phase: PlaybackPhase;
    /** The node the playhead is on. */
    readonly node: string | null;
    /** Seconds into the current scene, or since a card appeared. */
    readonly position: number;
    readonly screen: PlaybackScreen | null;
    readonly choice: OpenChoice | null;
    readonly ending: PlaybackEnding | null;
    readonly error: {
        code: FindingCode;
        node: string | null;
        findings: readonly Finding[];
    } | null;
    /** Nodes whose clips should be loaded now, most likely first (never the one on screen). */
    readonly preload: readonly string[];
    /** What the viewer (or the timer) took at each choice shown, joined by "-"; "_" at an ending reached without one. */
    readonly routeKey: string;
    readonly log: readonly LogEntry[];
    /** following: the run is still on the forced route; left: it went elsewhere; invalid: there is no such route. */
    readonly forced: {
        key: string;
        status: "following" | "left" | "invalid";
    } | null;
    /** Seconds of this run (passed steps at their length). */
    readonly elapsed: number;
    /** `elapsed` and what is left if every timer runs out; null when that is not known. */
    readonly total: number | null;
    /** The name of the music that is on; null: silence. */
    readonly music: string | null;
    /** Lines and cards go on by themselves. */
    readonly auto: boolean;
    /** Seconds until the line or the card on screen goes on by itself; null: it waits for the viewer, or for the end of its voice. */
    readonly goesOnIn: number | null;
    /** The last words are about to go and a clip follows: they, and what darkens the picture under them, go before the cut. */
    readonly fading: boolean;
    /** Seconds really played: what was skipped does not count. */
    readonly played: number;
    /** The variables now, for the play-test. */
    readonly values: Readonly<Record<string, Value>>;
    /** Bookkeeping of the machine; not part of the UI contract. */
    readonly internal: Machine;
}
/** `scene`: a clip plays. `card`: a text waits for the viewer, whole or line by line over pictures. `choice`: options over a still picture or a card. */
export type PlaybackPhase = "idle" | "scene" | "card" | "choice" | "extension" | "ended" | "error";
/** What the picture shows. */
export interface PlaybackScreen {
    node: string;
    kind: "clip" | "card" | "pictures";
    url?: string;
    /** Clip length; 0 for a card. */
    seconds: number;
    /** Token of the effect that put it on screen; media events carry it back. */
    token: number;
    /** True when the picture stands still at its end. */
    held: boolean;
    /** Card: what it says. */
    title: string;
    text: string;
    /** Pictures: the text in lines, the one that is read now (0-based), and the picture behind it. */
    lines: readonly Line[];
    line: number;
    picture: ShownPicture | null;
    /** The address of the line's voice. */
    voice: string | null;
}
/**
 * What stands behind a line. With `video` it moves: the video plays once from its beginning when the picture comes, without a
 * sound, and stands on its last frame. It decides nothing, so the machine only says when: `turn` is a new number each time.
 */
export interface ShownPicture {
    url: string;
    alt: string;
    dissolve: boolean;
    video?: string;
    turn?: number;
}
export interface OpenChoice {
    id: string;
    title: string;
    prompt: string;
    options: PlaybackOption[];
    /** False: it waits for the viewer. */
    timed: boolean;
    /** What is taken when the timer runs out: an option, "timeout", or null when nothing is. */
    timeoutId: string | null;
    /** True when `timeoutId` comes from the forced route. */
    forced: boolean;
    secondsLeft: number;
    totalSeconds: number;
    /** overlay: the scene keeps playing under it; hold: the picture stands still. */
    mode: "overlay" | "hold";
}
export interface PlaybackOption {
    id: string;
    label: string;
    /** 1-based position on screen: the key that picks it. */
    number: number;
    /** Shown but not to be taken; `label` stays, `lockedText` says why. */
    locked: boolean;
    lockedText: string;
    /** Where the middle of its button stands on the picture (shares of width and height); absent: below, with the others. */
    place?: readonly [number, number];
}
export interface PlaybackEnding {
    id: string;
    title: string;
    summary: string;
    /** Who wrote the way to it, where it was somebody else than the author of the story; else empty. */
    author: string;
    hidden: boolean;
    /** No ending: the way breaks off, and the viewer goes back to the choice. */
    setback: boolean;
    /** The episode is over but the story is not. */
    continues: boolean;
    /** The storyId of the episode it goes on in; null when there is none, or nobody said which. */
    next: string | null;
    /** What characters think of the viewer, by what was done: at most three. */
    remarks: readonly {
        by: string;
        text: string;
    }[];
    /** What comes after it, for a viewer who wants it: nothing of it has happened until it is `open`. */
    after: After | null;
    /** The messages (`std.message`) of the after part so far; without a reply only the last one can be. */
    talk: readonly Talk[];
}
/** The extension node of the after part that waits for the viewer. */
export interface After {
    node: string;
    /** What to call it before it is opened: the character of a message, else the node's title. */
    name: string;
    /** Shown by a host without this kind, until the viewer continues. */
    text: string;
    /** The host runs it. */
    own: boolean;
    open: boolean;
}
/** A message a character wrote, and what became of it. */
export interface Talk {
    node: string;
    character: string;
    message: string;
    replies: readonly {
        id: string;
        label: string;
    }[];
    /** The id of the reply that was picked. */
    picked: string | null;
    /** What the character says to it; "" when nothing. */
    answer: string;
}
export interface LogEntry {
    node: string;
    kind: "scene" | "choice" | "branch" | "extension" | "ending";
    /** False for the scene that plays and the choice that is open. */
    done: boolean;
    /** Choice: what was taken. Extension: its outcome. */
    option?: string;
    by?: PickSource;
    /** Branch: the case taken, null for `else`. */
    case?: number | null;
    /** Seconds this step adds to the run. */
    seconds: number;
    /** Never shown in this run (passed by a start point). */
    skipped: boolean;
    /** Entered after its beginning. */
    partial: boolean;
    /** Scene: the state just before it was entered. */
    before?: State;
}
/** Who decided: the viewer, the timer, nobody (a skipped choice), the forced route, or a start point that passed it. */
export type PickSource = "viewer" | "time" | "only" | "forced" | "seek";
export interface State {
    values: Record<string, Value>;
    /** Nodes entered so far. */
    visited: Set<string>;
    /** Everything ever taken: "c1.a", "c1.timeout", "m1.fail". */
    taken: Set<string>;
    /** `once` changes already used: the place of the list and the position in it. */
    used: Set<string>;
}
export interface Machine {
    readonly story: StoryBody;
    readonly clips: ClipMap;
    readonly options: PlaybackOptions;
    /** Picks of the forced route, in order; null when there is none. */
    readonly forcedPicks: readonly string[] | null;
    readonly rules: State;
    readonly log: readonly LogEntry[];
    readonly ahead: Ahead | null;
    readonly length: number;
    /** The clip has ended before the scene's length. */
    readonly mediaOver: boolean;
    readonly open: {
        id: string;
        options: ShownOption[];
        used: number;
        openAt: number;
    } | null;
    readonly token: number;
    /** Seconds really played: what was skipped or sought does not count. */
    readonly played: number;
    readonly auto: boolean;
    readonly goesOnIn: number | null;
    /** How long the line on screen has stood, and how much of it is over (0 to 1), for what comes inside it. */
    readonly lineSeconds: number;
    readonly lineShare: number;
    /** Which of the scene's pictures is on screen, and how many moving ones have come so far. */
    readonly place: number;
    readonly turns: number;
}
/** The next stop, and the state in which it is reached. */
export interface Ahead {
    stop: Stop;
    state: State;
    /** The state just before the stop, when it is a scene or an ending. */
    before?: State;
}
export interface Stop {
    /** The node that needs time or the viewer; null when the way ends before one. */
    node: string | null;
    /** The options on screen when `node` is a choice. */
    options: ShownOption[];
    steps: Step[];
    /** Why there is no node to stop at. `no_link`: an unfinished story. */
    problem?: {
        code: "instant_loop" | "no_option" | "no_link";
        node: string;
    };
}
export interface ShownOption {
    option: ChoiceOption;
    /** Shown, but its condition is not met. */
    locked: boolean;
}
/** What happened on the way to the next stop, in order: a node entered, a skipped choice's option, a branch's case (null: `else`). */
export type Step = {
    kind: "node";
    node: string;
} | {
    kind: "only";
    node: string;
    option: string;
} | {
    kind: "case";
    node: string;
    case: number | null;
};
/** Takes one event; returns the next state and the effects. */
export declare function stepPlayback(state: PlaybackState, event: PlaybackEvent): PlaybackResult;
export type PlaybackEvent = {
    type: "mediaTime";
    seconds: number;
    token?: number;
} | {
    type: "mediaEnded";
    token?: number;
}
/** `heard`: the share of the line's voice that has been said. */
 | {
    type: "tick";
    dt: number;
    heard?: number;
} | {
    type: "pick";
    optionId: string;
}
/** The viewer continues: the next line, on from a card, or closes what the after part shows. */
 | {
    type: "next";
}
/** One line back in a scene told in pictures. */
 | {
    type: "previous";
}
/** On to the next choice, or to the first scene that is not one of `seen`; ignored in a scene that is none of them. */
/** The voice of the line on screen has ended, or cannot be heard (then the line is one without a voice). */
 | {
    type: "voice";
    line: number;
    ended: boolean;
    token?: number;
}
/** The viewer lets the story go on by itself, or no longer. */
 | {
    type: "auto";
    on: boolean;
}
/** The viewer opens what comes after the ending. */
 | {
    type: "open";
}
/** A host that runs an extension reports how it ended. */
 | {
    type: "outcome";
    outcome: string;
}
/** Move inside the scene, up to the point where its choice opens; an open choice cannot be moved. */
 | {
    type: "seek";
    at: number;
}
/** Start again from the configured start (also the first start from `idle`). */
 | {
    type: "restart";
}
/** Back to something of this run (its state is restored), else on or from the start to it. */
 | {
    type: "goto";
    start: PlaybackStart;
};
export interface PlaybackResult {
    state: PlaybackState;
    effects: PlaybackEffect[];
}
export type PlaybackEffect = 
/** Show the node's clip from `from` seconds and play it; `loop`: again and again (a choice's own clip). */
{
    type: "play";
    node: string;
    url?: string;
    from: number;
    token: number;
    loop: boolean;
}
/** Show the node's clip paused at `at`. */
 | {
    type: "still";
    node: string;
    url?: string;
    at: number;
    token: number;
} | {
    type: "card";
    node: string;
    token: number;
}
/** Nothing to show (a choice reached with no scene before it). */
 | {
    type: "clear";
}
/** Pause media and keep the picture. */
 | {
    type: "stop";
}
/** Show a pick's `notice` for a moment. */
 | {
    type: "notice";
    text: string;
}
/** Play a sound once, to its end. */
 | {
    type: "sound";
    url: string;
} | {
    type: "emit";
    event: StoryEvent;
};
/** What the page around the player hears (section 6 of the format). */
export type StoryEvent = {
    name: "node";
    id: string;
} | {
    name: "choice";
    id: string;
} | {
    name: "pick";
    choice: string;
    option: string;
    by: "viewer" | "time" | "only";
    ms: number;
} | {
    name: "outcome";
    node: string;
    outcome: string;
    fallback: boolean;
    variables: Record<string, Value>;
} | {
    name: "end";
    ending: string;
    setback?: true;
    picks: Record<string, string>;
    variables: Record<string, Value>;
    ms: number;
} | {
    name: "error";
    code: string;
};
/** Where the viewer is, to continue later. Null before the first scene, at an ending, and while nothing would be lost by starting again. At a setback: the scene before the choice that led there. */
export declare function placeOf({ phase, ending, log: whole, played }: PlaybackState): Place | null;
/** Where a viewer is, in what is enough to come back on another day: the last scene and what was picked before it. */
export interface Place {
    node: string;
    picks: string[];
    /** Seconds played when this was noted. */
    played: number;
}
/** Whether these picks lead from the beginning to the node, so that a viewer can continue there in the state they had. */
export declare function leadsTo(story: StoryBody, node: string, picks: readonly string[], handed?: Record<string, unknown>): boolean;
/** The last choice the viewer was asked. */
export declare function lastChoice(log: readonly LogEntry[]): string | null;
export declare const LIMITS: {
    readonly nodes: 2000;
    readonly variables: 200;
    readonly files: 20000;
    readonly manifestBytes: number;
    /** Objects and lists one inside the other, the whole story counted. */
    readonly levels: 100;
    readonly options: 6;
    /** Remarks an ending can have, and how many of them are shown. */
    readonly remarks: 9;
    readonly remarksShown: 3;
    readonly timerMin: 2;
    readonly timerMax: 60;
    readonly intSpan: 10000;
    readonly enumValues: 32;
    readonly conditionLevels: 8;
    readonly conditionParts: 100;
    readonly labelLength: 80;
    readonly promptLength: 200;
    readonly textLength: 2000;
    /** Stories in the line a story comes from, and the signs of an address. */
    readonly parents: 100;
    readonly parentOptions: 100;
    readonly people: 200;
    readonly urlLength: 500;
    readonly pathLength: 120;
    readonly captionBytes: number;
    readonly pictureBytes: number;
    readonly movingBytes: number;
    /** Seconds a line can wait for the film of its picture. */
    readonly stays: 600;
    readonly musicBytes: number;
    /** Nodes in a row that take no time and show nothing. */
    readonly instantNodes: 100;
    /** States the checker walks before it says `not_fully_checked`. */
    readonly states: 200000;
};
export {};
