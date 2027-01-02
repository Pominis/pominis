# Changes to OpenFilm's files

Pominis Studio is a modified version of [OpenFilm](https://github.com/openfilm/openfilm) (MIT): release 1.0.0 (e5d80d05, 2027-01-01). Most of our work is in files of our own. This page lists every file of OpenFilm's that we changed, and why. How a newer release is merged: [README.md](README.md#taking-a-newer-openfilm).

## Changed lines: 60 places in 20 files

Each place is marked `pominis:`; `git grep "pominis:" -- packages apps plugins/canvas plugins/openrouter` finds them all. We want no more than 60.

| File | Place | What changed, and why |
|---|---|---|
| `apps/desktop/src/agents.mjs` | import, `guidance` | Every assistant is told what this Studio is for (`pominis/page/guidance.mjs`): an idea becomes a story, unless the project was started as a video. |
| `apps/desktop/src/connectors.mjs` | `listenForAnswer` (`callbacks`) | A service's sign-in page can return to an address other than a port of this computer. The online Studio needs that. |
| `apps/desktop/src/pi-config.mjs` | `modelsJson` (`cached`) | With your own OpenRouter key, Claude models use the prompt cache. Without it, every step pays for the whole conversation again. |
| | `modelsJson` (`BILLING`) | "Add credits" opens the Pominis account page when the assistant runs on that account. |
| `apps/desktop/src/pi-steady-prompt.test.mjs` | import, one assertion | The test of the system prompt expects our guidance after OpenFilm's. |
| `packages/openfilm/src/browser.mjs` | `launch` | Online, a page is captured in the user's own tab instead of a Chromium on the server (`pominis/web/tab/browser.mjs`). Nothing changes on your own computer. |
| `packages/openfilm/studio/server/community-share.mjs` | `entryComments` | Comments are requested with the account's key, because only viewers who have reached an ending may read them. |
| `packages/openfilm/studio/server/fetch-repo.mjs` | `fetchHostedStory` | "Remix" opens a story, which is a single file (`pominis/community/bring.mjs`). |
| `packages/openfilm/studio/server/get.mjs` | `RESUMABLE` | The page no longer offers to collect an OpenRouter picture after a failure: there is no job to collect. |
| | `quoteGet` | Passes on what the service says beside a price. |
| `packages/openfilm/studio/server/media-made.mjs` | `keep` | Records of clips that finish at the same moment are written in turn. Before, they overwrote each other and only one survived. |
| `packages/openfilm/studio/server/pages.mjs`, `plugin-pages.mjs` | import, `origin` | Online, the pages of films and plugins are served from their public address (`pominis/web/out.mjs`). |
| `packages/openfilm/studio/server/projects.mjs` | import, `describe`, `renameProject`, `duplicateProject` | A project carries the name of its story, and renaming it renames the story. The folder keeps its name, because the assistant's conversations are tied to it. |
| `packages/openfilm/studio/server/providers/common.mjs` | `patient`, `sender` | OpenRouter also answers 402 when there is money but too much is in flight. That is waited out and retried up to five times, and no longer reported as an empty balance. |
| `packages/openfilm/studio/server/providers/index.mjs` | `BASE` | OpenFilm's paid service is listed only when `brand.mjs` names a service of our own. |
| `packages/openfilm/studio/server/providers/openfilm.mjs` | `NAME` | That service is called Pominis. |
| | import, `quote`, the loop in `run` | Shows what the service says beside a price (another model, no charge under the plan, a higher plan needed). Queued orders are polled when their turn comes and do not time out while they wait (`pominis/money/queue.mjs`). |
| | import, `inputsOf`, `requestBody` | A reference picture the service already has is not uploaded again (`pominis/money/sent.mjs`). |
| | import, `refresh` | The list of models is requested with the account's key, so that models of a higher plan can say so. |
| | import, `libraryVoices` | Lists the voices of the speech model the account uses. |
| | `recoverOnly` | Collecting an earlier order only asks for it. Before, it could send and bill the order again. |
| `packages/openfilm/studio/server/server.mjs` | import, `/api/pominis/` | Our routes (`pominis/money/routes.mjs`). |
| | list of plugins | Passes on `history` from a plugin's manifest, so that editors other than Cut can have versions. |
| | import, `editorOrigin` | Online, films and plugins are given the editor's public address (`pominis/web/out.mjs`). |
| `packages/openfilm/studio/server/turn-journal.mjs` | `observe` (`stamps`) | A picture the Studio drew shortly before an assistant's turn ended no longer counts as the assistant's, so undoing the turn keeps it. |
| | `wrote` | Before the Studio writes a story file, the assistant's unseen changes to it are recorded, so the turn can still be undone. |
| `plugins/canvas/made.mjs` | import, `stillThere` | The canvas's history of generated media includes that of a story (`pominis/money/made.mjs`). |
| `plugins/openrouter/openrouter.mjs` | `MODELS`, `VIDEO`, `REFS`, `SIZES` | Adds picture and video models that OpenRouter offers and OpenFilm's list does not have yet, among them Nano Banana 3, Muse Image 2, Seedream 5.5, Seedance 2.6 Flash and Veo 3.1 Fast. |
| | `inline: 'voice'`, `videoModelSpec`, `addressOf` | HeyGen's models accept a recording inside the request, so your own voice works with your own key. |
| | `reported` | With your own provider key behind OpenRouter, the provider's bill is counted, too. |
| | last line, on `AUTH` | Requests no longer name OpenFilm as the caller. |
| `plugins/openrouter/openrouter.test.mjs` | one assertion | Expects a model that the list above adds. |

`plugins/openrouter/plugin.json` repeats the added models; OpenFilm's `scripts/service-plugins.mjs --write` generates it from the code. JSON has no comments, so it is not marked. `pnpm-lock.yaml` has entries for our two plugins. `apps/desktop/package.json` and the lock file still name `@anthropic-ai/sandbox-runtime`, which OpenFilm took out with 0.6.2 (see the box, below).

## Other files

- **Rewritten for this project:** `README.md`, `README.zh-CN.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `TRADEMARK.md` and `LICENSE` (the AGPL, for our files; [`LICENSING.md`](../LICENSING.md) says which). When a merge touches them, keep ours: `git checkout --ours <file>`.
- **OpenFilm's MIT licence** is in `packages/openfilm/LICENSE` and at the end of `THIRD_PARTY_NOTICES.md`; the rest of that file is OpenFilm's, except for one link.
- **In the published repository**, `skills/openfilm/SKILL.md` is at `packages/openfilm/skill/SKILL.md` and the test that reads it, `packages/openfilm/src/skill-file.test.mjs`, follows; the root `package.json` has our name; and OpenFilm's other translations, logos, design documents, GitHub templates and workflows, changesets and plugin store entries are left out.

## Changes made by the build

OpenFilm's page, server and desktop app are also adapted while they are built or started. The files in this repository stay as they are; the rules are in ours:

- `pominis/page/rules.mjs`, `window.mjs`, `eye.mjs` and `tone.mjs`: the page. `BrandLogo.tsx` (twice) and `lib/product-links.ts` are replaced as a whole.
- `pominis/app/rules.mjs`: the desktop app.
- `pominis/app/names.mjs`: our name in place of OpenFilm's where the Studio speaks of itself. Authors, licences and links keep theirs.

The build stops when a rule no longer matches.

**The box around our own assistant.** In OpenFilm 0.6.1 the built-in assistant ran its commands in a sandbox of the system; since 0.6.2 it "works with full access", as the person's own Claude Code or Codex does. Ours stays in its box on the person's own computer: a command sees the project, the system and the doors of its conversation, no other file, no other address and no key. The code is in `pominis/web/box/` (from OpenFilm 0.6.1, MIT), six rules in `pominis/app/names.mjs` put it into `pi-agent.mjs`, and `pominis/dev/test.sh box` tests it against the real sandbox. Online, the whole Studio is in a container.

**Left out.** What needs OpenFilm's own service and its accounts: the New Year festival with its prizes, wishes and private screenings (OpenFilm's own build switch, which stays off), and its badges (`pominis/page/noAwards.tsx`; nothing is counted for them).

## Candidates for OpenFilm

Fixes and additions that have nothing to do with stories. Nothing has been sent yet; if you would like to offer one to OpenFilm, please do.

Fixed here, in the files above:

1. `media-made.mjs`, `noteMade` and `carryMade`: clips that finish together overwrite each other's record.
2. `turn-journal.mjs`, `observe`: a file seen again as a turn ends counts as written in that turn.
3. `turn-journal.mjs`, `wrote`: writing over an assistant's unseen change makes both the user's.
4. `providers/openfilm.mjs`, `recoverOnly`: collecting an order can place it again.
5. `providers/common.mjs`: a 402 for too much in flight is taken for an empty balance.
6. `pi-config.mjs`: Claude models at OpenRouter do not use the prompt cache with the user's own key.
7. `openrouter.mjs`: a recording for HeyGen's models is refused with the user's own key; the bill of a provider key is not counted; newer models are missing.

Fixed here by a build rule or in a file of ours:

8. `App.tsx`, `recoverLocalAgentTurns`: turns restored after a reload end without `chat.changes`, so they have no Undo and stay open in the journal (`page/window.mjs`).
9. `chat-ipc.mjs`: a turn whose page was closed never ends. Later turns in the project count as shared for twelve hours, and Undo leaves their files alone (`web/turns.mjs`).
10. `local-agents-ipc.mjs`, `prompt`: after the Claude Code process has died, the next message fails with "Session not found" (`web/turns.mjs`).
11. A window closed and reopened within 15 seconds shows its turn as running for ever, although the assistant was stopped (`web/server.mjs`).
12. `SearchPalette.tsx`: ⌘K, "New chat", Enter opens an old draft that has no message yet (`page/rules.mjs`).
13. `ProjectView.tsx`, `addMedia`: a clip sent from the canvas to a timeline that is still loading is reported as placed, and lost (`page/window.mjs`).
14. A clip whose picture starts later than its sound is black for that moment in Cut and in every export (`money/shots.mjs`, `from`).
15. The timeline panel grows when the first clip is dropped, so the next one lands beside its target; and uploads can cover other cards on the canvas (build rules in `page/`).

Not fixed here:

16. `chat-quote-dom.ts`, `selectionToCandidate`: a triple click on the last paragraph of an answer selects past its end, and "Comment, Quote, Copy" does not appear.
17. `common.mjs`, `modelOf`: a model the service does not know is silently replaced by the first of its list, and billed. Our own sound service refuses it (`pominis/money/openrouter-sound.mjs`).
