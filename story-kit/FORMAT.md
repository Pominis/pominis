# <!--name-->Pominis Story format<!--/name-->, version 1

**English** · [简体中文](FORMAT.zh-CN.md)

A story you can play: scenes in words, pictures or video, choices, variables, endings. It is plain data that people, tools and AI can read, write and check. A program can prove, before anyone plays it, that no viewer gets stuck. A story can grow without being rewritten: text first, then pictures with music and voices, then video where it matters.

Next to this text you find [`story.schema.json`](story.schema.json) (names, types and required fields of sections 2, 3, 5 and 9), the [fixtures](fixtures) of section 8, and [three commands](README.md) that check, play and pack a story.

## Start here

This is a complete story. A player shows a scene, asks, and goes where the answer leads.

```json
{
  "format": "interactive-story", "formatVersion": 1,
  "episode": { "title": "The door", "aspect": "9:16" },
  "languages": { "default": "en" },
  "people": [ { "name": "ADA" } ],
  "variables": { "key": { "type": "bool", "initial": false } },
  "start": "hall",
  "nodes": {
    "hall":  { "kind": "scene", "title": "A knock at night", "text": "Rain. Three slow knocks.\nADA: Who is there?", "next": "c1" },
    "c1":    { "kind": "choice", "prompt": "Who is it?", "timer": 10, "default": "wait",
               "options": [
                 { "id": "look", "label": "Look through the window", "to": "yard", "do": [ { "set": "key", "to": true } ] },
                 { "id": "wait", "label": "Stay quiet", "to": "dark" } ] },
    "yard":  { "kind": "scene", "title": "A key on the step", "next": "b1" },
    "dark":  { "kind": "scene", "title": "The knocking stops", "next": "b1" },
    "b1":    { "kind": "branch", "cases": [ { "if": { "var": "key", "is": "==", "value": true }, "to": "open" } ], "else": "alone" },
    "open":  { "kind": "ending", "title": "The open door" },
    "alone": { "kind": "ending", "title": "Alone" }
  }
}
```

**To write one**, name your nodes as you like, set `start`, and link them (`next`, `to`, `else`) until every path ends in an `ending`. A **scene** shows something, a **choice** asks, a **branch** decides by itself. The result is a *draft*: a player plays it, and a checker accepts it when told that it is one.

**To give it pictures and sound**, put files next to it and name them by scene (section 5). That makes it a *package*: a folder or ZIP with a `manifest.json`, which is the draft plus `storyId`, `clips` (may be empty) and `files`. Section 11 has two small ones.

**To play one**, a program of a few hundred lines is enough:
1. Read `manifest.json`; refuse what section 4 names. Give every variable its `initial`.
2. Go to `start`. At each node, judge its conditions, mark it as visited, apply its `do`, and then:
   - scene: play its clip; or show its pictures with the text line by line; or a card with the text. Then go to `next`;
   - choice: show the options that can be taken, wait for a pick or the timer, apply the option's `do`, go to its `to`;
   - branch: go to the first case that is true, else to `else`;
   - ending: show title and summary, say whose the story is (section 8), and offer to play it again;
   - anything else: show its `fallback` text and go where the named outcome leads.
3. When a scene starts, walk ahead through the branches on a copy of the state: if a choice with a timer comes next, it opens over the end of the clip. Take those steps for real when that moment comes.

Section 8 says what else a player must do and what it may leave out.

---

"Must" and plain statements are rules. "Should" is advice, "may" is left to you.

## 1. Principles

1. **Data only.** No code, no HTML, nothing stored elsewhere. An address in a story is for a viewer to open; a player never requests it by itself. All text is plain text. A package plays without anyone's server.
2. **Same input, same story.** Two players with the same story and the same viewer inputs reach the same nodes, variables and ending. Pictures, music, voices and sounds never decide anything.
3. **Checkable.** A program can walk every state the format allows, including those of a player that does not know some kind of node.

## 2. The manifest

`manifest.json` is one flat object of JSON in UTF-8. No name stands twice in one object, for a program that reads it sees only one of the two; a mark at the beginning of the file (BOM) is passed over. Required: `format`, `formatVersion`, `episode.title`, `episode.aspect`, `languages.default`, `start`, `nodes`; in a package (the schema says *published*) also `storyId`, `clips` and `files`.

| Field | |
|---|---|
| `storyId` | which story this is: `[a-z0-9]{4,64}` |
| `series` | `id` (form of the ids below), `title` |
| `episode` | `title`, `aspect` (`9:16` or `16:9`); optional `id` (same form), `number` (whole), `synopsis`, `genre` (what kind of work it is, in a word or two, shown above the title: “A fairy tale”), `next` (`storyId` of the next episode) |
| `languages` | `default`; optional `text`: the languages a player may offer, `["en", "zh-Hans"]` |
| `url` | where the story can be played |
| `credits` | `author`; `url`, a page of the author's; `remix`, whether others may change the story; `license` (SPDX id or address); `ai`: `none` · `assisted` · `generated`; `sources`: whose sounds, music and pictures are in it, a list of `name` with `by`, `license` and `url` where known; `tool`: the program it was made with, `name` and `url`, where its author lets that be said; a player names both after an ending |
| `parents` | the stories it was made from |
| `cover` | the picture of the episode, a file in `images/` |
| `seconds` | how long the shortest and the longest path take, `[76, 137]`, as the packer has measured them: for the cover. Where one can go round in a story, the shortest way to each ending counts |
| `people` | who speaks, a list of `name` (section 3) |
| `start` | any node except an ending |
| `notes` | for whoever writes on in it (section 9) |
| `$schema` | where `story.schema.json` lies, for an editor of text; players and checkers pass over it |

