<p align="center"><a href="https://pominis.com"><img src="pominis/page/mark.svg" width="76" alt="Pominis" /></a></p>
<h1 align="center">Pominis</h1>
<p align="center"><strong>The open source AI studio for interactive series.</strong></p>

<p align="center">
  <a href="https://github.com/Pominis/pominis/actions/workflows/check.yml"><img src="https://github.com/Pominis/pominis/actions/workflows/check.yml/badge.svg" alt="Checks" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License: AGPL 3.0" /></a>
  <a href="https://www.npmjs.com/package/pominis-story"><img src="https://img.shields.io/npm/v/pominis-story?label=pominis-story" alt="npm" /></a>
  <a href="https://discord.com/invite/9BpmqB2hEa"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white" alt="Discord" /></a>
</p>

<p align="center">
  <a href="https://pominis.com"><b>pominis.com</b></a> ·
  <a href="https://pominis.com/w/wi9ckwni7m"><b>Play a story</b></a> ·
  <a href="https://pominis.github.io/pominis/">Try the format in your browser</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="https://github.com/Pominis/pominis/discussions">Discussions</a> ·
  <a href="https://discord.com/invite/9BpmqB2hEa">Discord</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center"><a href="https://pominis.com/w/w65ixz1mxo"><img src="pominis/pictures/make.webp" width="880" alt="Clips are brought into the Studio and become scenes on the board. One request adds choices and endings; the next cuts the best shots to fifteen seconds on the timeline, with a title; another gives the title the green of the battery. Then it plays: a question appears on the picture, one answer is chosen, and the film goes on that way to its ending." /></a></p>

### About

Write one sentence and make a series people can play. An AI writes, draws, voices and films it with you, and your viewers decide what happens next.

