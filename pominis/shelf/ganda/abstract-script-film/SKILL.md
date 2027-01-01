---
name: abstract-script-film
description: "Make a weird, abstract, dreamlike film that follows a script, with the visuals drawn in code. Read it when the person gives a script, poem, narration or monologue and wants surreal, psychedelic, experimental or abstract visuals for it. Not for explainers with literal charts, footage edits or beat-synced music videos."
---

# Abstract script film

## The result
A film whose images move with the meaning of the script, set in one coherent strange world, editable shot by shot in Studio.

## What defines it
- Show what a line does (splits, swallows, remembers), not a literal picture of its nouns.
- One material, a palette of 3 or 4 colours and one bent physical law per film.
- Motifs return changed. Each shot turns into the next.
- Strange but legible: every frame has one clear focal point.

Read `references/translation.md` before you plan, `references/families.md` when you choose how a shot is built, and `references/page-rules.md` before you write a page.

## What has to be true
1. Every script line has a visible event within 0.3 s of its key word, listed in `shotplan.md`.
2. At least one motif returns changed, and the ending answers the opening.
3. Neighbouring shots differ in family or camera move.
4. Every page draws the same picture for the same `t` (`openfilm film look` checks it).
5. No more than three bright flashes a second, and any words on screen read on a phone.

## What you have
- The script, plus any voice, music or reference pictures the person adds.
- OpenFilm's `film` skill for `film.html`, pages and looking.
- `templates/shot.html`: working WebGL plumbing for a page. Replace its `scene` code; its look is only a placeholder.
- Word timings: `openfilm media get asr --src <file>` when a service is connected. Otherwise estimate 2.5 words a second, or read the person's own `.vtt`, and say which.

## How to work with the person
Act on a clear request without asking. Defaults: 1080x1920, 30 fps, strangeness 3 of 5, only key words on screen, no stock or generated footage. Ask only if there is no script. Say before using any service that costs money.

1. Write `shotplan.md`.
2. Build the hardest shot first and look at stills of it before the rest.
3. Build one page per shot and cut them together in `film.html`.
4. Look at every transition and key word, then apply the tests in `references/translation.md`. Redo weak shots.
5. Report your assumptions and what you did not check. Render only when asked.
