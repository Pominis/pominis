# How the code is laid out

For people who change the Studio. The window, canvas, timeline and exports are [OpenFilm](https://github.com/openfilm/openfilm)'s (`packages/`, `apps/`, most of `plugins/`), and we follow its releases; [CHANGES.md](CHANGES.md) lists the 60 places we changed in its files. For what the Studio is and how to start it, see the [README](../README.md); for how to contribute, [CONTRIBUTING.md](../CONTRIBUTING.md).

| Folder | What is in it |
|---|---|
| [`plugins/story`](../plugins/story) | The story editor. `studio/` has the board and its cards, `src/` connects them to OpenFilm's window, `server.mjs` serves the story file, `writing/` has a story written, `pack/` exports it, and `player/` plays it. |
| [`plugins/story/skills`](../plugins/story/skills/story) | What teaches an assistant to write a story, as plain text. `actions.mjs` beside it has the commands an assistant can run. |
| [`plugins/play`](../plugins/play) | The Play tab. |
| [`story-kit`](../story-kit) | The format and its tools without the Studio: commands, checker, player, types, examples, fixtures and the skill for coding agents. Built from `plugins/story` by its `build.mjs`. |
| `page/` | Our half of the window: the first page (`home/`), the left bar, tabs and colours, and the rules that adapt OpenFilm's page while it is built. |
| `web/` | The Studio in a browser: OpenFilm's desktop app without Electron, versions, undo, and what may leave the computer (`quiet.mjs`). `draw/` and `tab/` draw and encode films in the page. |
| `app/` | The desktop app: how it differs from OpenFilm's, its installer, updates and licences. |
| `money/` | Prices, orders, voices, music and the record of what was paid. |
| `community/` | Publishing to pominis.com, and playing and remixing stories from there. |
| `shelf/`, `examples/` | Seven community plugins that come with the Studio ([list](shelf/README.md)), and an example plugin ([PLUGINS.md](PLUGINS.md)). |
| `dev/` | Sandbox, mock services, tests, formatter, and the checks for keys, licences and links. |

`brand.mjs` holds the Studio's name, addresses and version. Most files begin with a comment that says what they are for and how they work: start there.

## Running and building

    pominis/dev/first.sh        first run: checks Node, pnpm and ffmpeg, installs the packages, starts the Studio (`ready`: without starting it)
    pominis/dev.sh              starts the Studio in the sandbox, rebuilding what has changed; `pominis/dev.sh demo` uses mock services
    pominis/start.sh            starts the Studio for real use, outside the sandbox; its data is in `~/PominisStudio`
    pominis/build.sh            builds the page (about two minutes, 3.8 GB of memory) and our plugins; `story`: our plugins only, a few seconds; `light`: the page with less memory
    pominis/dev/test.sh         runs our tests, all or by part: `pominis/dev/test.sh rules kit`
    pominis/dev/walk.sh en      walks through the whole Studio in a browser with mock services; pictures in `.dev/walk`

During development, everything runs in macOS's sandbox (`dev/sandbox.sh`): it sees this folder, none of your other files, and no network. Its data is in `.dev/box`. `start.sh` runs without the sandbox, as OpenFilm does: the assistants can do what you can.

## The app people download

    pominis/dev/app.sh mac arm64        or: mac x64, win x64, linux x64

This builds the desktop app on a Mac; it needs Xcode's command line tools and 5 GB of free disk space. It copies the sources to `.dev/app/src`, applies the rules of `page/` and `app/` there, and runs OpenFilm's own release script. The build has no direct network access: downloads go through `dev/only.mjs`, which allows the hosts of the packages, Electron, Node, ffmpeg and the headless browser, and logs each request in `.dev/app/network.txt`. The result is in `.dev/app/out`, with `SHA256SUMS`.

`pominis/dev/try-app.sh` tests the app without showing a window. `POMINIS_APP="<path>/Pominis Studio.app" pominis/dev/walk.sh en` walks through the Studio with the app's files.

- **An app you build yourself is not signed.** With a Developer ID, `POMINIS_SIGN` signs and notarizes it (`dev/app.sh`).
- **To distribute it**, put the files of `.dev/app/out` and `app/install.sh` at one address and enter that address as `BRAND.app.downloads`. The app looks for updates only if `BRAND.app.updates` is set: [`app/UPDATES.md`](app/UPDATES.md).
- **It can be installed beside OpenFilm.** Its data is in `~/.pominis-studio`, `~/Movies/Pominis Studio` and `~/Library/Application Support/Pominis Studio`; it uses port 4717 and `pominis-studio://` links. To open a project made with `start.sh`, choose File, Open Project… and look in `~/PominisStudio/Projects`.

## Taking a newer OpenFilm

1. `git fetch upstream --tags`, then `node pominis/dev/update.mjs [version]`. In a few seconds, and without running any of the new code, it lists what to read first, what conflicts, and which of our rules no longer match.
2. In a working tree with its own branch: `git merge <version>`, then `pominis/dev/link.sh` (`link.sh own` if there are new packages).
3. `pominis/build.sh light`, `pominis/dev/test.sh`, `pominis/dev/their-tests.sh`, and `pominis/dev/walk.sh en` and `zh`. Compare the pictures in `.dev/walk` with those of the previous version: no test notices what only looks wrong.

## With an account and a community

The Studio is complete without either. A server can add accounts with credits, models without keys, and a place to publish. Pominis runs one; its addresses are in `brand.mjs`, and nothing is requested from it until you ask for something it provides (`web/met.mjs`, tested by `web/test/met.test.mjs` and `dev/silent.sh`). The server itself is not part of this repository. You can enter another server's addresses, or none; without an address, the buttons that need it are not shown.

| In `brand.mjs` | What the server provides | Who calls it |
|---|---|---|
| `service` | `/v1/media/models`, `/v1/media/prices`, `/v1/media/quote`, `/v1/media/run`, `/v1/media/uploads`: pictures, voices, films and their prices; `/v1/agent`: an assistant; sign-in by code | `packages/openfilm/studio/server/providers/openfilm.mjs`, `money/account.mjs` |
| `community` | `/v1/community/…` (stories, films, profiles, comments, notices, reports), `/v1/works` | `packages/openfilm/studio/server/community-share.mjs`, `community/` |
| `site` | the pages behind these links: `<site>/w/<number>` for a story, `<site>/w/by/<name>` for its author | `page/` |

This interface has no documentation yet beyond the code that calls it and the mock server used in the tests (`dev/stand-in/account.mjs`). If you want to write such a server, open a discussion.

To try your own server before you change `brand.mjs`, set `POMINIS_SERVICE`, `POMINIS_COMMUNITY` and `POMINIS_SITE` to its addresses, or to `none`, for both `pominis build` and `pominis start`: the page contains them, too.
