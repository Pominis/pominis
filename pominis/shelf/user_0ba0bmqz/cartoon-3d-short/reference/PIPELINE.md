# Cartoon 3D short: the production manual

The kit is the complete source of one finished short, "The Bridge That Fell for a Song" (67.5 s, 1831 Broughton bridge,
74 soldiers marching in step). A new short starts from it: the look lives in the kit's values, the story lives in
`kit/story.js`, the town layout in `kit/build.js` and the cast's roles in `kit/cast.js`.

## Files of a project

| File | What it holds |
|---|---|
| `SCRIPT.md` | facts with their sources at the top, then the voice-over script |
| `film.html` | the short (one page clip, `short.html`) and the sound: `voice`, `sfx`, `music` tracks |
| `short.html` | the page: loads `kit/short.js`. Never split it into one page per shot (`kit/short.js` says why) |
| `kit/story.js` | the timeline: `SHOTS` (id, a/b frames, light day/golden, crowd mode, `tau` story time), `XFADE` crossfades at place/time changes, `FLASH_AT` the white flash after the hook, `CAMS` per-shot camera keys `{f, dur?, cut?, s: f => {pos, look, fov, roll}}`, `KICKS` impact flip-shakes, `DOF`/`dofAt` lens blur per beat, `FOREGROUND` near framing props, story physics |
| `kit/lights.js` | `LIGHTS` and the `LOOK` sky/river/cloud palette per light |
| `kit/shade.js` | two-tone shading and `untone()` |
| `kit/build.js` | town, houses and Kenney props, recoloured, with sight-line culling of anything blocking a camera |
| `kit/paint.js` | HD Canvas2D painted textures, seams painted in as dark tints |
| `kit/world.js` | sky shader, fog = horizon colour, river, per-frame posing, sun frozen per shot and camera-relative |
| `kit/toon.js` | the Canvas2D `Pen` drawing API: 600x1000 design canvas, soles at y = 975, bean heads, stick limbs, plum variable-width outline, face library |
| `kit/cast.js` | camera-facing billboards, crowds, effect cards, blinks, walk cycles; all billboards on the `NOINK` layer |
| `kit/cardshade.js` | cards lit by the scene light, no emissive |
| `kit/ink.js`, `kit/lensblur.js`, `kit/grade.js` | the outline pass, the thin-lens blur, the colour grade |
| `kit/short.js` | the page runtime: post chain, crossfades, flash (rarely changed) |
| `kit/vendor/` | three.js r170, postprocessing 6.39, GLTFLoader (leave as they are) |
| `kit/kenney/` | the Kenney CC0 models (`openfilm cartoon-3d-short kenney` fills it) |
| `sound/timeline.py` | the picture timeline mirrored for the sound: shots, crossfades, flash, every event time |
| `sound/sfx.py`, `sfx_gen.py` | the event table and the synthesized effects |
| `sound/music.py`, `instruments.py` | the original score |
| `sound/mix.py`, `dsp.py`, `words.py` | the mix: voice gain only, score ducked under the voice (keyed from the word times), SFX, loudness |

## Pipeline
1. **Topic and facts.** One surprising true story with a physical cause and effect (it must be visual), plus a simple
   everyday analogy that explains it. Facts with their source at the top of `SCRIPT.md`.
2. **Script** (~3.7 words/s, 55-70 s). Beat formula from the bridge short (`SCRIPT.md` of a new project is its script):
   - **Hook:** the absurd fact in one line ("Seventy-four soldiers knocked down an iron bridge just by walking across it.").
   - **Setting:** year, place, pride.
   - **Action:** escalation over three or four beats, each a little bigger.
   - **Snap:** the moment it breaks.
   - **Deadpan double line:** "Luckily ... / Unluckily ...".
   - **Explanation:** one physics idea through an everyday analogy (the kid on a swing), often after "You see,".
   - **Consequence:** the rule it created.
   - **Callback twist:** the ending, on the last word.
   - Jokes are researched real facts. Never describe in words what the viewer already sees.
