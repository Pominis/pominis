# Reference

Generated from the code by `build.mjs`; a test keeps it up to date. The story file is described in [FORMAT.md](FORMAT.md). To get started, see the [README](README.md).

## Commands

```
node kit.mjs new    <new folder>          create a small story that plays, to start from
node kit.mjs check  <story>               check that every path reaches an ending and that the files are right; says what to do next
                                      --json: output for programs; --strict: warnings count as errors; --lang zh: in Chinese
node kit.mjs meet   <story>               list the places where paths meet again, for someone other than the author to proofread
node kit.mjs play   <story> [--port n]    play it in a browser on this computer; the page reloads when you save (--quiet: only print the address)
node kit.mjs pack   <story> [out]         make out.html (text only), out.zip or a folder: opens with a double click, works on any web host
node kit.mjs pack   <episode> <episode>… --out <out>   pack the episodes of a series in one ZIP or folder, each leading to the next
node kit.mjs ending <story> <new folder>  open someone else's story to write your own ending
node kit.mjs import <folder> [--out <new folder>]   turn finished clips and a table of what leads where (template/) into a story; needs ffmpeg

<story>: a story.json, a folder with a story.json or the outline.json of a new story, or a packed story (.html, .zip). FORMAT.md describes the format.
Exit codes: 0 success, 1 a problem with the story, 2 wrong usage.
```

