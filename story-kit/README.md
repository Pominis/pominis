# Pominis Story

**English** · [简体中文](README-zh-CN.md)

**The open format for stories people can play, with a checker, a player and a packer.**

[**Play one**](https://pominis.com/w/wi9ckwni7m) · [**Write one in your browser**](https://pominis.github.io/pominis/) · [Guide](GUIDE.md) · [Examples](examples) · [Format](FORMAT.md) · [Changelog](../CHANGELOG.md)

<p align="center">
  <img src="../pominis/pictures/play.webp" width="720" alt="A film that asks: “He hasn’t seen you.” Blow the dart, or leave him be. One answer is chosen, and the film goes on that way to its ending." />
</p>

A story is one text file. This is a complete one:

```json
{
  "format": "interactive-story", "formatVersion": 1,
  "episode": { "title": "The door", "aspect": "9:16" },
  "languages": { "default": "en" },
  "start": "hall",
  "nodes": {
    "hall": { "kind": "scene", "text": "Three slow knocks.\nADA: Who is there?", "next": "ask" },
    "ask": { "kind": "choice", "prompt": "Nobody answers.", "options": [
      { "id": "open", "label": "Open the door", "to": "step" },
      { "id": "wait", "label": "Stay quiet", "to": "quiet" } ] },
    "step": { "kind": "ending", "title": "Wet footprints", "summary": "Coming in, not going out." },
    "quiet": { "kind": "ending", "title": "Next year", "summary": "As always." }
  }
}
```

Add pictures, voices, music and video where you want them, and conditions, timers, hidden endings and further episodes when you need them.

- **Every path is proven to reach an ending.** The checker tries every state a viewer can be in, not a sample.
- **An open format any player can read.** Plain JSON, [fully specified](FORMAT.md), with a schema and test cases.
- **One file that plays offline.** No account, no tracking, no requests to a server.

## Three ways to start

**In your browser.** [Open this page](https://pominis.github.io/pominis/), or double-click [`try.html`](try.html) in this folder: the story is on the left, the player on the right, and every mistake is shown with its line. It is one file and works offline.

**In a terminal**, with [Node.js](https://nodejs.org) 22 or newer. Nothing to install, no account, no key:

```sh
npx pominis-story new my-story
npx pominis-story play my-story
```

It opens in your browser. Change a line of `my-story/story.json` in an editor and save: the page restarts with your words. The examples and the commands in the [guide](GUIDE.md) need a clone: run `git clone --depth 1 https://github.com/Pominis/pominis.git`, then `node kit.mjs play examples/last-train` in its folder `story-kit`.

**With your coding agent** (Claude Code, Codex, Cursor, opencode and others). Install the skill, then ask for a story, for example *a funny one about my cat, who thinks she is the landlord*. The agent checks it, opens it in your browser and packs it into one file you can send:

```sh
npx skills add Pominis/pominis
```

## Documentation

| | |
|---|---|
| [Guide](GUIDE.md) | write by hand, import a finished film, put a story on your page, use the kit in a program |
| [Format](FORMAT.md) | every field and rule, with a [JSON Schema](story.schema.json) |
| [Reference](REFERENCE.md) | commands, the player's page, typed functions, every checker message |
| [Examples](examples) | from three scenes in words to a story with pictures, voices and music |
| [Fixtures](fixtures) | stories with their expected results, to test your own player or checker |

## Status

Version 0.3. The kit is young; the format is meant to last.

- **Tested:** the commands on macOS, Linux and Windows with every change; the player on a Mac in Chrome 159, Firefox 157 and WebKit, Safari's engine.
- **Not tested yet:** the player on a real phone (only in phone-sized windows), in Safari itself and in Edge.

## Credits and licence

This kit is the part of [Pominis Studio](../README.md) that works on its own: the same rules, the same player, the same packer. The Studio also makes the pictures, voices and cuts of a story. It opens every story this kit reads, and `pack` accepts a Studio project as it is on disk (this needs [ffmpeg](https://ffmpeg.org)). On [pominis.com](https://pominis.com), people watch such stories, free or at their maker's price.

The format's rules and the engine started from [OpenFMV](https://github.com/Sheldon23357/OpenFMV) (MIT). The player contains React (MIT) and Material Symbols (Apache-2.0); their licences are in [`player/LICENSES.txt`](player/LICENSES.txt).

The code is under the [Apache License 2.0](LICENSE), the format specification and the examples under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): [who made what](LICENSE.md). A story you make is yours, including for commercial use, and you do not have to credit this kit.

The picture at the top shows *Charge*, © Blender Foundation, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted.