3. **Voice.** The narration as one file, `assets/voice.wav` (or `.mp3`/`.m4a`), starting at film second 0, one steady
   tone. Then its word times as `assets/voice.vtt` (OpenFilm's speech-to-text writes a timestamp tag before each word).
   Hand-check the times of the words the picture reacts to: everything is timed to them.
4. **Shot plan** in `kit/story.js`: `SHOTS`, `XFADE`, `FLASH_AT`, `CAMS`, `KICKS`, `DOF`, `FOREGROUND`, and `TOTAL` =
   the voice's length in frames (30 fps). Every visual reaction lands 0-3 frames before its word.
5. **World** (`lights.js`, `shade.js`, `build.js`, `paint.js`, `world.js`).
6. **Characters** (`toon.js`, `cast.js`, `cardshade.js`).
7. **Post** (`short.js` + `ink.js` + `lensblur.js` + `grade.js`): ink → lens pre → lens main → bloom → NEUTRAL tone
   map → grade, MSAA 4. Every pixel parameter scales with output height / 1920.
8. **Sound.** Lock the picture's timing first: any later timing change means making the sound again. Mirror the shots
   in `sound/timeline.py` (the `sound` command refuses to mix while it differs from `kit/story.js`), write the event
   table in `sfx.py` and the score's sections in `music.py`, then `openfilm cartoon-3d-short sound`: stems in
   `assets/sound/`, `sound/mix.wav` as a reference bounce, `sound/cues.md` the event list and loudness report.
   Standard mix: music +3 dB, SFX -6 dB, voice unchanged. Then `openfilm film look --loudness=-14 --apply`.
9. **Look checks.** `openfilm film look <seconds>…`; the numbers in `reference/reports/` are the targets (and, if the
   person keeps frames of their own style references, side-by-sides against those). Test switches: `short.html?ink=0&lens=0&bloom=0&grade=0&grain=1`.
10. **Deliver.** The person exports from Studio (1080x1920; a 2K export, 1440x2560, scales every pixel parameter).

## Final look values (bridge after 4 verifier rounds; all in the kit)
Scores at the end: colour day 7, golden 5-6, lighting 5-6, ink 6, textures 5-6, characters 7, depth 6-7, composition 6-7.
- **Light presets** (`lights.js`, sun camera-relative and frozen per shot):
  - day: az 75 / el 48, lit [1.58,1.5,1.33], shade [.30,.29,.36], lift [.05,.06,.11] (cool tint ONLY in shade), sky
    top #3e7fd2 → horizon #b8d0ec, fog = horizon, 25→300 m, uSat 1.08, ~15 % blue haze past 60 m.
  - golden: az 6 / el 7 (backlit low sun), key toward #FFB36B ×1.5, violet-blue shade (facade ≈ #444380), sky
    #ffc47c → #8a6f8a, peach fog only past 50 m, sun disc #ffcf9e + bloom, contact blobs + real card shadows.
- **Albedos** (`paint.js`/`build.js`): muted brick / cream / ochre / terracotta houses with plinth, cornice, sills,
  hoods, door step, chimney + pot, heights 7 / 8.4 / 9.8 m; warm grey/beige stone (saturation −35 % from "storybook");
  ochre wood deck C* ~51-58 with near-black seams; iron dark and desaturated. Never lemon, never lavender lit faces.
- **Ink** (`ink.js`): #030303, 5.1 px near (6 m) → 3.3 px far (90 m) at 1080x1920, creases ×0.8 from 35°, depth
  jumps from 1 %, fog tint 0.3 only far; character cards on layer `NOINK` (they carry their own plum ink).
- **Lens** (`lensblur.js` + `dofAt` in story.js): cInf px at 1080: hook/river CU 15-16, close-ups 12-14, MS 10-12,
  park 7, golden sway 5, wides/aerials 0. Focus on the eyes of the front row.
- **Post** (`short.js`): bloom thr 1.0, int .5, 6 levels, radius .6; film grain exists but is OFF (the reference has
  none, and it quadruples the file size and turns to mush on YouTube).
- **Characters** (`toon.js`/`cast.js`/`cardshade.js`): bean heads h/w .94, plum ink #241726, eyes .26 W apart, no
  blush, 14 expressions; adults 3.5 head-heights; walk bob 5 %, lean 1-7°, planted 0.8 m stride; blinks 0.5-2.3 s;
  tight contact shadow ~.5 under the feet + sun-direction tail by day; golden rim inner only.
- **Camera** (`story.js`): cuts on big jumps, smootherstep glides 18-40 f, every hold creeps (no static hold ≥ 4 f),
  flip kicks decaying over 7 f on impacts, 4-4.6° rolls, foreground props (`FOREGROUND`) in ~1/3 of shots.

## Look targets (measured from the reference; see reference/reports/)
- **Ink:** world lines about 3 px at 1080 wide, near-black #0b0a0c, nearly constant with distance; silhouettes, depth
  jumps and normal creases only; no line on wall/floor joins or the horizon; character cards never outlined by the
  world ink. Character ink dark plum #201628-#2f1d28, thicker on the bottom/shadow side.
- **Colour:** day median luma ~.57, non-ink p5 ~.23 (no crushed blacks), lit chroma C* p90 ~55, day sky top ~#5e93d9,
  horizon 1.28x brighter. Golden: peach horizon #ffd08a, violet-blue shadows (never brown), backlit sun.
- **Depth:** DOF on about 1/3 of screen time (CU, MS, inserts), cInf 10-16 px at 1080, focus on the eyes; establishing
  and wide shots sharp. Fog = horizon colour, 25→420 m day, 20→360 m golden. Bloom only on HDR emissives.
- **Camera:** hard cuts on big jumps, everything else a smootherstep glide of 18-40 f, peak ≤ 25 px/f at 720p; every
  hold pushes in 0.15-0.35 %/f, 0.6 %/f on punch words; rolls 4-5°; no hand-held float; impact shakes flip sign every
  frame and decay over 7 f.
- **Characters:** ~3.5 head-heights tall, legs 1.4 HH, stick limbs ~0.055 of head width, ink-dot hands, bean head
  (h/w ~0.93, narrower chin, pointier crown), no blush or eye highlights, faces at brightness ~.93, walk bob 3-7 %,
  lean 1-7°, planted feet, blinks every 0.5-2.3 s lasting 4 f.

## Look-match loop (for any "make it look like X" pass)
1. **Measure the reference first:** numbers, not adjectives, per topic (motion, depth, textures, characters, lighting,
   outlines, grade), as `reference/reports/` does. The reports are the source of truth after that.
2. **Change one area at a time,** by its owner files: camera (story.js), world (world, lights, shade, grade),
   materials (paint, build), characters (toon, cast, cardshade), post (ink, short, lensblur).
3. **Look** at the same moments before and after (`openfilm film look`), beside reference frames.
4. **Score** each area out of 10 (colour day / golden, lighting, ink, textures, characters, depth, composition) with a
   numbered fix list by second; fix by owner; repeat. Contracts between owners are exported constants (`NOINK` from
   ink.js, `dofAt`/`FOREGROUND` from story.js, `LIGHTS`/`LOOK` from lights.js): changing one means checking every reader.

## Gotchas
- Kenney nature-kit materials are teal: recolour them by material name in build.js.
- Cameras end up inside houses: the sight-line culler in build.js/world.js removes anything blocking any camera ray.
- Ink in the same pass as the DOF gets overwritten: ink stays its own pass before the blur.
- Pixel-sized post parameters must scale with resolution (they do: keep it so for anything new).
- `world.update(id, f)` must stay a pure function of the shot and frame: OpenFilm checks that the same t draws the same
  picture in shuffled orders, and one world draws every shot (and both shots of a crossfade).
- The page is heavy (the whole town with HD textures, ~1.4 GB): one `short.html` clip in film.html. Splitting it in
  Studio opens another copy of the world per piece; change shots in story.js instead.
- A first frame takes a few seconds while shaders compile; later ones are fast on a GPU.

## Readability traps (check every new prop and shot)
- A swing drawn as one rope that disappears behind the kid reads as a HANGING: always two ropes to a wide plank with the
  kid between them (`swingKid` in toon.js), and a frame whose legs clear the arc (A-frame at each end).
- Props closer than ~2 m to a lens become huge cut-off blobs at the frame edge: when a camera moves, re-check every prop
  near its new position.
- A foreground bush cut by the frame edge reads as a "green ball": a foreground prop must be recognisable or gone.
- Flags: red + yellow star/diamond reads as Vietnam's. Use a period-correct flag (St George's cross for England 1831).
- Painted signs lit by a side sun go grey-blue and unreadable: give the sign face an unlit material.
- Golden rim light as an offset outer copy turns every hat into a picture frame: inner rim only, head/torso only.
- Railings at chest height through characters: put the lens ~2.5 m up so rails cross legs, not torsos.
- Flat holds read as freezes (frozen span ≥ 12 f): every hold needs a creeping push-in.
