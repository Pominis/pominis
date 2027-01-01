# Page rules

The `film` skill is the authority. These are the points abstract shots most often break.

## The picture depends only on t
- No `requestAnimationFrame`, timers, `Date.now()`, `performance.now()` or `Math.random()`.
- Seed all randomness from an index or a fixed seed.
- Nothing may read the previous frame: no feedback buffers, no accumulated positions or velocities.
- Put the camera and every motion in closed form: a function of `t`.

## WebGL
- Create the context with `preserveDrawingBuffer: true`.
- End `frame(t)` with `gl.readPixels` of one pixel so the capture waits for the graphics chip.
- Check shader compile and link logs and throw them, so a broken shot is loud and not black.
- One page per shot. Keep shared GLSL, palette and seed in a file the pages load.

## Cost
- Studio passes `frame(t, { preview })`. Use fewer march steps when `preview` is true.
- Time one full-size still of the heaviest shot before building the rest.
- If a shot is too slow, lower steps or resolution, or bake it.

## Baking grown patterns
For effects that need history, write a small offline program that steps the simulation and pipes frames to ffmpeg. Save the video in `assets/`, place it as a `<video>` clip, and delete the intermediate frames. Keep the program outside `assets/` so the shot can be remade.

## Cues
A page has no sound. Put each sound in `film.html` at the film second its visual event happens. Key words are timed from the shot plan, converted to the page's own `t`.