- **Which story it is.** `storyId` is made once, at random (ten characters are plenty), and stays in every copy and every later version, whatever the title becomes; whoever makes a story of their own out of it gives theirs a new one and names the old one in `parents`. By this id a player finds a viewer's place again, and a new ending finds its way home (section 9).
- **Whose it is.** Bo has written another ending to a story by Ada:
```json
{ "storyId": "bo7k2door5", "url": "https://example.org/bo/door/",
  "credits": { "author": "Bo", "remix": true, "ai": "assisted" },
  "parents": [ { "storyId": "door01", "title": "The door", "author": "Ada", "url": "https://example.org/ada/door/", "options": ["c1.d"] } ] }
```
  - `remix`: `true`: others may change the story, for example write an ending of their own, and pass on the result, as long as `parents` says where it comes from. `false`: they ask the author first. Left out: nobody has said, so they ask too. A viewer reads: “You may write your own ending.” `license` is the legal side; where it allows less, it counts.
  - `parents`: the whole line, oldest first; the last one is the story that was changed; up to 100. Whoever changes a story adds it here, keeps what is here already, and puts their own name and address in place of the author's. Only `title` is required. `options` are the options of this story at which the new part begins, written as in `picked` (section 4); if one is gone some day, nothing is wrong.
  - An address (`url`) begins with `https://` and has up to 500 characters, as a browser writes it: no spaces, characters beyond ASCII encoded.
