# The files, in full

`outline.json` and `story.json` have the same `variables`, `start` and `nodes`. In the outline a scene and an ending say in `what` what happens, and an option and a `timeout` say in `then` what follows; in the story a scene has its `text` and an ending its `summary`. An option about a thing one sees has `"on": "the drawer"` in the outline and `"x": { "on": "the drawer" }` in the story. `check` makes the one of the other. Beside them the story has `credits`, `notes`, which hold what no viewer is told, and, once it was packed, its `storyId`, which stays as it is.

## Nodes

Every node has a `title` of a few words, by which its author finds it. Viewers see those of scenes and endings.

- **scene**: `text` (`what` in the outline) and `next`. Up to 2,000 characters. A new line, written `\n`, for each paragraph and for each speaker, `NAME: line`; a double quote inside the text is written `\"`. Before a colon stands a name, never a sentence.
- **choice**: `prompt` (up to 200 characters; none where the last line of the scene has asked already) and 1 to 6 `options` with `id`, `label` (up to 80) and `to`.
  - With `timer` (whole seconds: 2 to 4 to act, 5 to 20 to decide) also exactly one of: `default`, an option without `if`; or `"timeout": { "to": "s7" }`, when doing nothing is a path of its own. Without `timer` the choice waits for the viewer.
  - An option with `if` is hidden while its condition is false. With `"otherwise": "locked", "lockedText": "…"` it is shown but cannot be taken. `lockedText` says why, in at most 80 characters. On every path at least two options should be open, or one and a `timeout`; one must be.
  - `notice` on an option is shown for a moment after the pick. Seldom: what a pick did is better seen.
- **branch**: the story decides, unseen. The first case that is true wins, otherwise `else`.
- **ending**: `summary` (`what` in the outline), what has happened. `"hidden": true` keeps it secret until it is reached.
  - `remarks`: "you, in their eyes", up to 9 of `{ "by": "NAME", "text": "one sentence", "if": … }`; the first three whose `if` holds stand on the end card.
  - `message`, in the outline: `{ "by": "NAME", "text": "what they write", "replies": [ { "label": "what one can answer", "answer": "what comes back" } ] }`, one to three replies, `answer` may be left out. In the story it is a node of its own, named in the ending's `after`: change its `config` there, and the same words in its `fallback`.
  - `"setback": true` instead: a path that breaks off, no ending; the viewer goes back to the last choice. It has no `remarks`, no `message` and is not `hidden`. Never where a path leads when nobody picks.

`start` and every `next`, `to` and `else` name a node. Ids are short, lower case, never `timeout`: `s1`, `c1`, `b1`, `e1`, options `a`, `b`, `c`.

## Memory

- `variables`, by their ids: `"key": { "type": "bool", "initial": false }`; one of `"type": "enum"` has its `values`, too, one of `"type": "int"` has `min` and `max`.
- `do`, a list on an option, on a scene (when it begins) or in `timeout`: `{ "set": "key", "to": true }`, `{ "add": "trust", "by": -1 }`.
- `if`: `{ "var": "trust", "is": ">=", "value": 2 }` with `==`, `!=`, `<`, `<=`, `>`, `>=`; `{ "picked": "c1.a" }`; `{ "visited": "s3" }`; joined by `{ "all": [ … ] }`, `{ "any": [ … ] }`, `{ "not": … }`.
- `"carry": "in"`: its value comes from the episode before; `"out"`: it is handed to the next one; `"both"`. Only in a story that has more than one episode, where `check` says which there are.
- `picked` is often enough, without a variable. Leave out a variable that nothing asks for.

`aspect` is `9:16`, or `16:9` when they want it wide. Other fields than these are refused.
