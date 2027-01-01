# Right answers, for a player or a checker of your own

Worked out from the text of the format, never from what a program prints. What stands here is never changed, only added to: that is how a story of version 1 keeps playing.

## Ask your program all of it

```sh
node fixtures/run.mjs python3 my-player.py          # your program and its arguments, in any language
```

It starts your program once, writes one question a line into it, as JSON, and reads one answer a line:

| Question | Answer |
|---|---|
| `{ "ask": "play", "story", "seconds", "pictures", "moving", "stays", "sounds", "voices", "handed", "known", "language", "auto", "input" }` | `{ "events", "shows", "reads", "music", "sounds", "moves", "remarks", "under" }`: what came of the inputs until the ending, or until a minute after the last of them |
| `{ "ask": "lines", "language", "text", "people" }`, without `people` where the story does not say who speaks | `{ "lines": [[who, words]], "unknown": [name] }` |
| `{ "ask": "language of story", "languages", "reads" }` · `{ "ask": "language of text", "text", "default", "language" }` · `{ "ask": "language of captions", "has", "default", "chosen" }` | `{ "gets" }` |
| `{ "ask": "check", "story", "published", "bytes", "limit", "seconds" }` | `{ "findings": [[code, place]], "weighs" }` |

The fields are those of the files below, with the same meaning. What your program does not do, it leaves out: a player without pictures answers `events` alone, a player that checks nothing answers `{}` to `check`. Then it says how you stand:

```
must how a story runs (sections 3 to 5)                  87 right    0 wrong    0 not done
must who speaks, which language (sections 2 and 3)       62 right    0 wrong    0 not done
may  going back, another day (section 4)                 29 right    0 wrong    0 not done
may  checking (section 7)                                 0 right    0 wrong  242 not done

It plays Interactive Story, version 1.
```

That last line, and the exit code 0, come when nothing is wrong and nothing is missing of “must”: `events`, `lines` and `gets`. Whoever has it may say of their player that it **plays Interactive Story, version 1**. Two that do: [`../test/program.mjs`](../test/program.mjs) around our own engine, and [`../examples/another-player`](../examples/another-player), in Python, written from the text.

What no program can ask: whether pictures, sounds and words are really seen and heard, and what section 8 says of names, of AI and of buttons. Look at that yourself, with [`../examples/harbour`](../examples/harbour), which has every kind of choice, and with `languages.json`.

## The files

| File | What | How to use it |
|---|---|---|
| `cases.json` | 100 small stories: what a checker finds, whether their choices matter, and what a player does with inputs in time | Lay `story` over the head `{ "format": "interactive-story", "formatVersion": 1, "episode": { "title": "T", "aspect": "9:16" }, "languages": { "default": "en" } }`. `findings` are `[code, place]`, in order; `weighs`, where it stands, is what `choices` says (section 7), with `seconds` as the lengths of the clips. For each of `plays`, feed `input` at its times and compare `events`, and `shows`, `reads`, `music`, `sounds`, `moves` where they are given; a tenth of a second does not matter |
| `stories.json` | 2 whole ones, the second the next episode of the first | the same |
| `shape.json` | one story, and 141 changes to it (JSON Patch) with what is wrong after each | apply `changes` to `story`, check, compare `findings`; `"schema": true`: the JSON Schema alone refuses it, too |
| `speakers.json` | 22 texts in 14 languages, with who says each line, once for a story that says who speaks (`people`) and once for one that leaves it to a guess, and whom a checker asks about | read `text` in a story whose default language is `language`, compare the lines with `lines` and the names of the `speaker_unknown` findings with `unknown` |
| `readers.json` | which language somebody gets: of a story, of one text in it, and of captions | `reads` is what the viewer reads, the best first; compare with `gets` |
| `older.json` | five parts of files our Studio wrote before 24 December 2026, as they were (`was`) and as they are written today (`is`) | only for a player that wants to play those files as they were meant |
| `languages.json` | one small story in 13 languages, for the eye: names without capitals, text from the right, rows without blanks between words | `node kit.mjs play fixtures/languages.json`, then `&lang=ar`, `th`, `ja` … behind the address |

`about` at the top of each file explains every field. [`../test/kit.test.mjs`](../test/kit.test.mjs) runs all of them in a second and a half, [`../test/clock.mjs`](../test/clock.mjs) is the clock it uses.