- **Text** (every title, synopsis, genre, text, label, prompt, notice, summary, `lockedText`, `alt`, `author`, remark, word of a message or of the notes) is a string in the default language, or a map from language to string that includes the default, written exactly as in `languages.default`. Labels, `lockedText`, `genre`, names of characters and the `author` of a parent or an ending have up to 80 characters, prompts, notices, remarks and `alt` 200, all others 2,000.
- **Which language a viewer gets.** The story is told in one of its `languages`, the default first and then `text` in its order. For what the viewer reads best, a player looks for the same tag, else the same language in the same script (`zh-TW` is written like `zh-Hant`, `zh` like `zh-Hans`: Unicode's “likely subtags”), else the same language; if there is none, for what they read next best; at last it takes the default. A single text is looked for in the same three steps, and the default stands in for one that is missing; of two that are equally near the default comes first, then the one earlier in the alphabet. Upper and lower case are the same.
- **Ids** (nodes, options, outcomes, variables, enum values, music): `[a-z][a-z0-9_]{0,31}`; no option is called `timeout`, no music `silence`.
- **`variables`**: `"trust": { "type": "int", "initial": 0, "min": 0, "max": 10 }` (whole numbers, at most 10,000 apart), `{ "type": "bool", "initial": false }`, or `{ "type": "enum", "initial": "none", "values": ["none", "police"] }` with 2 to 32 values.
- **`carry`** on a variable: `"out"` (handed to the next episode), `"in"` (taken from the one before) or `"both"`, matched by variable id. An episode hands out at its ending and with everything after it (a setback hands out nothing); an episode takes what another one of the same `series.id` handed out last, and takes the same again when it is replayed. A missing value, a wrong type or an unlisted enum value means `initial`; an `int` is clamped.
- **A series.** Each episode is a story of its own, with its own file, `storyId`, start and endings, and can be played alone. What makes them one is the same `series.id` in each; it is made once, at random, like a `storyId`, for two series with one `id` would hand each other their values. Of two episodes, only what matters for this:
```json
[ { "storyId": "harbour1", "series": { "id": "k3v9w2qd", "title": "The harbour" },
    "episode": { "title": "The letter", "aspect": "9:16", "number": 1, "next": "harbour2" },
    "variables": { "trust": { "type": "int", "initial": 5, "min": 0, "max": 10, "carry": "out" } },
    "nodes": { "e1": { "kind": "ending", "title": "The boat leaves", "continues": true } } },
  { "storyId": "harbour2", "series": { "id": "k3v9w2qd", "title": "The harbour" },
    "episode": { "title": "The island", "aspect": "9:16", "number": 2 },
    "variables": { "trust": { "type": "int", "initial": 5, "min": 0, "max": 10, "carry": "in" } } } ]
```
  - The story goes on after an ending with `"continues": true`. Where, is said by the ending's own `next`, else by `episode.next`: a `storyId`, never an address. Where that episode lies, whether it is out yet and what it costs is not in the file, but up to the place that shows it. A player that cannot open it says “to be continued” and offers nothing.
  - The second episode begins with the `trust` the first has ended with; for whoever has not seen the first, with `initial`. Only variables are handed on. What an episode is to know of a choice made before it, an option writes into one (`do`).
  - The values belong to the viewer: a player keeps them on the device, and a page around it hears them (`variables`, section 6).
- **`x`** may stand on any object with fixed fields and hold anything, for tools; players ignore it. Every node may have a **`title`**, for cards, maps and lists; an ending must. `null` is never a way to leave a field out.
- Limits: 2,000 nodes, 200 variables, 200 people, 100 parents with 100 `options` each, 20,000 files, 8 MiB of manifest, and 100 levels of objects and lists one inside the other, the manifest itself and what stands in `x` and `config` included.

## 3. Nodes

**Scene.**
```json
{ "kind": "scene", "title": "The dinner", "text": "MOTHER: Who invited her?", "music": "rain", "do": [], "next": "c1", "choiceAt": "tail" }
```
It is shown as its **clip**, else as its **pictures** with the text line by line, else as a **card** with the title and the whole text (section 5 says where clips and pictures go).
- **Lines** of a text: what stands between line breaks (`\n`), without white space at its ends; empty ones do not count. A scene with pictures and no text has one empty line.
- **Who speaks** is said by `people`: `[ { "name": "Mr. Lee" }, { "name": { "en": "The father", "fr": "Le père" } } ]`. A line is theirs if it begins with one of these names, in any of its languages, then perhaps `(how)`, then a colon, `:` or `：`, and words; spaces between them do not matter. What stands before the colon is shown apart, as it is written there. Nobody else speaks: every other line is shown as it is, and with an empty list every line is. Names are compared character by character, in Unicode's NFC form, ignoring direction marks.
- **Without `people`** the form of a name decides, the same in every player: in `NAME: words` and `NAME (how): words`, what stands before the colon is shown apart. A name has at most 24 characters not counting the `(how)`, no word in it begins with a lower-case letter, and it contains none of `( ) （ ）` and none of `. , ; : ! ? " “ ” 。 ， ； ： ！ ？ 「 」`. A space follows the colon (not needed after `：`), then words that do not begin with `" “ 「 『`. Every other line is shown as it is. This finds MOTHER and 林夏 but not Mr. Lee or le père, and in every language without capitals it takes “On the wall:” for a person. With `people` nothing has to be guessed.
- **What stands in brackets**, `( )` or `（ ）`, is for whoever draws the story and speaks it. In a line somebody says, neither `(how)` nor a bracket among the words is shown: of `ADA (quietly): Go. (She turns away.) Now.` a viewer reads “Go. Now.” and Ada's name. What nobody says keeps its brackets.
- **A line that is only seen** is nothing but one bracket: `(She puts the letter into her glove.)`. Over a picture no words stand with it, for the picture shows it, and it goes on by itself after 2 s, also for a viewer who taps from line to line; with a voice it goes on after that, like every line. On a card it is read, without its brackets. Where somebody says nothing but a bracket, `ADA: (She nods.)`, their name stands there alone, and it goes on by itself after its reading time (section 4).
- `music`: a name from `music` (section 5) that plays from here on, `"silence"`, or left out: whatever is playing goes on, as it does when the same name comes again. A name without a sound is silence.
- `choiceAt`: `tail` (default) opens a following choice over the end of this scene's clip, `end` after it.

**Choice.**
```json
{ "kind": "choice", "prompt": "Everyone is looking at you.", "timer": 10, "default": "b",
  "options": [
    { "id": "a", "label": "Stand by her", "to": "s2a", "do": [ { "add": "trust", "by": 10 } ], "notice": "She will remember that" },
    { "id": "b", "label": "Wait", "to": "s2b" },
    { "id": "c", "label": "Show the ledger", "to": "s2c", "if": { "var": "ledger", "is": "==", "value": true },
      "otherwise": "locked", "lockedText": "You have not found it yet" } ] }
```
- 1 to 6 options. At least one can be taken whenever a viewer gets here: a checker proves it, and a player that finds none stops with `no_option`. An option whose `if` does not hold is, by `otherwise`, `hidden` (default) or `locked` (shown, but cannot be taken).
- `timer`: 2 to 60 whole seconds. Without it the choice waits for the viewer.
- With a timer, exactly one of: `default` (an option without `if`), or `"timeout": { "to": …, "do": [] }`, a path of its own for being too late. Without a timer, `default` has no effect.
- `place`, on an option: where the middle of its button goes on the picture, `[0.7, 0.4]`, as shares of the whole picture's width and height from the left and the top. The button is as large as its text. A player that crops the picture still measures on the whole of it, and moves a button only as far as needed to keep it in view and off the others. Options without a place go where the player puts them. One option with a place, a `timer` of 2 and a `timeout` is “tap the door in time”.
- A clip with the choice's id loops while the picture would otherwise stand still.
- `notice` is shown for a moment after the pick.

**Branch.** The first of `cases` (there may be none) that is true wins, otherwise `else` (required). It takes no time.

**Ending.** `title`, optional `summary`, and:
- `author`: who wrote this ending, where a player is to say so: for example, because the author of the story has taken it in from somebody else.
- `do`: changes, made when it is entered, as at a scene. So an ending tells the next episode how this one ended: `"do": [ { "set": "ended", "to": "e1" } ]`, with `"carry": "out"` on the variable. The conditions of its `remarks` are judged before, what comes `after` it knows of the changes.
- `hidden`: until it is reached, a player that lists endings counts it but does not list it.
- `"continues": true`: the episode is over, the story is not. A player says "to be continued" and offers the episode in the ending's own `next` (a `storyId`; only such an ending has one), else in `episode.next`, if it can open it.
- `"setback": true`: not an ending but a path that breaks off, for example because the hero dies. A player does not count it among the endings, should offer going back to the last choice before anything else, and marks it differently on a map. It has no `do`, `hidden`, `continues`, `next`, `remarks` or `after`.
- `remarks`: up to 9 of `{ "by": "Mara", "text": "You waited for me.", "if": … }`, what characters think of the viewer. The first three whose condition holds when the ending is reached are shown with it, in this order.
- `after`: an extension node, or a branch leading to one. Everything that follows is the *after part*. It holds only branches and extension nodes, nothing else leads into it, and an outcome without `to` finishes it. It is an **offer**: the ending shows one quiet way in, and until the viewer opens it, none of its nodes is entered and nothing changes. Once it is open, an outcome with a `to` goes on at once, and nothing in it goes on by itself.

**Extension node.** Anything else, for example a small game.
```json
{ "kind": "com.example.lock", "version": 1, "config": { "code": 47 },
  "outcomes": { "open": { "to": "s5", "do": [] }, "shut": { "to": "s6" } },
  "fallback": { "outcome": "open", "text": "The lock gives way." } }
```
- The kind is a domain you control, reversed, and a name. `std` belongs to this format.
- It ends with exactly one of its `outcomes`; that is its only influence on the story. Outside an after part each has a `to`.
- `fallback`: a player that does not have this kind in this exact version plays the node's clip once, if there is one, else (and always in an after part) shows `text` like a card without a title, and goes on as if `outcome` had been reported.

**`std.message`** comes with the format: a character has something to say. It appears only in an after part.
```json
{ "kind": "std.message", "version": 1,
  "config": { "character": "Mara", "message": "Same train tomorrow.",
              "replies": [ { "id": "come", "label": "I will be there", "answer": "Don't be late." },
                           { "id": "refuse", "label": "And if I don't come?" } ] },
  "outcomes": { "come": {}, "refuse": {} },
  "fallback": { "outcome": "come", "text": "Mara: Same train tomorrow." } }
```
1 to 3 replies, one outcome for each, named by its id; `answer` is optional. The viewer goes to her: the ending says “Talk to Mara” in the viewer's language, with the node's picture as her face, and the message appears when that is opened. At the reply the outcome is reported and its `to` entered; the answer stays readable. Closed without a reply, it has no outcome; it can be opened again, which enters nothing anew.

## 4. How a story runs

**Condition**: `{ "all": [c…] }` · `{ "any": [c…] }` · `{ "not": c }` · `{ "var": v, "is": op, "value": x }` · `{ "var": v, "is": op, "other": w }` · `{ "visited": node }` · `{ "picked": "c1.a" }`
- `op`: `==` `!=`, for `int` also `<` `<=` `>` `>=`. Both sides have the same type, two enums the same `values`. No empty lists; at most 8 levels and 100 parts, groups included.
- `picked` is true if that option, that outcome (`x1.open`) or that time-out (`c1.timeout`, only of a choice with `timeout`) was **ever** taken.

**Change**: `{ "set": v, "to": x }` · `{ "add": v, "by": n }` (n a whole number, may be negative), each with an optional `"once": true` (at most once per playthrough). Allowed as `do` on scenes, endings, options, outcomes and `timeout`. A list is applied in order; every single result is clamped to `min` and `max`.

**State**: current node, variables, visited nodes, options and outcomes ever taken, `once` changes used, the music that is on.

1. **Entering a node**: judge its own conditions → add it to `visited` → apply its `do`.
2. **Looking ahead** changes nothing: a player may load what follows a scene, but enters it only when the next choice opens or the scene ends.
3. **A choice opens** at `max(0, length − timer)` of the clip before it, or at the clip's end if the scene says `"choiceAt": "end"` or there is no timer; after pictures or a card, when the last line or the card is over; at once, over the picture as it stands, if no scene comes before it. It stays open for the whole timer; if the clip ends first, its last picture stays or the choice's clip loops. Which options can be taken is decided when it opens.
4. **A choice is skipped** if only one option would be *shown*, there is a timer and no `timeout`. Its option is taken when the next choice opens over the same scene, otherwise when the scene ends, and always before the options behind it are judged.
5. **Pick**, or time is up: record it → apply its `do` → enter its target at once.
6. **An extension node** reports one outcome: record it → apply its `do` → enter its `to`.

**Clock.** The length of a scene with a clip is `clips[id].seconds`, never what a decoder reports. The timer stands still while the picture is paused or loading. A pick counts if it comes before the timer ends. A choice ignores picks in the first 0.3 seconds of this clock.

**Pictures and cards** wait for the viewer: a tap goes on by one line, or from the last line (or a card) to what follows, and ends the voice of the line. Where a player has a way back by one line, that line begins again; before the first line there is none. A line with a voice goes on by itself 0.5 s after the voice, heard or muted; a voice that cannot be played counts as none. A viewer can let everything **go on by itself**: then a line without a voice, or a card, stays for its **reading time**: 1.5 s, plus 0.06 s for each character of the name (with its `(how)`) and the words, or of title and text, as they are written, brackets included (Han, kana and Hangul count three times), from when it appeared or from when the viewer switched this on. A choice without a timer still waits. This should be on from the start if, and only if, the story has a voice in the language of its texts.

**Music** loops, goes on over cuts, choices and endings, stops while the story is paused or loading, and is muted with it. It is 8 dB lower while a clip is on screen, 12 dB lower while a line with a voice or a clip with `spoken` is, and not heard while a clip with its own `music` is. Over the words of an ending it may go out after a while.

**Going back** to a scene enters it again in the state just before it was entered. Going back to a choice asks it again as if it had not been picked, and begins in the scene that led to it: that scene is entered again in the same way, and the choice opens at once, or a little later if the player begins earlier. A choice that no scene leads to, because the story begins with it or another choice comes just before, is itself entered again, in the state it was entered in. What was picked since is forgotten, for conditions and for `picks` (section 6), and sounds and voices stop. The *last choice* is the one that was left last, by a pick or by time. Seeking stays inside the current clip, before the point where its choice opens.

**Continuing** another day: a player that offers it keeps the current scene, what was picked before it and what came of the extension nodes before it (at a setback: the scene before the last choice), makes all of that again unseen, and begins that scene. The time played (`ms`, section 6) goes on from what it was when that scene began: what was played of the scene before the break is not counted. (At a setback with scenes between the choice and it: from what it was when the path broke off.) Nothing is kept where nothing would be lost by beginning again: in the first scene, unless a choice came before it, and at an ending that is no setback. A player may go on at the very line at which the viewer stopped, or in a clip at the second (a moment before it), and then keeps the place in the first scene, too; everything else stays the same. If the picks no longer lead there because the story has changed, only the beginning is offered.

**Loops** are allowed. After more than 100 branches and skipped choices in a row the player stops with `instant_loop`.

**What a player refuses** before the first scene: another `format` and a higher `formatVersion`. It should also refuse what does not match the schema; unknown fields and texts that are too long it ignores. The rest is a checker's job; what a player does with a story that fails it is not defined.

## 5. The package

```json
{ "clips":    { "s1": { "file": "clips/s1.mp4", "seconds": 30.125, "captions": { "en": "subs/s1.en.vtt" } } },
  "pictures": { "s2": [ { "file": "images/s2-1.jpg", "alt": "An empty platform" },
                        { "file": "images/s2-2.jpg", "video": "clips/s2-2.mp4", "from": 3, "at": 0.5, "dissolve": true },
                        { "file": { "en": "images/note-en.jpg", "zh": "images/note-zh.jpg" }, "from": 4 } ],
                "m1": [ { "file": "images/mara.jpg" } ] },
  "music":    { "rain": { "file": "audio/rain.m4a", "seconds": 24 } },
  "sounds":   { "s2": [ { "file": "audio/door.m4a", "from": 3, "at": 0.5 } ] },
  "voices":   { "s2": { "en": [ null, "audio/s2-en-2.m4a", null, null ] } },
  "files":    [ { "path": "clips/s1.mp4", "bytes": 5650000, "sha256": "…", "seconds": 30.125 } ] }
```

| Folder | Files |
|---|---|
| `clips/` | `.mp4`: H.264 up to High 4.1, 8-bit 4:2:0, with AAC-LC 48 kHz, index at the front; a silent clip has a silent track. The `video` of a picture needs no sound track and has at most 20 MiB |
| `subs/` | `.vtt`: WebVTT with plain text and line breaks only, at most 1 MiB |
| `images/` | `.jpg`, `.png`, `.webp`, at most 10 MiB |
| `audio/` | `.m4a`: AAC-LC, at most 20 MiB |

- **Clips** belong to scenes, choices and extension nodes, by id. `captions`: one file per language. A viewer sees those in the language they have chosen for captions, at first the one the story is told in; a clip that lacks it shows the default language, else the first by the alphabet.
- **A clip that speaks** says in which language: `"spoken": "en"`. Who is told the story in another one, and has `pictures` and `voices` of that scene in it, gets the scene in pictures instead. `"music": true`: its own music is in it. `captionLook`: how its captions look, `all` of them, and single ones by their number in the file of the language that is spoken: `{ "all": { "scale": 1.2, "color": "#ffd166" }, "own": { "2": { "italic": true } } }`. The schema names what our player knows of this; every player shows what it can and leaves out the rest.
- **Pictures** belong to scenes, by id, or to a `std.message` as the face. Each stays until the next one, also under a choice and behind an ending; a card has none. `from` (left out: 1) is the line it comes with, counted from 1; `at` (left out: 0) is a share of that line, 0 to 1: at `0.5` half of the line is over. Each must come later than the one before it, and the first with the beginning of line 1. A picture comes with a cut, or, with `"dissolve": true`, in 0.4 s over the one before. `alt` says what it shows.
- **A picture may move**: `video` is a short film that begins with exactly this picture. It starts when the picture comes, plays once, and stands on its last frame until the next picture. It decides nothing: no line is longer or shorter for it, except with `stays`, and its sound, if it has one, is not heard. It pauses with the story; going a line back starts it again if it came with that line. So a face can speak in every language: the words are in `voices`, only the picture moves. `file` is shown until the video is ready, when it cannot be played, for a viewer who asks for less motion, on the cover and as a face.
- `stays`, on a picture with a `video`: so many seconds of it, up to 600, are to be seen. The line it comes with goes on by itself only when they are over, counted from when the picture came; a tap goes on at once.
- **Lips and voice** (advice): a video that comes with the beginning of a line with a voice should begin together with that voice: whichever is ready first waits for the other. A twentieth of a second apart is seen.
- **Stills** may move a little (advice), so that a scene in pictures is no row of slides. Our player pushes one in (12 % larger within 6 s), lets the next drift sideways (enlarged by 12 %, over 9 % of its width within 4.5 s) and draws the third back (from 12 % larger to 3 % within 4.5 s); then each slows down. A picture that dissolves into its place goes on with the move of the one before. Nothing moves while the story is paused, or for a viewer who asks for less motion.
- **What `at` is measured on**: the length of the line's voice, in the language that is heard (without the half second after it); without a voice, its reading time (section 4), or the 2 s of a line that is only seen, even if the line then goes on waiting for a tap.
- **A picture's `file`** may be a map from language to file, for a letter or a phone; it is chosen like a text and includes the default. Its `video` and the `cover` may be one, too.
- **Sounds** are heard once over the pictures of a scene, a bell, a door, a match, the same in every language: `from` and `at` as for pictures, in any order. A sound plays to its end, also over the next line or scene; it pauses and is muted with the story.
- **The sound of a place**, rain, a hall, a quiet room, is a sound with `"loop": true` and `seconds`, the length of one round: `{ "file": "audio/hall.m4a", "loop": true, "seconds": 12.032 }`. It is heard over and over from the beginning of its line, also under a choice and behind an ending, until a scene comes that does not have it, and without a break where the next scene has the same file. One at a time: the last that has begun. An older player plays it once.
- A tap that goes on skips what has not come yet in that line, but the next line, the choice or the ending begins with the picture that would be there if nobody had tapped. Going a line back begins that line again. What waits for a line that a language does not have never comes.
- **Music**: a loop from 0 to `seconds`.
- **Voices**: for a language written exactly as in the text, one entry for each line of the scene's text in that language, `null` where nobody speaks.
- Only a scene that is shown in pictures has sounds and voices; a clip has its own, a card has none.
- **Loudness** is written into the files. A player plays them all at the same setting and lowers only the music. Speech should have about −14 LUFS, a whisper as much less as it needs, music about −20, the sound of a place about −40.
- A picture and a clip **fill the player's screen**: what does not fit its shape is cropped at the edges, the same on both sides. Phones are longer than 9:16, so a player may crop up to a tenth of the picture's width on each side, and words often lie over its lower third: keep faces, writing and what is to be tapped away from there.
- A packer keeps marks of origin and of AI generation in a clip it rewrites (tags, XMP, C2PA), and says when a signed one no longer matches.
- **Names**: path parts of `[A-Za-z0-9._-]`, no leading dot, a path at most 120 characters, unique without regard to case, none that Windows reserves.
- `files` lists every file except `manifest.json`; a player does not need it. `seconds`, on a sound or a video, is how long it lasts: a packer writes it, so that a player knows what half a line is before it has opened the voice. What is really heard counts more.

It is a **folder** (its server should answer Range requests) or a **ZIP** of that folder, with clips, pictures and sounds stored without compression; a program that takes in a ZIP may take compressed ones, too, for a computer that packs a folder compresses everything. A checker refuses paths that lead outside, a listed file that is missing or differs in size or hash, two files of one name, encryption, links, media that unpack to many times their size, and a `video` of a picture that is something else than the table says, judged by the file and not by its name. A player requests nothing outside the package.

## 6. A story on somebody's page

```html
<iframe src="player/?story=../my-story/" title="My story" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>
```
A player in a frame tells the page around it what happens, by `postMessage`: `{ "format": "interactive-story", "formatVersion": 1, "storyId": …, "name": …, … }` with these names and fields:

| `name` | Fields | Sent |
|---|---|---|
| `ready` | | once, when the story is accepted |
| `node` | `id` | for every node that is entered, branches included, and again after going back |
| `choice` | `id` | when a choice opens |
| `pick` | `choice`, `option`, `by`, `ms` | `by`: `viewer` or `time`; `option` is `timeout` when that path is taken; `ms` since the choice opened. A skipped choice sends `node` and this, by `only`, with 0 `ms`, but no `choice` |
| `outcome` | `node`, `outcome`, `fallback`, `variables` | `fallback`: true or false |
| `end` | `ending`, `picks`, `variables`, `ms` | on entering the ending; with `"setback": true` at one |
| `sent` | `ending` | when the viewer has sent the story on from there: shared by the phone, or its address copied |
| `error` | `code` | `load` when the story cannot be read or is refused, `no_option`, `instant_loop` |

`variables` holds those with `carry` `out` or `both`; `picks` maps each choice to what was taken last, skipped ones and `timeout` included; `ms` at the end is the time played since the story was begun: choices count, pauses and loading do not, going back does not lower it, and after a break it goes on (section 4). What the after part changes arrives with `outcome`, so a page keeps the last `variables` it received, except those of a setback.

With `web-share` a viewer can send the story on from a phone. A page should check that `event.source` is its own frame. A player obeys no messages, so no page can change a story.

## 7. Checking

1. **Shape**: fields, references, limits, languages, files. Drafts are accepted on request.
2. **Every state.** Start from `initial` and from every combination of values that can be handed in and that a condition can notice; try every option that can be taken, every time-out, outcome and after part. A checker finishes any story of up to 200,000 different states; where more than 50 things (values, visits, picks) can still be asked for, a state may count for several.
3. **Doing nothing**: follow defaults and time-outs; waiting for the viewer is no error.
4. **Old players**: every extension node gives its `fallback` outcome.

| Code | |
|---|---|
| `dead_end` | error: from here no ending or setback can be reached |
| `dead_end_fallback` | error: the same for a player without some extension |
| `never_ends` | error: doing nothing goes on for ever |
| `instant_loop`, `no_option` | errors: the player would stop here |
| `never_shown`, `never_available`, `never_taken` (a branch case), `ending_unreachable`, `always_skipped` | warnings |
| `setback_by_default` | warning: what happens without a pick leads to a setback before the next choice |
| `setback_only` | warning: a viewer can come here with only setbacks ahead |
| `same_either_way` | warning: whatever is picked at this choice, the same comes, and nothing that can still come asks which it was |
| `after_only` | warning: only an after part, which many never open, changes a variable that is handed on |
| `text_gap`, `caption_none`, `caption_gap`, `picture_unused`, `sound_unused`, `music_missing` | warnings: a language of `languages.text` lacks some of what one reads or picks; no clip has captions, and somebody speaks in this one; captions are missing here that other clips have; a picture or a sound waits for a line that a language does not have; a name has no sound |
| `speaker_unknown` | warning: a line begins as if somebody said it, and is nobody's: either `people` lacks them, or what follows the colon belongs in quotation marks |
| `notes_closed` | warning: the story has `notes`, and `credits.remix` is not `true` |
| `not_fully_checked` | warning: the limit was reached |
| `shape_unknown_field` | warning: a slip of the pen, or a field of a story newer than the checker |
| `shape_…` | errors, one per rule of sections 2 to 5 and 9; `shape_name_twice` only from a checker that reads the text of the file |

**Whether a choice matters** comes out of the same walk. From two states on the story is the same if the same is shown and handed on after the same picks, however long one goes on. So a variable counts only if something that can still come reads it, or it is handed on; being too late is one of the things one can do; and what is said of a choice holds in every state in which somebody can come to it. For whoever asks, a checker says of each choice (`choices`; ours: `check --json`):
- `same`: nothing differs: `same_either_way`. That may be meant, as a breath or a joke; no story is refused for it.
- `seconds`: only so long something else is seen, at most, by the clock of section 4; then all that can come can come whatever was picked. `null`: the viewer decides how long, or a length is missing. `meets`, here and with `same`: the place from which on all is the same, if it is one.
- `later`: where it comes back. Two viewers have picked differently here, are at the same place again and pick the same from then on: at these choices, scenes and endings one of them is shown something else, or only one of them gets there. `next`: the next episode is told something else.
- `endings`: each of these endings and setbacks can be reached after some of the options only, at once or on the way, without the paths having met before.

Of a choice about which none of this is proved, nothing is said. Two scenes with the same clip or pictures, the same sounds and the same words are one here, whatever their files are called. A `notice`, music that plays on and a picture that still stands are no difference. `sameLast` lists the endings that, on whatever path one comes, end with the same clip or picture as another one.

## 8. What a player must do, and what it may

**Must**, or the same story ends differently in two players:
- everything in sections 2 to 4 that is not named below; going back and continuing another day may be left out, but work as described there when they are offered;
- a picture, its video or a sound that cannot be loaded is left out, its place stays empty, and the story goes on. A clip that cannot be loaded may be tried again; the player says so and waits.

**Must**, because somebody made it: say who the `author` is, that AI had a part in it (`ai`), and in a story with `parents` the title and the author of the first one, on the cover or at every ending; and, with an ending that has one, its own `author`.

**Should**: pictures, music, voices and sounds as section 5 says; text from right to left in languages written that way; captions in the viewer's language, shown until they are turned off; options as real buttons, at least 44 pixels high, that keys and screen readers can reach; how much time is left; a setback that leads back to the choice; `carry` between episodes.

**May**: a way to send the story on if it has a `url`, and nothing in that place if not; “You may write your own ending”, with where to do it, if `remix` is `true`, and nothing if not; a cover, a map of what was seen, a list of endings, remarks, extensions (`std.message` among them: without it, its fallback is shown), events to the page around it, options at their `place`.

The [fixtures](fixtures) say the same for programs: `cases.json` and `stories.json` give stories with what a checker finds, and, for inputs in time, the events, lines, pictures, videos of pictures, sounds and music that follow; `shape.json` has one story and what is wrong after each change to it; `speakers.json` has texts in fourteen languages, who says each line, and whom a checker asks about; `readers.json` says which language somebody gets.

**A story from another time.** What a reader of version 1, player, checker or tool, does with
- a field it does not know: it plays the story without it; a checker warns. A tool that writes the story again keeps it, as it keeps `x`;
- a kind of node it does not know: the node's `fallback` (section 3);
- a higher `formatVersion`: it does not begin, and says that a newer program is needed;
- an older story of version 1: it plays it as on the day it was made.

[`story.schema.json`](story.schema.json) refuses unknown fields, because it is for whoever writes a story and wants to be told of a slip. Whoever takes in stories from others does not refuse one for that.

**Versions.** A story of version 1 keeps playing, in every later player and with the same endings: what the fixtures say today is never changed, only added to. A field that can change where a viewer gets comes only with a new `formatVersion`; new behavior inside this version is an extension node; a field that only adds something to see, hear or read may be added to version 1, and older players ignore it.

**Added on 24 December 2026** (kit 0.2.0): `seconds` of the story and in `files`; `spoken`, `music` and `captionLook` of a clip; `stays` of a picture; the limit of 100 levels; `do` of an ending. This last one is an exception to the rule above: an older player reaches the same endings, but hands the next episode, and what comes after the ending, the values from before. Let both make sense with those, too; a checker tries them anyway. Our own Studio had written them under `x` before (`x.seconds`, `x.spoken`, `x.music`, `x.captions`, `x.stays`): a player that wants to play those files as they were meant reads them there, too (`older.json`). Said for the first time, though our player always did it: what stands in brackets, which language somebody gets, the time after a setback. Allowed since then: going on at the very line.

**Made clear on 28 December 2026** (kit 0.3.0), when a second player was written from this text alone ([`examples/another-player`](examples/another-player)): what a reader does with a field it does not know, names that stand twice, the way back from the first line, the voice of a line that is only seen, whose line `stays` holds, how long half of a line is that is only seen, and that nothing is kept at an ending. Nothing plays otherwise than before, but for two slips of our player: the remarks of an ending are judged before it counts as `visited`, and a card that is nothing but a bracket stays for its reading time, as sections 3 and 4 have always said.

**Added on 30 December 2026** (kit 0.3.0): `$schema`, which editors of text look for, and `credits.tool`.

## 9. Writing on

If `remix` is `true`, anybody can write an ending of their own with any tool that writes JSON, and it finds its way back to the author:

1. Unpack the story and take `storyId`, `files` and `seconds` out of its `manifest.json`: it is a draft again. A packer gives it a `storyId` of its own, lists the files and measures them.
2. Add an option to a choice, and behind it new nodes, with ids that are not taken. Leave everything else as it is. New pictures and sounds go next to the old ones.
3. Add the story you began with to `parents`, with its `storyId`, and name your option in `options`. Put your name in `credits.author`, and your own addresses, or none, in place of the author's.
4. Check it, pack it, send it.

Whoever made the first story can take the ending in: their program finds the story by the `storyId` in `parents`, adds what lies behind the `options` and nothing else, and writes your name at the ending (`author`).

**`notes`** hold what one needs to know for this and no viewer is told: who everybody is, how they look and sound, and the truth behind the story.
```json
{ "notes": {
    "truth": "Mara has let this train go every night for a year.",
    "style": "Film still, cold light from above, little color.",
    "cast": [
      { "name": { "en": "MARA", "zh": "玛拉" }, "about": "Works nights. Wants to be asked, not saved.",
        "look": "About thirty, short black hair, a gray coat too large for her.", "picture": "images/mara.jpg",
        "voice": "A young woman, low, a little hoarse.", "voices": { "en": { "service": "example.com", "id": "v-1042" } } },
      { "name": "You", "you": true, "about": "On the way home. Only the hands are ever seen." },
      { "name": "The platform", "kind": "place", "look": "Underground, white tiles, one lamp flickering.", "picture": "images/platform.jpg" } ] } }
```

| Field | |
|---|---|
| `truth` | what is really behind the story |
| `style` | how all its pictures look: light, lens, color |
| `cast` | everybody and everything one has to know, up to 200 |
| `name` | the only one that is required; a person has the name that stands in `people` |
| `kind` | `person` (left out), `place`, `thing`, or `narrator` for whoever reads what nobody says |
| `you` | `true`: the viewer plays this person |
| `about` | who they are and what they want |
| `look`, `picture` | what one sees of them, in words for whoever draws them; and a file in `images/` that shows them |
| `voice`, `voices` | how they sound, in words; and by language, whose voice speaks their lines: `service`, the `id` it has there, and perhaps its `name` |

Pominis Studio also keeps here how the files were made, as `notes.x.made`: by file, its `kind` (`image`, `video`, `music`, `sfx`), the `prompt`, the `model`, its `settings`, and the files it was made `from`.

What each picture of the story shows is said by its `alt`. A player ignores `notes`. Whoever opens the file can read them, the truth included: so a packer leaves them out, and the pictures that only they use, unless `credits.remix` is `true`.

## 10. Left out on purpose

- Changes inside a scene, text variables, formulas: a program could no longer walk every state.
- Code, HTML, remote files, live AI: a story would not be the same tomorrow, or safe to open.
- Unlocks across playthroughs, accounts, payments, several viewers at once: up to the place that shows the story.
- Several sizes of a clip, volume curves, how a still moves, fonts and colors of the story's own lines: up to the player or the packer.
- How many scenes and endings a story has: a program can count them.

## 11. Two more small ones

**In pictures**, in two languages, with music, a voice, a sound, a choice on the picture and a path that breaks off.
```json
{
  "format": "interactive-story", "formatVersion": 1, "storyId": "lasttrain",
  "episode": { "title": { "en": "The last train", "zh": "末班车" }, "aspect": "9:16", "genre": { "en": "Interactive drama", "zh": "互动短剧" }, "synopsis": "The doors are closing." },
  "languages": { "default": "en", "text": ["en", "zh"] },
  "people": [ { "name": { "en": "MARA", "zh": "玛拉" } } ],
  "credits": { "author": "Ada", "remix": true, "license": "CC-BY-4.0", "ai": "generated" },
  "cover": "images/platform.jpg",
  "start": "platform",
  "nodes": {
    "platform": { "kind": "scene", "title": "00:47", "music": "night", "next": "doors",
                  "text": { "en": "An empty platform.\nMARA: Are you coming?", "zh": "站台上没有人。\n玛拉：你来不来？" } },
    "doors":    { "kind": "choice", "timer": 3, "timeout": { "to": "late" },
                  "options": [ { "id": "hold", "label": { "en": "Hold the door", "zh": "挡住门" }, "place": [0.68, 0.42], "to": "inside" } ] },
    "inside":   { "kind": "ending", "title": { "en": "On the way", "zh": "上车了" }, "remarks": [ { "by": "Mara", "text": "You ran for me." } ] },
    "late":     { "kind": "ending", "title": { "en": "The platform is empty", "zh": "站台空了" }, "setback": true }
  },
  "clips": {},
  "pictures": { "platform": [ { "file": "images/platform.jpg", "alt": "An empty platform at night" },
                              { "file": "images/mara.jpg", "from": 2 },
                              { "file": { "en": "images/sign-en.jpg", "zh": "images/sign-zh.jpg" }, "from": 2, "at": 0.6, "dissolve": true } ] },
  "music":    { "night": { "file": "audio/night.m4a", "seconds": 24 } },
  "sounds":   { "platform": [ { "file": "audio/bell.m4a", "from": 2, "at": 0.8 } ] },
  "voices":   { "platform": { "en": [ null, "audio/mara-en.m4a" ] } },
  "files": [
    { "path": "images/platform.jpg", "bytes": 212000, "sha256": "0000000000000000000000000000000000000000000000000000000000000001" },
    { "path": "images/mara.jpg", "bytes": 198000, "sha256": "0000000000000000000000000000000000000000000000000000000000000002" },
    { "path": "images/sign-en.jpg", "bytes": 90000, "sha256": "0000000000000000000000000000000000000000000000000000000000000003" },
    { "path": "images/sign-zh.jpg", "bytes": 91000, "sha256": "0000000000000000000000000000000000000000000000000000000000000004" },
    { "path": "audio/night.m4a", "bytes": 385000, "sha256": "0000000000000000000000000000000000000000000000000000000000000005" },
    { "path": "audio/bell.m4a", "bytes": 21000, "sha256": "0000000000000000000000000000000000000000000000000000000000000006" },
    { "path": "audio/mara-en.m4a", "bytes": 17000, "sha256": "0000000000000000000000000000000000000000000000000000000000000007" }
  ]
}
```
In English the platform changes to Mara's face with her line, to the sign when 60 % of her voice has been heard, and the bell rings at 80 %. In Chinese she has no voice: the line takes 1.5 + 0.06 × 19 = 2.64 s to read, so the sign comes after 1.6 s and the bell after 2.1 s, and the line waits for a tap.

**As a film**: a scene with a clip, a choice over its last ten seconds, and a clip for each path.
```json
{
  "format": "interactive-story", "formatVersion": 1, "storyId": "dinner01",
  "episode": { "title": "The dinner", "aspect": "16:9", "number": 1, "next": "dinner02" },
  "languages": { "default": "en" },
  "people": [ { "name": "MOTHER" } ],
  "start": "table",
  "nodes": {
    "table": { "kind": "scene", "title": "The dinner", "text": "MOTHER: Who invited her?", "next": "side" },
    "side":  { "kind": "choice", "prompt": "Everyone is looking at you.", "timer": 10, "default": "wait",
               "options": [ { "id": "stand", "label": "Stand by her", "to": "leave" }, { "id": "wait", "label": "Wait", "to": "quiet" } ] },
    "leave": { "kind": "scene", "title": "You leave together", "next": "door" },
    "quiet": { "kind": "scene", "title": "She leaves alone", "next": "door" },
    "door":  { "kind": "ending", "title": "The door", "continues": true }
  },
  "clips": {
    "table": { "file": "clips/table.mp4", "seconds": 42.5, "captions": { "en": "subs/table.en.vtt" } },
    "leave": { "file": "clips/leave.mp4", "seconds": 18 },
    "quiet": { "file": "clips/quiet.mp4", "seconds": 16.2 }
  },
  "files": [
    { "path": "clips/table.mp4", "bytes": 9800000, "sha256": "0000000000000000000000000000000000000000000000000000000000000001" },
    { "path": "clips/leave.mp4", "bytes": 4100000, "sha256": "0000000000000000000000000000000000000000000000000000000000000002" },
    { "path": "clips/quiet.mp4", "bytes": 3700000, "sha256": "0000000000000000000000000000000000000000000000000000000000000003" },
    { "path": "subs/table.en.vtt", "bytes": 310, "sha256": "0000000000000000000000000000000000000000000000000000000000000004" }
  ]
}
```
The choice opens at 32.5 s of `table` and stays for ten seconds while the clip plays on.

---

The rules, the engine and the walk over every state began with OpenFMV (MIT, © 2026 Sheldon23357).
