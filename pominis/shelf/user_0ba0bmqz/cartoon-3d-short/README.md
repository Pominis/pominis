# Cartoon 3D short

55-70 s vertical story shorts: flat 2D cartoon characters with ink outlines in a colourful 3D toon world, gliding
cameras and lens blur, narrated, with synthesized sound effects and an original march-style score. Everything is drawn
with three.js inside one OpenFilm page: no AI video generator.

It starts every project from the complete source of "The Bridge That Fell for a Song" (67 s, the 1831 Broughton
bridge), ported from Remotion to OpenFilm from mromidev/claude-animated-shorts (MIT).

## Before the first short
- **Python 3 with numpy and scipy**, for the sound, in the skill's own environment (your system Python stays untouched;
  Homebrew's refuses installs into it). Once, in a terminal:
  - macOS: `python3 -m venv ~/.cartoon-3d-short/venv` then `~/.cartoon-3d-short/venv/bin/python -m pip install numpy scipy`
  - Windows: `py -m venv %USERPROFILE%\.cartoon-3d-short\venv` then `%USERPROFILE%\.cartoon-3d-short\venv\Scripts\python -m pip install numpy scipy`
- **Kenney models (free, CC0)** for the trees, bushes, flowers, market stalls, lanterns, cart, windmill and canoe:
  download the *Nature Kit* and the *Fantasy Town Kit* from kenney.nl and give the two zips to the agent
  (`openfilm cartoon-3d-short kenney <zip> <zip>`). They are kept in `~/.cartoon-3d-short/kenney` for every later project.

## Use
Ask the agent for a cartoon short about a true story. It writes the script for your approval, then the voice (yours
or your voice service), the shots, the sound and the mix, checking frames against the reference as it goes. You
export from Studio.

## Commands
`openfilm cartoon-3d-short new | pages [--write] | sound | kenney <zip|folder>… | check`

## Licences
Code: MIT (LICENSE). three.js: MIT; postprocessing: Zlib (kit/vendor, marked where altered: a subset, reformatted).
`reference/` holds text measurements only: no frames of anyone else's videos are included.
