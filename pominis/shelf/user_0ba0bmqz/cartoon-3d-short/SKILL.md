---
name: cartoon-3d-short
description: "Make a 55-70 s vertical animated story short: flat 2D cartoon characters with ink outlines in a colourful 3D toon world, voice-over, synthesized sound effects and an original score, drawn with three.js in one OpenFilm page. Read it when the person asks for a cartoon short like the bridge video, a history or science story short with cartoon characters in 3D, or names the cartoon short skill."
---

# Cartoon 3D story short

The result: a 9:16 short (1080x1920, 30 fps, 55-70 s) that tells one surprising true story with a physical cause and
effect: bean-headed 2D characters with plum ink outlines, standing as lit cards in a painted 3D town with black ink
lines, saturated skies, lens blur on close shots, gliding cameras, a white flash after the hook, narration from the
first frame to the last word, effects and a march-style score made from code. No AI video generation. The person
posts it on social media.

The kit in this skill's folder is the complete, proven source of one such short, "The Bridge That Fell for a Song".
Every new short starts as a copy of it: `reference/PIPELINE.md` (this folder) is the production manual, with what
each file holds, the beat formula of the script, the look values, the gotchas and the readability traps. Read it
whole before you change the kit.

## What the film must be
- One true story, chosen with the person, facts sourced at the top of `SCRIPT.md`; story, characters and voice are always
  original. `reference/` holds measurements (numbers only) of a style studied from published shorts: use them for the
  look, never to copy anyone's scripts, characters or shots.
- No captions or words on screen. If Studio adds a caption track from the voice's word times, remove that track.
- Every visual reaction lands 0-3 frames before the word it illustrates; no static hold of 4 frames or more.
- Looks like the reference reports: ink widths, colour, depth and camera numbers in `reference/reports/` and
  `reference/PIPELINE.md`. If the person keeps frames of their own style references (a folder they point you to),
  compare beside those too, and never copy them into a project or share them.
- Sound locked to the picture: `sound/timeline.py` mirrors `kit/story.js` exactly; the mix lands near -14 LUFS.

## What OpenFilm gives here
- `openfilm cartoon-3d-short new` copies the kit, the sound scripts and an example `SCRIPT.md` into the project and
  writes `short.html` and `film.html`. `check` says what is missing; `pages --write` rewrites them after `TOTAL`
  changes; `sound` checks the timeline, makes the effects, score and mix, and puts the stems on the timeline;
  `kenney <zip|folder>…` takes the 26 Kenney models out of the free Nature Kit and Fantasy Town Kit downloads.
- The whole short is one page, `short.html` (why: `kit/short.js`). Shots, cuts, crossfades and the flash are in
  `kit/story.js`, not in film.html; film.html holds that one clip and the voice, sfx and music tracks.
- Voice-over from the person's voice service and word times from speech-to-text: `openfilm media get` (see the media
  skill). The narration goes in `assets/voice.*`, its word times in `assets/voice.vtt`.
- `openfilm film look` to see moments; `--loudness=-14 --apply` to set the mix.
- Sound needs Python 3 with numpy and scipy in the skill's own environment, `~/.cartoon-3d-short/venv`: `check` says
  whether it is ready. If it is not, show the person the two setup lines in this skill's README.md and let them run
  them (or run them once they say so); never install into the system's Python.

## Working with the person
- Ask before you build: the topic (or offer three true stories to choose from), the language of the voice, and
  whether they record the voice themselves or want it made with their voice service (which voice).
- Show the script for approval before anything else; once they approve it, make the rest without stopping.
- If the Kenney models are missing, ask them to download the free Nature Kit and Fantasy Town Kit from kenney.nl and
  give you the zips; the short still draws without them, emptier.
- After each stage, look at the moments it changed and say what you saw. At the end, point them to the moments to
  watch, say what you checked against the reference, and tell them to export from Studio.