- **You direct.** Start with an idea, a script, your own clips or a finished film. Tell the assistant what to change, rearrange scenes on the board, or cut shot by shot on a timeline.
- **It stays consistent.** Characters look and sound the same from shot to shot, and the next episode remembers what the viewer chose in the last one.
- **Nobody gets stuck.** A checker tries every state a viewer can be in, up to 200,000, and proves that each path reaches an ending.
- **It belongs to you.** A finished story is one file in an [open format](story-kit/FORMAT.md). It plays offline, on any web page, or on [pominis.com](https://pominis.com), where you can charge for an episode.
- **See how it was made.** An open work shows every scene, choice and cut, and for what an AI drew the prompt, the model and the reference images. [Look inside one](https://pominis.com/w/wodlimlr21/project). Many can be remixed.

### Products

| | For |
|---|---|
| [Desktop app](https://pominis.com/download) | working on your own computer, with your files where they are, also offline. macOS (Apple silicon) and Windows |
| [Online Studio](https://studio.pominis.com) | starting right away, with nothing to install |
| [pominis.com](https://pominis.com) | playing what others have made, and publishing your own, free or at your price |
| [Story kit](story-kit) | a story on your own page, a player or a tool of your own: `npx pominis-story` |

### Installation

**As an app** for macOS (Apple silicon) and Windows, the easiest way: [pominis.com/download](https://pominis.com/download)

**In your browser**, with nothing to install: [studio.pominis.com](https://studio.pominis.com)

**From source**, on macOS or Linux, with [Node.js](https://nodejs.org) 22.18 or newer, [pnpm](https://pnpm.io) and [ffmpeg](https://ffmpeg.org) (on a Mac: `brew install node pnpm ffmpeg`):

```sh
git clone --depth 1 https://github.com/Pominis/pominis.git && cd pominis
npm link        # installs the command `pominis`
pominis demo    # try it: no key, no account, no cost
pominis start   # the Studio for real use
```

`npm link` needs write access to npm's global folder. Without it, use `node pominis/cli.mjs demo` and `node pominis/cli.mjs start`. The first run downloads about 450 MB of packages, takes a few minutes and needs 6 GB of free disk space, of which it uses about 2 GB. Windows: use WSL (not tested yet).

**In your own coding agent**, on any system with Node.js, without the Studio. Works with Claude Code, Codex, Cursor and others:

```sh
npx skills add Pominis/pominis
```

### Models and keys

The assistant can be Claude Code, Codex or another agent you are already signed in to, any model through an API key, or a model on your own computer. Pictures, voices, music and video come from services you connect in Settings; one [OpenRouter](https://openrouter.ai) key covers them all. Or sign in to Pominis and use your account's credits. You see the price before you confirm.

When Claude Code, Codex or another agent of yours asks for permission while it works on a project, the Studio approves the request without showing it to you: read [SECURITY.md](SECURITY.md) first.

The Studio has no telemetry. It reads the public community for its first page; the downloaded app also looks for newer versions.

### Community

[pominis.com](https://pominis.com) is where series are played, taken apart and published.

- **Learn from finished works.** Open a whole project, with every scene, choice and cut, and the prompts behind its shots: [ZEPHYR](https://pominis.com/w/wxvjeg7rd2/project), [Flowers](https://pominis.com/w/wdm0nmgu5e/project), [KOK BORU](https://pominis.com/w/wodlimlr21/project). **Remix in Studio** makes it a project of your own.
- **Publish yours**, free or at your price. You receive 80% of each sale and tip, after the payment fee.
- **Extend the Studio.** A [plugin](pominis/PLUGINS.md) adds an editor or a service; a skill teaches the assistant a new way to work.
- **Talk to us** in [Discussions](https://github.com/Pominis/pominis/discussions) or on [Discord](https://discord.com/invite/9BpmqB2hEa).

### Documentation

| | |
|---|---|
| [Guide](https://pominis.com/guide) | how to make your first series in the Studio |
| [Story kit](story-kit/README.md) | write by hand, check, pack, and put a story on your own page |
| [The format](story-kit/FORMAT.md) | every field and rule, with a [JSON Schema](story-kit/story.schema.json) |
| [Reference](story-kit/REFERENCE.md) | commands, the player's page, typed functions, every checker message |
| [Plugins](pominis/PLUGINS.md) | read and edit stories from your own tab in the Studio |
| [How the code is laid out](pominis/README.md) | folders, builds, tests |

### Status

Version 0.1. The apps for macOS and Windows are at [pominis.com/download](https://pominis.com/download); the one for macOS is signed and notarized, the Windows installer is not signed yet. The player has not been tested on many real phones. Read [SECURITY.md](SECURITY.md) before you open someone else's project.

### Contributing

Issues and pull requests are welcome, in English or Chinese. [CONTRIBUTING.md](CONTRIBUTING.md) takes you from a clone to a pull request; the [good first issues](https://github.com/Pominis/pominis/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) do not require knowing the whole codebase. If you know how to write a story with choices, the [pages that teach the assistant](plugins/story/skills/story) are plain text and open to improvement.

### Licence

The Studio is under the [GNU AGPL, version 3](LICENSE): use, change and sell it, and share the source of any changed version that you give out or let others use over a network. The story kit, the player and the agent skill are under the [Apache License 2.0](story-kit/LICENSE): put them into anything. [LICENSING.md](LICENSING.md) has the details. Parts by others keep their own licences; the format specification and the example stories are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). What you make with the Studio is yours, including for commercial use; what you generate with the credits of a free Pominis account is for non-commercial use. The Pominis name and logo [are not covered by the licence](TRADEMARK.md).

Built with [OpenFilm](https://github.com/openfilm/openfilm), [OpenFMV](https://github.com/Sheldon23357/OpenFMV), [OpenDirector](https://github.com/ThinkFlowLab/OpenDirector), [React](https://react.dev), [Mediabunny](https://mediabunny.dev), [FFmpeg](https://ffmpeg.org) and many more: [NOTICE.md](pominis/NOTICE.md) names all of them, with their licences.

The footage in the picture above is from *Charge*, © Blender Foundation, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted.
