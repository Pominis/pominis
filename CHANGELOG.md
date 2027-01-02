# Changelog

Changes that users will notice, newest first. The Studio, the story kit and the format have separate version numbers: a new Studio does not mean a new format.

**Compatibility.** A version 1 story keeps playing in every later player, with the same endings. The [fixtures](story-kit/fixtures) are added to, never changed. A new field may only add something to see or hear, and older players ignore it. Anything that could change where a viewer ends up comes as an extension node or with version 2, and a player that supports version 2 still plays version 1.

## Studio 0.2.0, January 2027

Built on OpenFilm 1.0.0 (0.1.2 stood on 0.6.1).

- **Tools.** Skills, connectors, plugins and voices have one place in the sidebar. Each page shows what you have and, under Community, what you can add. New connector: LibTV.
- **Publish plugins and skills** from the Studio. An automatic check runs first, then everyone can install them; update them or take them back at any time.
- **Sound effects from words**, and **speech written down** with the time of every word, in 90 languages, with your account's credits or your own OpenRouter key. A story now has its sounds made where the free library has none.
- **Voice input** works online, too, and is free.
- **Cartoon 3D short**, a skill of the community, works online, too: characters in ink in a painted 3D town, with voice, effects and a score.
- **On a telephone** the Studio has the same bar at the foot as pominis.com.
- **Cut.** Double-click a subtitle on the picture to edit it, and highlight its keywords. Scopes stand beside the color controls. Mark a place on the picture for the assistant (H), freeze a frame (Shift+F), show the safe area (Shift+G).
- **Faster.** Editing and exporting films with many cuts, and working out their captions. Dissolves keep moving in the preview and in the export. An export of a part has the sound and the subtitles of that part.
- **Export.** On Apple silicon you can ask for Apple's encoder alone; on Linux, Intel Quick Sync is used where it is available.
- **Chat.** Write the next message while any connected assistant works; it is sent after the reply, and can be taken back until then. What was queued behind a reply that failed returns to the box. AtomCode can be connected.
- **Assets.** File packs of the free library can be looked through and saved with their folders. Tags, stars and notes survive two windows that save at once.
- **Models** are shown with their own marks. Kling 4.5 Preview is available with your own key.
- The Studio's own assistant still runs its commands in a sandbox on your computer. OpenFilm removed this in 0.6.2; here it stays.

## Studio 0.1.2, January 2027

- The app is built from this repository as it stands here, and leads to it: Settings, General.
- The space bar pauses and goes on in the Play tab, and starts the film on its cover.
- The first answer of a choice is typed where it stands, and one press on a button is enough while a line is open.
- Online, a visitor can play the example to its ending, and hears that an account is needed before anything looks like a fault.
- The search shows the films' pictures and looks among all of them.
- From a clone: `pominis open`, `pominis skill add` and the other commands use the Studio's own folders, and say so when it is not running.

## Studio 0.1.1, January 2027

The first public release.

**Writing**

- Start a story from one sentence, from a script (including Twine, ink, Yarn and Ren'Py files, with their choices) or by hand. The outline comes first, then scenes, choices and endings.
- Work step by step, or let the assistant do everything; it states the price first.
- Type "@" in the first box to use your own characters, places and things, from the library and from other stories.
- Before anything is drawn, a second reader checks the scenes where paths meet again.
- A Studio plugin can read and change a story.

**Pictures, voices and film**

- Characters look the same in every picture and keep their voices. Music, moving pictures, letters and chats with the exact words you wrote, and a second language.
- Edit a scene cut by cut on a timeline, and export one path through the story as an ordinary film.
- Your own clips become scenes, a finished film with a table of its choices becomes a story, and pictures become video with the models of the service you connect.
- Stories without pictures have a design of their own. A scene longer than the screen is split into pages, so nobody misses its end.

**The window**

- One board for the whole story: zoomed out, the plot; zoomed in, the lines with their pictures and voices.
- Five languages, light and dark themes, and a page for phones.
- Seven community plugins and skills are included, each with its author's name and licence.

**Sharing**

- Export a story as one file, try it on a phone in the same Wi-Fi, and import it again to continue.
- A story that others may continue brings along how each picture and clip was made: the prompt, the model, its settings and the reference images. Whoever opens it in the Studio can read them and draw a picture again from the same words.
- Share asks for your name, whether others may write their own ending (yes by default) and where the story can be played. With an address, viewers see "Send to a friend" at the end and a link back to you.
- When someone sends back your story with an ending of their own, the Studio shows what is new and by whom, and adds it with one click, under their name. In a story with two languages, the ending is added in both.
- Export the first fifteen seconds, up to the first choice, as a video with title and address at its end.

**Privacy, security and licence**

- The first page shows films from the community. The downloaded app also looks for a newer version. A shared story ends with the line "Made with Pominis Studio", which you can turn off.
- The built-in assistant runs its commands in a sandbox. Claude Code, Codex and other agents can do on this computer what you can: see [SECURITY.md](SECURITY.md).
- The Studio is under the GNU AGPL, version 3; the story kit, the player and the skill are under the Apache License 2.0 ([LICENSING.md](LICENSING.md)). Parts by other projects keep their own licences ([NOTICE](NOTICE)).

**Without the Studio**

- `npx skills add` teaches your own coding agent to write stories the same way, on any system: from one sentence to a checked story in words that plays in the browser and is one file to send.

## Story kit 0.3.2, January 2027

- The package's page on npm is in English again, with a link to the Chinese one.
- `core.mjs` can be read: its Chinese sentences stand in it as they are.
- The first story `new` makes says more plainly what goes where.

## Story kit 0.3.1, January 2027

- The kit has its home in the Studio's repository. Its licence stays Apache-2.0.

## Story kit 0.3.0, December 2026

- `try.html`: a page for writing a story, with every mistake shown with its line, and playing it. One file that works from disk and offline.
- `new` starts a small story of your own.
- Types for `core.mjs` and `server.mjs`. A story can name its schema (`$schema`), so that a text editor completes and checks it as you type.
- `pack` takes several episodes, and each ending leads to the next episode.
- A packed page can be opened again whatever characters its text contains.
- An unknown field from a newer story is now a warning, not an error, and is kept in place when the story is packed. A duplicate name is an error.
- The checker says when a story was too large to be checked completely, suggests the name you probably meant, and also speaks Chinese.
- A viewer who returns to a film continues at the second they left it, not at the beginning of the scene.
- The player retries clips after a network failure, accepts keys wherever the focus is, has larger buttons on a phone in landscape, and can play faster or slower. In stories with many clips it keeps only the last six ready.
- `fixtures/run.mjs` runs all fixtures against any player. A second player, in Python, shows how to write one from the text alone.
- [REFERENCE.md](story-kit/REFERENCE.md), generated from the code.

## Format, version 1

[The specification](story-kit/FORMAT.md), a JSON Schema, a checker, a player, a packer and fixtures, in [`story-kit/`](story-kit).

A player tells the page around it when a viewer has shared the story (`sent`). A story says who made it in fields of its own (`credits.author`, `credits.url`, `credits.remix`, `url`, `parents`, the `author` of an ending), and players must show it. All of these fields are optional.
