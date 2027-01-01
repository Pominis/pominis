# Contributing

Thank you for wanting to help. Issues, discussions and pull requests are welcome, in English or Chinese. 欢迎使用中文提交 issue 和 PR。

Small changes need no prior discussion. For a large one, open an issue first and say who it is for, so that no work is wasted.

## Good first contributions

Each of these is useful on its own, and none requires knowing the whole codebase:

- **Play an example in Safari or Firefox** (`node story-kit/kit.mjs play story-kit/examples/last-train`) **or on a real phone** (`node story-kit/kit.mjs pack story-kit/examples/last-train site/last-train` makes a folder for any web host), and tell us what happened. So far we have only tested in phone-sized windows.
- **Try the kit on Windows** (`pominis new my-story`, then `pominis play my-story` and `pominis pack my-story`), or start the Studio on Linux (`pominis demo`), and report the first thing that breaks.
- **Read [FORMAT.md](story-kit/FORMAT.md) as if you were writing a player**, and tell us where you had to guess. Each of those places is a bug in the text.
- **Add a language to the player.** `plugins/story/player/words/` has fourteen; each one is a single small file.
- **Write a plugin** ([PLUGINS.md](pominis/PLUGINS.md)): a word count, a printable map, a list of who speaks how much. The example is a handful of small files.
- **Improve the writing guide.** The pages that teach the assistant to write ([`plugins/story/skills/story`](plugins/story/skills/story)) are plain text. Show us a choice it writes badly, and the sentence that fixes it.

## Where things are

| To change | Look in | Test with |
|---|---|---|
| the format, the checker, the engine | `plugins/story/studio/features/story/core`; text and fixtures in `story-kit/` | `pominis test kit` |
| the player, the packer | `plugins/story/player`, `plugins/story/studio/features/story/player`, `plugins/story/pack` | `pominis test kit rules` |
| the board, the choices, the first page | `plugins/story/studio`, `plugins/story/src`, `pominis/page` | `pominis demo` |
| how an assistant writes and draws a story | `plugins/story/skills`, `plugins/story/*.mjs`; the standalone skill takes its text from there, the rest is in `story-kit/skill` | `pominis test rules kit` |
| prices, orders, voices, music | `pominis/money` | `pominis test orders pictures sound` |
| the timeline, the canvas, exports, services | Upstream: [OpenFilm](https://github.com/openfilm/openfilm). Fix it there, and it reaches us with the next release. | |

More about each folder: [pominis/README.md](pominis/README.md).

## From a clone to a change

```sh
npm link                       # installs the command `pominis` for this folder
pominis demo                   # the Studio with mock services: no key, no cost; the first run installs the packages
pominis build story            # after a change in plugins/story: a few seconds, then reload the page
pominis test rules kit         # the quick tests, a minute or two; without arguments, all of them, about 15 minutes
```

Without `npm link`, use `node pominis/cli.mjs` in place of `pominis`. `pnpm dev` and `pnpm test` in the root are upstream's: they start its editor without our parts. If you work with a coding agent, point it to [AGENTS.md](AGENTS.md).

On a Mac, everything runs in macOS's sandbox (`pominis/dev/sandbox.sh`), which sees this folder and none of your other files. No test needs a key or costs money.

`story-kit/kit.mjs`, `core.mjs`, `server.mjs`, their types, `try.html`, `player/` and everything in `skills/pominis-story` are built from the same sources. Do not edit them: run `node story-kit/build.mjs` and commit the result with your change. A test compares them.

## Where the work happens

Each push to `main` is an export of the tree we work in, so one commit can hold many changes; [CHANGELOG.md](CHANGELOG.md) lists what users will notice. A pull request that is merged here is taken into that tree first, with its author's name, so that the next export keeps it.

## Before you open a pull request

- **One change per pull request**, described by what a user will notice.
- **Add a test** if you fix a bug or touch a rule or anything to do with money.
- **Run the formatter:** `pominis/dev/format.sh`. It formats our code only.
- **Leave upstream files as they are** (`packages/`, `apps/`, most of `plugins/`). Put different behaviour in a file of ours. If there is no other way, mark the line with `pominis:` and add it to [CHANGES.md](pominis/CHANGES.md). Every such line makes the next release from there harder to merge.
- **Reuse before you write:** if it is already in `packages/`, use it.
- **Write interface text in English and Chinese**, for people who have never programmed, without technical terms. Code comments are in English.
- **Declare third-party work.** A picture, sound, font or piece of code that is not yours needs its licence: a rule in [REUSE.toml](REUSE.toml) and a line in [NOTICE.md](pominis/NOTICE.md). No non-commercial licences, no pictures of real people, no company logos. `node pominis/dev/rights.mjs` checks this.
- **AI-assisted work is welcome**, provided you have read it, tried it and take responsibility for it.

**Changes to the format** start as an issue. Version 1 stories keep playing: a new field may add something to see or hear, but anything that changes where a viewer ends up needs a new version or an extension node ([section 8](story-kit/FORMAT.md#8-what-a-player-must-do-and-what-it-may)). A format change includes the text in both languages, the schema and a new fixture. Existing fixtures never change.

**Sign off your commits.** `git commit -s` adds a line with your name, which certifies that you have the right to contribute the change under the [Developer Certificate of Origin](DCO). You license it to the project under the Apache License 2.0, and the project gives it out under the licence of the part it belongs to ([LICENSING.md](LICENSING.md)). There is no other agreement to sign, and you keep the copyright to your work.

How decisions are made and how to become a maintainer: [GOVERNANCE.md](GOVERNANCE.md). How a release is made: [pominis/RELEASING.md](pominis/RELEASING.md). Do not report security problems in an issue; see [SECURITY.md](SECURITY.md). Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
