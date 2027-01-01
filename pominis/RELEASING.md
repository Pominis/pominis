# Bringing out a version

For whoever may push to `main`. Nothing here runs by itself, and no secret lies at GitHub.

**What counts for itself.** The Studio and the story format have versions of their own. A new Studio does not mean a new format; what the format promises stands at the head of the [CHANGELOG](../CHANGELOG.md).

| | Where the number stands | What makes it higher |
|---|---|---|
| Studio | `version` in `pominis/brand.mjs`, and the notes in `pominis/news.mjs` (a test stops one without the other) | what users will notice: the second number for something new, the third for fixes |
| story-kit | `version` in `story-kit/package.json` | the same |
| the format | `formatVersion` in every story, `story-kit/FORMAT.md` | almost never; [section 8](../story-kit/FORMAT.md#8-what-a-player-must-do-and-what-it-may) |

**The steps**

1. `CHANGELOG.md`: what users will notice, newest first. Then the version number and the notes.
2. `pominis/dev/test.sh` whole, `pominis/dev/their-tests.sh`, `pominis/dev/walk.sh en` and `zh`. The checks at GitHub are the quick half of it.
3. `git tag -a v0.1.0 -m "Pominis Studio 0.1.0"` and push it. On GitHub: Releases, Draft a new release, that tag, the lines of the changelog. Beside it, as a file, what the Studio is made of: `node pominis/dev/sbom.mjs > sbom.spdx.json`.
4. For people who only want the kit, as a file of that release: `git archive --format=zip --prefix=story-kit/ -o story-kit-0.3.0.zip HEAD:story-kit`, and its sum: `shasum -a 256 story-kit-0.3.0.zip`.

**The app.** `pominis/dev/app.sh mac` (or `win`, `linux`) builds it. For the Mac it is signed and notarized with `POMINIS_SIGN="Name (TEAMID)"` and never given out without. The Windows installer is not signed yet: Windows warns at the first start, and the download page says so. The addresses it is to use are built in (`POMINIS_SITE`, `POMINIS_SERVICE`, `POMINIS_COMMUNITY`, `POMINIS_UPDATES`). What goes to the server, and in which order: [`app/UPDATES.md`](app/UPDATES.md). Whoever offers the app has to name FFmpeg's source beside it ([NOTICE.md](NOTICE.md)).

**A newer OpenFilm** is a change of its own, never part of another: [README.md](README.md#taking-a-newer-openfilm).
