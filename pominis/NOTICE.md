# Notices and licences

This repository contains three kinds of work: **our own**; **OpenFilm**, which it is built on and which makes up most of its files; and **smaller works by others** in our folders. Everything here may be used commercially. No licence here requires a story made with the Studio to be open source or to credit us. What asks for more is our own Studio: whoever gives out a changed version, or lets others use one over a network, gives its source along ([`LICENSING.md`](../LICENSING.md)).

[`REUSE.toml`](../REUSE.toml) says the same for each file in machine-readable form, and [`LICENSES/`](../LICENSES) has the full licence texts. `node pominis/dev/rights.mjs --table` prints a table, and fails if a file is not covered. In the Studio, see Settings, General, About, Open-source licences.

## OpenFilm
Version 0.6.1 and 12 commits more, https://github.com/openfilm/openfilm, Copyright (c) 2026 OpenFilm contributors, MIT ([its text](../packages/openfilm/LICENSE), [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md)). Where a file of OpenFilm's has lines of ours in it, these are under MIT as well: each file has one licence, and what is good for everybody can go back. Who wrote it, line by line, can be seen in the history of its own repository; ours begins with one commit. What we changed in its files: [`CHANGES.md`](CHANGES.md). "OpenFilm" and its logo are not ours ([`TRADEMARK.md`](../TRADEMARK.md)): this is a changed version under its own name.

The signs of services and of the makers of models in OpenFilm's lists belong to those companies and universities. They stand there to say what one connects to, and mean no agreement with anybody.

## Ours
`pominis/`, `plugins/story`, `plugins/play`, `story-kit/`, `skills/pominis-story`: Copyright 2026 Pominis LLC and the Pominis Studio contributors. The Studio is under the [GNU Affero General Public License, version 3](../LICENSE), with the two additional permissions of [`LICENSING.md`](../LICENSING.md); the story kit, the skill, the example plugin and the sources they are built from are under the [Apache License 2.0](../story-kit/LICENSE). Whoever passes them on takes [`NOTICE`](../NOTICE) along and says in a changed file that it was changed. The texts of the format (`story-kit/FORMAT*.md`), the example stories and the pictures of them (`story-kit/examples`, `pominis/pictures`): CC BY 4.0; say "Pominis".

Pictures and voices of the examples were made with AI, and [the examples' page](../story-kit/examples/README.md) says with which. The faces in `plugins/story/test/pictures` were made with an AI image model, the figures of the stand-in (`dev/stand-in/art`) are drawn by a program. Nobody in any of them is a real person.

## Others, in our folders
| What | Whose, licence | Where, and what we did |
|---|---|---|
| [OpenDirector](https://github.com/ThinkFlowLab/OpenDirector) | (c) 2026 ThinkFlowLab and the OpenDirector contributors, Apache-2.0 | `plugins/story/studio/features/canvas`, `plugins/story/studio/styles`, `plugins/story/studio/i18n/messages.ts`; changed, each file says so |
| [OpenFMV](https://github.com/Sheldon23357/OpenFMV) | (c) 2026 Sheldon23357, MIT | where the rules of the story format, the engine and the walk over every state began (`plugins/story/studio/features/story/core`, `story-kit/`); written anew. Its notice goes along with every player |
| [OpenFMV](https://github.com/Comedian1926/OpenFMV), another project of that name | (c) 2026 OpenFMV contributors, MIT | the lines a dragged option snaps to: `plugins/story/studio/features/story/model/previewSnapping.ts`, shortened |
| [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) | (c) 2020 Shiqi Yu, MIT | `plugins/story/eyes/yunet.onnx` (`face_detection_yunet_2026may.onnx`), unchanged: finds the faces in a picture, on this computer |
| [galforge](https://github.com/lyra-planet/galforge) | (c) 2026 lyra-planet, MIT | commit e8071886: the table of what differs on each way that comes to a place, and the questions a second reader asks there, changed, in `plugins/story/meeting.mjs` |
| [twine-mcp](https://github.com/Unveil-gg/twine-mcp) | (c) 2026 Unveil, MIT | commit fcc0676e: a place shown together with every way that leads up to it, the idea of the sheet in `plugins/story/meeting.mjs` |
| [mediabunny](https://github.com/Vanilagy/mediabunny) 1.62.1 | (c) 2026 Vanilagy and contributors, MPL-2.0 | `pominis/web/draw/mediabunny.min.mjs`, unchanged; its source is at that address. Reads and writes films in the maker's tab |
| [gifenc](https://github.com/mattdesl/gifenc) 1.0.3 | (c) 2017 Matt DesLauriers, MIT | `pominis/web/draw/gifenc.min.mjs`, unchanged |
| [Material Symbols](https://github.com/google/material-design-icons) | Google LLC, Apache-2.0 | the signs of the bar (`pominis/page/home/signs.ts`) and of the player's buttons |
| [Roboto](https://github.com/googlefonts/roboto-classic) 3.015 | (c) 2011 The Roboto Project Authors, OFL-1.1 | `pominis/page/home/font`, the Latin part |
| [Anton](https://github.com/googlefonts/AntonFont) | (c) 2020 The Anton Project Authors, OFL-1.1 | `pominis/page/home/font`, the Latin part |
| [Unbounded](https://github.com/googlefonts/unbounded) | (c) 2022 The Unbounded Project Authors, OFL-1.1 | the name "Pominis" is drawn after it, as outlines without the font: `pominis/page/home/brand.json` |
| Seven works of OpenFilm's community | their makers, each "Copyright (c) 2026" and MIT, the makers' pages at `https://openfilm.dev/@<maker>` | `pominis/shelf`; [what we changed](shelf/README.md): `openfilm/video-remake`, `webgrs/beat-cut`, `jasperliu/motion-kit`, `joshua_kens/multicam-edit`, `ganda/abstract-script-film`, `user_0ba0bmqz/cartoon-3d-short` (Mr omi; with three.js, MIT, and postprocessing, (c) 2015 Raoul van Rüschen, Zlib), `user_2d83781f/code-to-video` (built on [mg-styles-15](https://github.com/Vincentwei1021/mg-styles-15), (c) 2026 Vincentwei1021, MIT) |

## Packages
Every package comes from npm, unchanged, at the version of the lock file: MIT, ISC, Apache-2.0, BSD and the like, a few under MPL-2.0, which speaks of its own files only; `elkjs` may be taken under EPL-2.0 or GPL-3.0. Two have terms of their own, both OpenFilm's choice: `@anthropic-ai/claude-agent-sdk` (Anthropic's terms) and `gsap` (free of charge, not an open licence; its tests draw with it). `p5` (LGPL-2.1) lies in OpenFilm's tests alone.

## The app
What `pominis/dev/app.sh` builds brings programs beside itself, each with its licence in `Resources/runtime`: **FFmpeg** (GPL-3.0: a program of its own that the Studio starts; `runtime/ffmpeg/SOURCE` says where its source is), **Node.js** (MIT and others), Chromium's headless shell (BSD and others), **Electron** (MIT). Whoever offers the app for download has to say so there, with the address of FFmpeg's source. FFmpeg encodes H.264 and H.265 with x264 and x265; no licence here covers patents on these formats.
