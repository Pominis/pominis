# A plugin of your own
A plugin is a folder with a `plugin.json`, as [`plugins/README.md`](../plugins/README.md) describes; plugins for OpenFilm work here, too. A plugin can bring an editor of its own, a skill for the assistant, commands, a service that makes media, or a connection to an app. This page covers what is new here: **how a plugin builds on a story.** The example, [`examples/story-numbers`](examples/story-numbers), uses everything on this page. It is a handful of small files without a build step, and one copied from the [story-kit](../story-kit); start by copying the folder.

**To install one**, for example this one (start the Studio with `pominis demo`, which needs no key):
1. Click **Tools** in the bar at the left, then **Plugins**, and **Add** at the foot of the list.
2. Choose the folder `pominis/examples/story-numbers` and click **Import**. You can also paste an address on GitHub or GitLab, of a repository or of a folder in one.
3. Its tab appears next to Story, Cut and Play at once, but its code does not run yet: click it under **Other plugins**, scroll down to **What it may do**, and switch on "Allow it to run on this computer".

After you change its files, add the folder again, choose **Replace and add**, and reload the page; the permission stays. In a terminal: `pominis skill add <address or folder>`, for the Studio of `pominis start` (the demo has folders of its own: use **Add** there). To check yours: `pominis publish <folder>`. In spite of its name it publishes nothing: it checks the manifest, the texts and the code.

## The story
A project's story is one file, `story/story.json`, in the [open format](../story-kit/FORMAT.md): `episode` (title, shape), `languages.default`, `start`, and `nodes` by id. A node's `kind` is `scene` (`title`; `text`, one line each: `NAME: words`, or words in brackets for what one sees; `next`), `choice` (`prompt`, `options` with `label` and `to`, perhaps `timeout`), `branch` (`cases` with `to`, `else`) or `ending` (`title`, `summary`). A text is a string, or an object with one string per language. What only the Studio needs is in `x.studio`: there `clips` names the pictures and voices of each scene by their files. Read what you know and leave the rest alone.

**Do not write the rules a second time.** Which paths a story has, what a condition allows, how a text is read line by line: [`story-kit/core.mjs`](../story-kit/GUIDE.md#use-it-in-a-program) knows, the same way the Studio does. Copy that one file next to yours and import it, as the example does (`enumerateRoutes`, `linesOf`, `pickText`). It takes the story just as you read it.

| To | Do |
|---|---|
| read it | `pluginApi('story', { project }).get('projects/<id>/story')` → `{ revision, story }`; `story` is null if there is none |
| hear that it changed | `projectEvents(project, (event) => event.type === 'files' && …)`, then read it again |
| change it | `pluginApi('story', { project }).post('projects/<id>/story/apply', { expectedRevision, operations })` → the same as reading, or `{ refused: { code, message } }` |
| take somebody to a scene, a line or a picture | `open('story/story.json#scene=s2')`, `#line=s2.4`, `#picture=s2.1` |
| have the assistant do something with it | add a skill of your own; it can use `pominis story show`, `check` and the rest (`pominis story --help`) |

All of these come from `openfilm/studio`; `<id>` is the element's `project-id`.

**Changes** go through the same check as every edit in the Studio. An operation that does not fit is refused, and all others with it. A link to a scene that is not there is taken and shown as a problem, as in every edit. If somebody else was faster, the answer is `revision_conflict`: read again and try again. Useful operations: `setField` (`node`, `field`: `title`, `text`, `prompt`, `next` …, `value`), `addScene`, `addChoice`, `addEnding`, `connect` (`from`, `option`, `to`), `addOption`, `removeNode`. Your edit is in the project's history like any other, but ⌘Z on the board does not undo it.
Never write `story.json` yourself while the Studio is running: the page would not know which of the two versions counts.

## Places on the page
- **A tab.** One main block under `blocks` in the manifest, and a custom element as the default export of the module that `package.json` names under `browser`. It draws into `blocks.slot(owner, 'main')`.
- **A row at a scene.** Put `"extends": ["story"]` in the manifest and fill the place `story.scene` in the module's `activate`:
  `provideParts(plugin, { 'story.scene': ({ projectId, scene, story }) => … })`, with a React component (import `react` by that name). It appears under the bar of the selected scene. If it throws, a line says so and the board goes on working.

For the language of the window, read `document.documentElement.lang` (`en`, `zh-CN`, …). For colors, use the page's variables: `var(--text)`, `var(--border)` and so on.

## What it can reach
An editor's code runs in the Studio's window and can do whatever the window can: read and change the project, call the Studio. A `server.mjs` or a script runs like any program you install: it can do whatever you can on this computer. That is why the Studio asks once before the first run and shows what the manifest says under `permissions` (`network`, `files`, `spend`). Only `network` and `files` of a plain web page (`index.html`) are enforced.

## Publishing it
In the Studio, signed in: **Tools → Plugins** (or Skills) **→ Community → Publish**. Choose your plugin, write its title and what it does, and publish. A program looks at it first: no compiled programs, no keys, a manifest it can read, at most 300 files and 20 MB. What passes is out at once, under your name; nobody reads it before, and people are told so. A plugin whose code runs in the editor or beside it is for the desktop app and the Studio from source; the online Studio shows it and says so.

A new version needs a higher `version` and a line about what has changed. You find what you have published under **Publish → Plugins and skills**, and can take it back or delete it there. What harms people, copies others or passes for somebody else is taken down, and every Studio stops it.

[`plugins.json`](plugins.json) is a second way: works that lie whole in [`shelf`](shelf/README.md) or at a commit of a public repository, by a pull request. Both ways lead into one list.

## Not possible yet: a new kind of interaction (a lock with a code, a chat, a small game)
The story format is ready for it: a node of a kind of your own, `"kind": "you.lock"`, with `version`, `config`, named `outcomes` that lead on, and a `fallback` for players that do not know it. It passes the check, and the player takes its fallback. What is missing:
1. in the player, a place where a plugin's code draws such a node and reports its outcome: in Play, and in the file that leaves the Studio;
2. in the packer, taking that code along, sandboxed, because strangers open the file;
3. on the board, a card for it that a plugin fills (its settings, its name in the toolbar);
4. in the check, what a valid `config` is, so that a lock without a code is found before a viewer stands in front of it;
5. for the assistant, a skill that says when to use it. A plugin can already bring this one.