`check --json` prints `{ findings: [{ code, level, place, text, params?, fix?, line? }], stats, speaks, choices, sameLast }`; `place` is a JSON Pointer, `fix` a JSON Patch that removes the finding, `choices` says what difference each choice makes ([section 7](FORMAT.md#7-checking)).

## The player's page

| In the address | |
|---|---|
| `?story=../door/` | a folder with a manifest.json |
| `?story=../door/story.json` | the file itself; it may be a draft |
| `&lang=en` | a language other than the viewer's |
| `&next=../door-2/` | the next episode, which the ending then leads to, in the same form as `story`; repeat it for each further episode |

**Messages to the page around it**, by `postMessage`: `ready`, `node`, `choice`, `pick`, `outcome`, `end`, `sent`, `error`, with the fields of [section 6](FORMAT.md#6-a-story-on-somebodys-page). It accepts no messages.

**Keys**, while the player or nothing has the focus:

| Key | while a film plays | while a line or card is shown | while a choice is open | at an ending |
|---|---|---|---|---|
| 1 to 6 |  |  | choose that option |  |
| Space | pause or resume | next line | pause or resume |  |
| K | pause or resume, without advancing a line | pause or resume, without advancing a line | pause or resume, without advancing a line |  |
| ← | 5 seconds back | previous line | move to the neighbouring option; Enter chooses it |  |
| → | 5 seconds forward | next line | move to the neighbouring option; Enter chooses it |  |
| ↑ |  |  | move to the neighbouring option; Enter chooses it |  |
| ↓ |  |  | move to the neighbouring option; Enter chooses it |  |
| J | 10 seconds back |  |  |  |
| L | 10 seconds forward |  |  |  |
| < | slower | slower | slower | slower |
| > | faster | faster | faster | faster |
| R |  |  |  | play again from the beginning |
| F | full screen on or off | the same | the same | the same |

**What it stores**, in the viewer's browser only (`localStorage` of the site it is on):

| | |
|---|---|
| `pominis.player.seen.v1.…` | the scenes, options and endings seen in the story with this `storyId`; the story map is drawn from them |
| `pominis.player.place.v1.…` | where the viewer stopped, until they reach an ending |
| `pominis.player.series.v1.…` | what the last episode of the series with this `series.id` handed on |
| `pominis.player.endings.v1.…` | endings found with a player from before December 2026; read, never written |
| `pominis.player.captions.v1` | captions on or off |
| `pominis.player.captionLanguage.v1` | the caption language |
| `pominis.player.auto.v1` | whether lines advance by themselves |
| `pominis.player.volume.v1` | the volume |

### For a page of the player's own address

A page on the same origin as the player can show the title and the ending itself and use its own buttons. Before the player's script runs, it sets `window.pominisEpisode` to an episode with `host: true`, or to a promise of one. `window.pominisPlayer` is then available.

```ts
interface PackedEpisode {
  /** The package's folder, relative to the page. */
  folder: string;
  /** The text of manifest.json in that folder. */
  manifest: string;
  /** The caption files, by their name in the package. On the web, a file that is not here is loaded shortly before its scene. */
  texts: Record<string, string>;
  /** Interface text in languages the player does not include, by language (words/en.json explains how to add one). */
  words?: Record<string, Translation>;
  /** A script that contains the sounds in base64: a page opened from disk may play a video file, but cannot pass a sound file to Web Audio. */
  soundsIn?: string;
  /** The same in older packages, inline. */
  sounds?: Record<string, string>;
  /** The pages of other episodes in the same package, relative to this page, by `storyId`. */
  beside?: Record<string, string>;
  /** The page around the player, on the same origin, shows the title and the ending itself (host.ts). */
  host?: boolean;
  /** With `host`: lines without a voice advance by themselves, too, unless the viewer has turned that off. */
  auto?: boolean;
  /** With `host`: what the page has stored for this viewer from the previous episode (the `variables` of its `end`). It takes precedence over what this browser has stored. */
  handed?: Record<string, unknown>;
  /** Smaller versions of some clips, by the clip's name in the package: their path in the same folder, and their size. */
  small?: SmallFiles;
  /** With `host`: this story is an ending someone added to another story; `by` is shown under their option, "by Ann" (added.ts). */
  theirs?: { by: string };
}

interface HostPlayer {
  /** Starts at this place, or without one where the viewer stopped in this browser. Call it in the viewer's own tap or click. */
  start(at?: HostStart): void;
  /** Restarts from the beginning. */
  again(): void;
  /** Goes back to just before the last choice, or to the beginning if there was none. */
  back(): void;
  /**
   * The road not taken (door.ts): the other option, the first picture behind it, and `go` to take it. `theirs`: it leads to the ending someone
   * added, which this page is about; it is offered before any other until that ending has been reached (added.ts).
   */
  door(): { words: string; picture: string | null; theirs: boolean; go(): void } | null;
  /** The picks in order, joined by "-"; "_" at an ending that was reached without one. */
  way(): string;
  /** The choices made so far, in order; the viewer may answer one of them differently ("What if…?"). */
  asked(): string[];
  /** Where the viewer is, to continue later; null at an ending and while nothing would be lost by starting again. */
  place(): HostPlace | null;
  /** What is on screen now; null before the start and at an ending. */
  moment(): HostMoment | null;
  /** Pauses everything, including the music and a line that waits; or resumes. */
  hold(on: boolean): void;
  /** Goes back one line. */
  line(): void;
  sound(on: boolean): void;
  captions(on: boolean): void;
  /** Call it again whenever one of them changes. */
  buttons(mine: HostButtons): void;
  now(): HostNow;
  /** Calls back after every change; returns a function that stops it. */
  watch(changed: () => void): () => void;
}

interface HostNow {
  /** `begun`: started in this visit. `kept`: there is a saved position from an earlier visit, and `start` continues there. */
  begun: boolean;
  kept: boolean;
  ended: boolean;
  held: boolean;
  /** The choice whose options are shown. */
  choice: string | null;
  /** Whether there is a previous line. */
  line: boolean;
  sound: boolean;
  /** The viewer has turned the sound off, as opposed to the browser not allowing sound yet. */
  quiet: boolean;
  /** Null if the story has none. */
  captions: boolean | null;
  /** The story has become visible since it started, so the page can remove its own cover. */
  seen: boolean;
  /** The address of the picture on screen; null while a clip or a card is shown. */
  picture: string | null;
  /** At an ending: what the characters think of this viewer. */
  remarks: readonly { by: string; text: string }[];
}
```

## `core.mjs`

For Node and browsers, without a user interface or a clock of its own. These names are stable within version 1 of the format and have types ([`core.d.mts`](core.d.mts)); everything else in the file is internal to the Studio and may change. [`test/clock.mjs`](test/clock.mjs) uses it to play a story from the first scene to the ending in a hundred lines.

### Reading a story

```ts
function upgradeManifest(raw: JsonObject): JsonObject
```
Converts a manifest written before the format became version 1. Any other value is returned unchanged.

```ts
function isNewer(raw: unknown): boolean
```
Whether the story was written by a newer Studio, or in a newer version of the format, than this one.

```ts
function readPlaces(text: string)
```
Positions in the text of a file, which parsing loses. The text must be valid JSON. Returns { lineOf, twice }. lineOf("/nodes/hall/next") → 19, the line of that place, or of its nearest parent if it does not exist; twice → [{ place, line, first }], names that occur twice in one object, with both lines. A JSON parser keeps only one of them, usually the last.

```ts
function pickText(text: Text | undefined, defaultLanguage: string, language: string = defaultLanguage): string
```
The text for a viewer who reads `language`: the exact tag, else the same language in the same script, else the same language, else the default language.

```ts
function toldIn(story: StoryBody, reads: readonly string[]): string
```
The story's language for a viewer who reads the languages `reads`, best first: the best one the story has, else its default.

```ts
function isPackagePath(value: string): boolean
```
Whether a name is a valid path in a package: below its folder, in characters that every system and web host accepts. The player requests nothing else.

```ts
function isAddress(value: unknown): value is string
```
Whether a viewer may open this address: https, a plain host, and characters encoded as a browser writes them.

```ts
function isLanguageTag(value: unknown): value is string
```
Whether this is a BCP 47 language tag: `en`, `zh-Hans`, `pt-BR`.

### Checking a story

```ts
function checkShape(raw: unknown, options: ShapeOptions = {}): Finding[]
```
Everything wrong with the shape of a story: sections 2 to 5 and 9 of the format. Accepts any value and never throws. `published`: check it as a package, which has `storyId`, `clips` and `files`; `bytes`: the size of its file.

```ts
function walkStory(story: StoryBody, limit: number = LIMITS.states): Walk
```
Tries every state a viewer can be in (section 7 of the format): { findings, states, complete }. The story must have passed `checkShape`. Stops after `limit` states and reports that.

```ts
function packageGaps(story: Packed): Finding[]
```
Media that a story uses and its package does not contain. None of it stops a viewer.

```ts
function unknownSpeakers(story: StoryBody): Finding[]
```
`speaker_unknown`: a line begins like speech, but by nobody in `people`. Reported once for each such name, at its first line, if it is as short as a name, occurs more than once, or would count as a name in a player without `people`. `fix`: the complete list of who speaks.

```ts
function weigh(story: StoryBody, clips?: ClipMap | null, voices?: VoiceSeconds, limit: number = LIMITS.states): Weights
```
What difference each choice of a story makes. The story must have passed `checkShape`. `clips` and `voices` give the length of a path; `limit`: the most states to try.

```ts
function storyStats(story: StoryBody, clips?: ClipMap | null, routeSet: RouteSet = enumerateRoutes(story, clips)): StoryStats
```
The number of scenes, choices, endings and paths, and the length of the shortest and the longest path.

```ts
function sentence({ code, params = {} }: { code: string, params?: Record<string, unknown> }, language: string = 'en', story: unknown = null)
```
A finding (`code`, `params`) as a sentence. `language`: "zh…" is Chinese, everything else English. `story`: only needed to recognize a newer one.

### Who says what, and for how long

```ts
function namesIn({ people }: Pick<StoryBody, "people">): Names
```
Who speaks in this story, by every name in every language, for `linesOf`; undefined if the story has no `people`.

```ts
function linesOf(text: string, names?: Names): Line[]
```
The lines of a text, trimmed and without empty ones. `names`: who speaks in the story (`namesIn`).

```ts
function shownLine({ name, words }: Pick<Line, "name" | "words">): Pick<Line, "name" | "words">
```
A line as a viewer reads it, without the direction for the speaker ("Leo (quietly): ..."). A line that nobody says keeps its brackets, and so does a line that has nothing else.

```ts
function overPicture(line: Pick<Line, "name" | "words">): Pick<Line, "name" | "words">
```
The same, over a picture: a line that is only a description in brackets has no text there.

```ts
function readingSeconds(text: string): number
```
How long a text without a voice is shown when the story advances by itself. Chinese, Japanese and Korean characters count three times.

```ts
function pictureAt(pictures: readonly Moment[], line: number, share = 0): number
```
Which of a scene's pictures is shown at a line (both counted from 0) once `share` of the line has passed. `from` in the pictures counts lines from 1.

### Playing a story

```ts
function createPlayback(story: StoryBody, clips?: ClipMap | null, options: PlaybackOptions = {}): PlaybackState
```
A state machine for this story, in `idle`, or in `error` if the host found problems. Send `restart` to start.

```ts
function stepPlayback(state: PlaybackState, event: PlaybackEvent): PlaybackResult
```
Takes one event; returns the next state and the effects.

```ts
function placeOf({ phase, ending, log: whole, played }: PlaybackState): Place | null
```
Where the viewer is, to continue later. Null before the first scene, at an ending, and while nothing would be lost by starting again. At a setback: the scene before the choice that led there.

```ts
function leadsTo(story: StoryBody, node: string, picks: readonly string[], handed?: Record<string, unknown>): boolean
```
Whether these picks lead from the beginning to the node, so that a viewer can continue there in the state they had.

```ts
function lastChoice(log: readonly LogEntry[]): string | null
```
The last choice the viewer was asked.

## Limits

`LIMITS` of `core.mjs`; lengths in characters, times in seconds.

| | |
|---|---|
| `nodes` | 2,000 |
| `variables` | 200 |
| `files` | 20,000 |
| `manifestBytes` | 8,388,608 |
| `levels` | 100 |
| `options` | 6 |
| `remarks` | 9 |
| `remarksShown` | 3 |
| `timerMin` | 2 |
| `timerMax` | 60 |
| `intSpan` | 10,000 |
| `enumValues` | 32 |
| `conditionLevels` | 8 |
| `conditionParts` | 100 |
| `labelLength` | 80 |
| `promptLength` | 200 |
| `textLength` | 2,000 |
| `parents` | 100 |
| `parentOptions` | 100 |
| `people` | 200 |
| `urlLength` | 500 |
| `pathLength` | 120 |
| `captionBytes` | 1,048,576 |
| `pictureBytes` | 10,485,760 |
| `movingBytes` | 20,971,520 |
| `stays` | 600 |
| `musicBytes` | 20,971,520 |
| `instantNodes` | 100 |
| `states` | 200,000 |

## Checker messages

The parts in braces are filled in from the `params` of the finding.

| Code | | English | 中文 |
|---|---|---|---|
| `shape_name_twice` | error | “{name}” stands here twice, first on line {first}. A program that reads the file sees only one of the two: give one another name, or take it out. | “{name}” 在此出现两次，第一次在第 {first} 行。程序读取时只会看到其中一个：请将其中一个改名或删除。 |
| `shape_format` | error | This is not an interactive story of format version 1: `format` must be "interactive-story" and `formatVersion` 1. | 文件不是第 1 版互动故事格式：format 应为 "interactive-story"，formatVersion 应为 1。 |
| `shape_type` | error | `{field}` has the wrong type; it must be: {expected}. | `{field}` 类型错误，应为：{expected}。 |
| `shape_encoding` | error | This text contains a broken character that cannot be saved. | 此段文字包含无法保存的损坏字符。 |
| `shape_size` | error | The manifest is {bytes} bytes; at most {limit} are allowed. | 清单文件为 {bytes} 字节，上限 {limit}。 |
| `shape_depth` | error | Something here lies more than {limit} levels deep. | 嵌套超过 {limit} 层。 |
| `shape_required` | error | `{field}` is missing. | 缺少 `{field}`。 |
| `shape_unknown_field` | warning | The format has no field `{field}` here; players ignore it. | 格式中此位置没有 `{field}`，播放器会忽略它。 |
| `shape_value` | error | `{field}` must be one of: {allowed}. | `{field}` 只能为：{allowed}。 |
| `shape_limit` | error | `{field}` holds {count} entries; at most {limit} are allowed. | `{field}` 有 {count} 项，最多 {limit} 项。 |
| `shape_id` | error | “{id}” is not a valid id: start with a small letter, then small letters, digits or _, 32 characters at most. | “{id}” 不是有效标识：须以小写字母开头，仅含小写字母、数字和 _，最多 32 个字符。 |
| `shape_story_id` | error | “{id}” is not a valid story id: 4 to 64 small letters and digits. | “{id}” 不是有效的故事标识：须为 4 到 64 个小写字母或数字。 |
| `shape_own_parent` | error | This is the `storyId` of a story it was made from (`parents`). A story of its own needs one of its own: take this one out, and packing makes another. | 此 `storyId` 属于原作（见 `parents`）。改编的故事须有自己的标识：删除此行，打包时将自动生成。 |
| `shape_language` | error | “{language}” is not a language code (examples: en, zh-CN, pt-BR). | “{language}” 不是语言代码（例如 en、zh-CN、pt-BR）。 |
| `shape_url` | error | This has to be an address that begins with https:// (at most {limit} characters). | 须为以 https:// 开头的网址（最多 {limit} 个字符）。 |
| `shape_text_default` | error | This text is missing in the default language ({language}). | 此段文字缺少默认语言（{language}）版本。 |
| `shape_text_length` | error | This text has {length} characters; at most {limit} are allowed here. | 此段文字有 {length} 个字符，上限 {limit} 个。 |
| `shape_range` | error | `min` ≤ `initial` ≤ `max` must hold, with `min` and `max` at most {limit} apart. | 须满足 min ≤ initial ≤ max，且 min 与 max 最多相差 {limit}。 |
| `shape_enum` | error | An enum needs 2 to {limit} different values, and `initial` must be one of them. | enum 变量须有 2 到 {limit} 个不同的值，initial 须为其中之一。 |
| `shape_start` | error | The story starts with an ending. | 故事的开头是结局。 |
| `shape_kind` | error | There is no node kind “{kind}”: use scene, choice, branch or ending; an extension has a dot in its name. | 没有 “{kind}” 类型的节点：可使用 scene、choice、branch、ending；扩展玩法的名称中含一个点。 |
| `shape_link_missing` | error | This leads nowhere yet: `{field}` must name the next node. | 未连接下一个节点（{field}）。 |
| `shape_link_unknown` | error | This leads to “{to}”, which does not exist. | 此处指向 “{to}”，但该节点不存在。 |
| `shape_options` | error | A choice has 1 to {limit} options; this one has {count}. | 一个选择须有 1 到 {limit} 个选项，此处有 {count} 个。 |
| `shape_option_place` | error | `place` is the middle of the button on the picture: two numbers from 0 to 1, from the left and from the top. | place 为按钮中心在画面上的位置：两个 0 到 1 的数，依次为距左侧和距顶部的比例。 |
| `shape_reserved_id` | error | “{id}” is a word of the format and cannot be a name here. | “{id}” 是格式的保留词，不能用作名称。 |
| `shape_duplicate_id` | error | Two options of this choice have the id “{id}”. | 此选择中有两个选项的标识均为 “{id}”。 |
| `shape_timer` | error | The timer must be a whole number of seconds from {min} to {max}; leave it out to wait for the viewer. | 倒计时须为 {min} 到 {max} 的整数秒；如不限时，请省略。 |
| `shape_timer_path` | error | With a timer, a choice needs either a `default` option or a `timeout` path, not both; without a timer it has no `timeout`. | 有倒计时的选择须设置默认选项 default 或超时去向 timeout，且只能设置一个；没有倒计时则不能设置 timeout。 |
| `shape_default` | error | “{default}” cannot be the default: it must be an option of this choice without a condition. | “{default}” 不能作为默认选项：默认选项须为此选择中不带条件的选项。 |
| `shape_condition` | error | This is not a condition: write exactly one of all, any, not, visited, picked, or var with either `value` or `other`; lists may not be empty. | 条件无效：只能使用 all、any、not、visited、picked 之一，或 var 加 value 或 other；列表不能为空。 |
| `shape_condition_size` | error | This condition is too large: at most {levels} levels and {parts} parts. | 条件过大：最多 {levels} 层、{parts} 个部分。 |
| `shape_operator` | error | “{operator}” only works with int variables; “{variable}” is not one. | “{operator}” 仅适用于 int 变量，“{variable}” 不是 int 变量。 |
| `shape_compare` | error | “{variable}” and “{other}” cannot be compared: they need the same type and the same values. | “{variable}” 与 “{other}” 无法比较：类型和可选值须一致。 |
| `shape_unknown_variable` | error | There is no variable “{variable}”. | 变量 “{variable}” 不存在。 |
| `shape_unknown_pick` | error | “{pick}” is not an option, a time-out or an outcome of this story. | “{pick}” 不是此故事中的选项、超时或结果。 |
| `shape_variable_value` | error | This value does not fit the variable “{variable}”. | 该值不适用于变量 “{variable}”。 |
| `shape_change` | error | A change is either `set` with `to`, or `add` with `by`. | 一项变化须为 set 加 to，或 add 加 by。 |
| `shape_outcomes` | error | An extension node needs at least one outcome. | 扩展玩法须至少有一个结果。 |
| `shape_unknown_outcome` | error | “{outcome}” is not one of the outcomes of this node. | “{outcome}” 不是此节点的结果。 |
| `shape_config` | error | This does not follow the rules of {kind}. | 不符合 {kind} 的规则。 |
| `shape_message_place` | error | A character's message comes after an ending; put this node behind one with `after`. | 角色发来的消息须位于结局之后：使用结局的 after 连接到此处。 |
| `shape_setback` | error | A setback sends the viewer back to the choice, so it cannot have “{field}”. | 此处为死路，观众将返回上一个选择，因此不能包含 “{field}”。 |
| `shape_next` | error | `next` names the episode that goes on from this ending, so the ending needs `continues`. | next 指定此结局之后的下一集，因此该结局须有 continues。 |
| `shape_after_kind` | error | A {kind} cannot come after an ending; only branches and extension nodes can. | 结局之后不能连接 {kind}，只能连接 branch 和扩展玩法。 |
| `shape_after_entry` | error | “{to}” belongs to what runs after an ending; nothing else may lead there. | “{to}” 仅在结局之后运行，其他位置不能连接到它。 |
| `shape_place` | error | “{path}” is in the wrong place: a file like this lies in {folder} and ends in {endings}. | “{path}” 位置错误：此类文件须位于 {folder}，且以 {endings} 结尾。 |
| `shape_path` | error | “{path}” is not a valid file name in a package. | “{path}” 不是包内有效的文件名。 |
| `shape_path_twice` | error | “{path}” is listed twice (upper and lower case count as the same). | “{path}” 重复列出（不区分大小写）。 |
| `shape_file_missing` | error | “{path}” is used but not listed in `files`. | 使用了 “{path}”，但未在 files 中列出。 |
| `shape_file_size` | error | “{path}” is too large: at most {limit} bytes. | “{path}” 过大，上限 {limit} 字节。 |
| `shape_hash` | error | `sha256` must be 64 small hexadecimal digits. | sha256 须为 64 位小写十六进制数字。 |
| `shape_seconds` | error | This is no length: more than 0 seconds, at most 600 for `stays`, and the shortest path before the longest. | 长度无效：须大于 0 秒，`stays` 最多 600，最短路线须写在最长路线之前。 |
| `shape_picture_scene` | error | Pictures belong to a scene, or to a message as the face of who writes it; “{id}” is neither. | 图片只能用于场景，或作为角色消息的头像；“{id}” 两者都不是。 |
| `shape_picture_from` | error | The first picture comes with the beginning of line 1, and each one after it later: with a later line (`from`), or later in the same line (`at`, the share of the line that is over by then, 0 to 1). | 第一张图片从第 1 行开始显示，后续图片须依次更晚：从更靠后的行（from）开始，或在同一行中更晚（at，此行朗读进度，0 到 1）。 |
| `shape_sound_scene` | error | Sounds belong to a scene, and “{id}” is none. | 音效只能用于场景，“{id}” 不是场景。 |
| `shape_sound_from` | error | A sound comes with a line, counted from 1 (`from`), or a share of that line later (`at`, 0 to 1). | 音效从指定行开始（from，从 1 计数），也可在该行朗读到一定进度时（at，0 到 1）播放。 |
| `shape_voice_scene` | error | Voices belong to the lines of a scene, and “{id}” is none. | 配音只能用于场景的台词，“{id}” 不是场景。 |
| `shape_voice_lines` | error | There are {voices} voices for {language}, but the text has {lines} lines in it: one entry for each line, null where nobody speaks. | {language} 有 {voices} 条配音，但文字有 {lines} 行：每行对应一项，无人说话处填写 null。 |
| `dead_end` | error | From here no ending can be reached any more. | 由此处无法到达任何结局。 |
| `dead_end_fallback` | error | In a player without this extension, no ending can be reached from here. | 播放器不支持此扩展玩法时，由此处无法到达任何结局。 |
| `never_ends` | error | A viewer who does nothing stays in this loop for ever. | 观众不做选择时，故事会在此处无限循环。 |
| `instant_loop` | error | The story loops here without showing anything. | 故事会在此处循环，且没有任何画面。 |
| `no_option` | error | A viewer can get here with nothing to choose: add an option without a condition. | 观众到达此处时可能没有可选选项：请添加一个不带条件的选项。 |
| `never_shown` | warning | No viewer ever gets here. | 观众无法到达此处。 |
| `never_available` | warning | No viewer can ever take this option. | 此选项永远不可选。 |
| `never_taken` | warning | Case {number} of this branch is never the one chosen. | 此分支的第 {number} 种情况永远不会触发。 |
| `ending_unreachable` | warning | No viewer ever reaches this ending. | 观众无法到达此结局。 |
| `always_skipped` | warning | This choice is never shown: there is always only one option, and a timer. | 此选择不会出现：始终只有一个可选选项，且有倒计时。 |
| `after_only` | warning | “{name}” goes on to the next episode, but only what comes after an ending changes it. Whoever does not open that hands on the value from before. | “{name}” 会带入下一集，但仅在结局之后的部分修改。未打开该部分的观众，带入的是原值。 |
| `setback_by_default` | warning | This is what happens when nobody picks, and it ends in a dead end before the next choice: whoever only watches is stopped here. | 观众未选择时将进入此路线，但它在下一个选择之前就到达死路：只看不选的观众将停在此处。 |
| `setback_only` | warning | A viewer can come here with only dead ends ahead, and then going back to the last choice does not help. | 观众到达此处时，前方可能只有死路，返回上一个选择也无法继续。 |
| `same_either_way` | warning | Every option leads to the same, and nothing asks for the pick later. | 各选项的后续内容相同，且后文未再使用此选择。 |
| `caption_none` | warning | Somebody speaks in this video, and it has no captions. | 此视频中有人说话，但没有字幕。 |
| `caption_gap` | warning | Captions in {language} are missing here; other scenes have them. | 此处缺少 {language} 字幕，其他场景已有。 |
| `picture_unused` | warning | This picture never comes: it waits for line {from}, and the text has {lines} in {language}. | 此图片不会显示：它从第 {from} 行开始，而 {language} 的文字只有 {lines} 行。 |
| `sound_unused` | warning | This sound is never heard: it waits for line {from}, and the text has {lines} in {language}. | 此音效不会播放：它从第 {from} 行开始，而 {language} 的文字只有 {lines} 行。 |
| `music_missing` | warning | There is no sound for the music “{music}”; it stays silent there. | 音乐 “{music}” 未生成，该处为静音。 |
| `text_gap` | warning | {count} texts are not in “{language}”, the first of them here; viewers who read that language see the original. | {count} 处文字缺少 {language} 版本，此处为第一处；使用该语言的观众将看到原文。 |
| `speaker_unknown` | warning | “{name}” looks like somebody who speaks, but the line is read as nobody's. If somebody says it, `people` has to name them; if nobody does, set what follows the colon in quotation marks. | “{name}”可能是说话的人物，但此行未归属任何人。如为人物台词，请将名字写入 `people`；否则请为冒号后的文字加引号。 |
| `notes_closed` | warning | `notes` hold the truth behind the story, and `credits.remix` does not say that others may write on in it. Packing leaves them out. | `notes` 包含故事真相，而 `credits.remix` 未允许他人续写。打包时不会包含它。 |
| `not_fully_checked` | warning | The story has more than {limit} situations; the check stopped there. | 故事的情况超过 {limit} 种，检查在此停止。 |
