# For coding agents that change this repository

Pominis Studio: the open source AI studio for interactive series. People read [CONTRIBUTING.md](CONTRIBUTING.md); this is the short form.

## Which files are whose

- **Ours, change them:** `pominis/`, `plugins/story/`, `plugins/play/`, `story-kit/`.
- **From upstream ([OpenFilm](https://github.com/openfilm/openfilm)), leave them as they are:** everything else (`packages/`, `apps/`, the other `plugins/`). What has to be different is done in a file of ours. Only where there is no other way, a line marked `pominis:` and an entry in `pominis/CHANGES.md`.
- **Built, never edit them:** `story-kit/{kit,core,server}.mjs`, `story-kit/*.d.mts`, `story-kit/try.html`, `story-kit/player/`, `story-kit/REFERENCE.md`, `skills/pominis-story/`. `node story-kit/build.mjs` makes them; they belong into the commit.

## Commands

```sh
npm link                             # the command `pominis` for this folder; or say `node pominis/cli.mjs` in its place
pominis setup                        # packages, once
pominis demo                         # the Studio with mock services; prints an address that works once
pominis build story                  # after a change in plugins/story or story-kit: some seconds
pominis test rules kit               # the quick tests; `pominis test form types rights` before a commit
pominis/dev/format.sh                # puts our own code in its form
node --test plugins/story/test/<name>.test.mjs
```

`pnpm dev` and `pnpm test` at the root are upstream's: they start its editor and its tests, without our parts. No test needs a key, a network or money. If one asks for any of these, something is wrong.

## Rules

- One thing a change, with a test where it repairs a fault or touches a rule or money.
- Every sentence people read is in English **and** Chinese, in plain words, without names of code. One thing has one name: `story-kit/WORDS.md`.
- The format (`story-kit/FORMAT.md`): stories of version 1 keep playing with the same endings. A change needs both texts, `story.schema.json` and a new case in `story-kit/fixtures`; a case that is there is never changed.
- `plugins/story/studio/features/story/core` has no DOM, no Node and no clock: the same code checks and plays a story everywhere.
- Nothing asks an outside address by itself but the public community for the first page, and the app for a newer version. No counting, no fonts or scripts from elsewhere.
- A picture, a sound, a font or code of somebody else needs a rule in `REUSE.toml` and a line in `pominis/NOTICE.md`; `node pominis/dev/rights.mjs` looks.
- No keys, tokens or home folders in any file; `node pominis/dev/secrets.mjs` looks.

## Where to look first

| | |
|---|---|
| a rule of the story, the checker, the engine | `plugins/story/studio/features/story/core/` |
| the player | `plugins/story/player/`, `plugins/story/studio/features/story/player/` |
| the board | `plugins/story/studio/features/story/board/`, `plugins/story/src/` |
| what an assistant is told | `plugins/story/skills/`, `plugins/story/actions.mjs` |
| prices and orders | `pominis/money/` |
| our rules on OpenFilm's page while it is built | `pominis/page/rules.mjs` |
| more | `pominis/README.md` |
