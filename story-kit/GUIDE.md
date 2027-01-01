# Guide

**English** · [简体中文](GUIDE.zh-CN.md)

What the kit can do beyond the first story in [the README](README.md). Run the commands in the folder of your clone; with npm, use `npx pominis-story` instead of `node kit.mjs`.

## Writing by hand

Both `play`, while it runs, and `node kit.mjs check my-story` report mistakes with their line:

```
error    line 12  This leads to “aks”, which does not exist. Did you mean “ask”?  [shape_link_unknown /nodes/hall/next]
```

`check` tries up to 200,000 states and tells you if there are more; the examples here have 8 to 26. It also reports choices that make no difference. `node kit.mjs meet my-story` lists the places where paths meet again, for someone other than the author to proofread.

Look at [`examples/harbour`](examples/harbour) next: two short episodes that use each kind of choice in the format once. To add pictures and sounds, put them next to your story (`images/hall.jpg`, `audio/rain.m4a`) and list them by scene:

```json
"pictures": { "hall": [ { "file": "images/hall.jpg" }, { "file": "images/knock.jpg", "from": 2 } ] },
"music": { "rain": { "file": "audio/rain.m4a", "seconds": 24 } }
```

`"from": 2` means “starting at the second line”. To play the music, add `"music": "rain"` to the scene. [Section 5](FORMAT.md#5-the-package) has the rest. Pictures must be JPEG, PNG or WebP, sounds M4A, videos MP4; [ffmpeg](https://ffmpeg.org) converts other formats: `ffmpeg -i rain.mp3 -c:a aac rain.m4a`.

List the people who speak, so that the player knows which lines are theirs, in any language:

```json
"people": [ { "name": "Mr. Lee" }, { "name": { "en": "The father", "fr": "Le père" } } ]
```

Now `Mr. Lee: Sit down.` is one of his lines. If someone is missing, `check` names them and prints a complete list to paste. Without `people`, names are recognized by their form, which finds `ADA:` but not `Mr. Lee:`.

## Import a finished film

If your clips are cut and you know which choice leads where, put them in one folder with one table, filled in with Excel or Numbers, and run

```sh
node kit.mjs import my-film                # → my-film-story, checked, ready to play and to pack
```

Mistakes are listed all at once by table row, in the language of the table (English or Chinese). Your folder is read, never changed. For an example table and a page of instructions, see [`template/`](template). This needs [ffmpeg](https://ffmpeg.org).

## Credits, and endings by others

```json
"credits": { "author": "Ada", "remix": true, "ai": "none" }, "url": "https://example.org/door/"
```

- The player shows the author on the cover and at every ending, and says if AI was used.
- `"remix": true` allows others to write an ending of their own and pass the story on, with your name still on it. With `false`, they have to ask you first.
- With a `url`, every ending has a button to send the story to a friend and a link back to you.

If the author allows it, their file is all you need to write an ending. `node kit.mjs ending their-story.zip my-ending` opens it in a new folder and explains who is who and what to add; `check` verifies that everything else is unchanged; `pack` makes the file you send back. Details in the format: [credits](FORMAT.md#2-the-manifest), [writing on](FORMAT.md#9-writing-on).

## Put it on your page

```sh
node kit.mjs pack my-story                 # one file to send: The door.html, or a ZIP once it has pictures
node kit.mjs pack my-story site/door       # a folder to upload to a website
```

The first time, `pack` writes a `storyId` into your `story.json`. Keep it: it identifies new versions as the same story. Remove it only when you start a different story from a copy of the file.

Upload the folder to any web host and embed it with one line:

```html
<iframe src="door/" title="The door" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>
```

- **Size:** any; the player fills its frame. A portrait story looks best in 9:16, for example `style="width:min(100%,400px);aspect-ratio:9/16;border:0"`, a landscape one in 16:9. The minimum is about 280 × 420.
- **What the viewer does** is sent to your page as messages, for example at an ending:

  ```js
  const frame = document.querySelector("iframe");
  addEventListener("message", (event) => {
    if (event.source !== frame.contentWindow || event.data?.format !== "interactive-story") return;
    if (event.data.name === "end") console.log(event.data.ending, event.data.picks);
  });
  ```

  The messages are `ready`, `node`, `choice`, `pick`, `outcome`, `end`, `sent` and `error`: [section 6](FORMAT.md#6-a-story-on-somebodys-page). The player accepts none, so no page can change a story. (A page on the same origin as the player can show the title and the ending itself and control the player: [`host: true`](REFERENCE.md#for-a-page-of-the-players-own-address).)
- **Requests:** the player loads the story's own files and nothing else. No tracking, no external fonts. What a viewer has seen stays in their browser.
- **Language:** viewers get the story in the language they read best among those it has, right to left where needed; `door/?lang=ar` sets it explicitly. The player's own interface has 14 languages. To add one, copy [`player/words/en.json`](player/words) to `player/words/it.json` and translate it: `play` and `pack` pick it up, and anything you leave out is shown in English.

**Many stories on one site:** upload [`player/`](player) once, and each story to its own folder, packed or as you wrote it: `<iframe src="player/?story=../stories/door/story.json">`. The page loads stories from its own site only; `player/index.html` explains how to allow another. For all parameters, keyboard shortcuts and stored data, see [`REFERENCE.md`](REFERENCE.md#the-players-page).

**A story in episodes:** give each episode its own folder and the same `series`, mark the ending that goes on (`"continues": true`), and pack the episodes together, in order:

```sh
node kit.mjs pack examples/harbour/1 examples/harbour/2 --out site/harbour
```

That ending leads to the next episode, offline as well. A variable with `carry` tells the next episode what happened in this one. Where one player serves many stories, add the next episode to the address: `player/?story=../harbour-1/&next=../harbour-2/`. More under “A series” in [section 2](FORMAT.md#2-the-manifest).

**Where to upload it:** `pack` makes a web page with its files, so the folder works on any web host. Some accept the ZIP directly: [itch.io](https://itch.io/docs/creators/html5) as an HTML game (up to 1,000 files, 500 MB in total, 200 MB each, paths of up to 240 characters; it asks you to disclose [what AI made](https://itch.io/docs/creators/quality-guidelines)) and [Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/) (up to 1,000 files, 25 MiB each). [Netlify Drop](https://docs.netlify.com/site-deploys/create-deploys/) accepts the unpacked folder, without an account. For comparison, our largest story so far has 338 files and 41 MB, the largest of them 7 MB. These limits are as published on 23 December 2026; we have not uploaded to any of these services yet.

## Use it in a program

[`core.mjs`](core.mjs) is the checker and the engine without a user interface, for Node and browsers:

```js
import { checkShape, walkStory, sentence } from "./core.mjs";
const story = JSON.parse(text);
const findings = checkShape(story);                                  // fields, links, limits
if (!findings.some((one) => one.level === "error"))
  findings.push(...walkStory(story).findings);                       // every state a viewer can be in
for (const one of findings) console.log(one.level, one.place, sentence(one));
```

All its functions: [`REFERENCE.md`](REFERENCE.md#coremjs); types are included ([`core.d.mts`](core.d.mts)). In other languages, call `node kit.mjs check story.json --json` for the same findings. Exit codes: 0 no errors, 1 errors or an unreadable file, 2 wrong usage; with `--strict`, warnings count as errors, for use in a build. The output also says for each choice whether it matters, for how long, and where it has an effect again (`choices`, [section 7](FORMAT.md#7-checking)).

**A player or checker of your own**, in any language: read [FORMAT.md](FORMAT.md) from “Start here”, then section 8. [`fixtures/`](fixtures) shows whether yours is correct: 102 stories with what must happen in them, 141 changes to one story with what must be found, and texts in 14 languages with who says each line. If your program answers one question per line, one command runs them all: `node fixtures/run.mjs <your program>`. [`examples/another-player`](examples/another-player) is an example: a second player, in Python, written from the text alone. An editor that supports JSON Schema, such as VS Code, completes and checks as you type if the first line of your story names [the schema](story.schema.json): `"$schema": "https://raw.githubusercontent.com/Pominis/pominis/main/story-kit/story.schema.json"`. Stories made with `new` have this line.

## What is in here

| | |
|---|---|
| `FORMAT.md`, `story.schema.json` | the format, called <!--name-->Pominis Story format<!--/name-->; version 1 stories will always keep playing ([the promise](FORMAT.md#8-what-a-player-must-do-and-what-it-may)) |
| `try.html` | the page for writing, checking and playing a story |
| `kit.mjs` | the commands: `new`, `check`, `meet`, `play`, `pack`, `ending`, `import` |
| `core.mjs`, `core.d.mts` | the checker and engine for programs, and their types |
| `player/` | the web player: one page, one script of about 520 KB (165 KB compressed), and [`words/`](player/words), its interface text, one file per language |
| `server.mjs` | for servers that accept stories from strangers: opens a ZIP safely and checks the story |
| [`REFERENCE.md`](REFERENCE.md) | commands, the player's page, the functions of `core.mjs`, limits, and every checker message in English and Chinese; generated from the code |
| [`examples/`](examples) | three scenes in words, two episodes with every kind of choice, one story with pictures, voices and music, and the second player |
| [`template/`](template) | the table for importing a finished film, and how to fill it in |
| [`fixtures/`](fixtures) | stories with their expected results, and the program that tests yours against them |
| [`WORDS.md`](WORDS.md) | our terms in English and Chinese, and the main ones in Japanese, Korean and Spanish |
| `../skills/pominis-story` | the skill for coding agents, with the kit included |
| `src/`, `build.mjs`, `test/` | the sources, the build and the tests; `site.mjs` builds this repository's website |

`kit.mjs`, `core.mjs`, `server.mjs`, their types, `try.html`, `player/`, `REFERENCE.md` and the skill's `scripts/` are generated files, included so that you can use the kit without building it. `build.mjs` makes them from `src/` and the sources of the Studio.
