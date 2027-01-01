# Who and where: `story/looks.json`

It holds for the whole story. Everybody is drawn from it once, and the person says whether these are the people before any scene is drawn.

```json
{ "style": "Quiet realism, shallow depth, 35 mm grain, muted colours.",
 "looks": [
  { "name": "Rosa", "kind": "person", "look": "A piano tuner of about forty, chestnut bob, mustard work coat with a torn pocket, tired dry eyes.",
    "voice": { "sex": "f", "age": "middle", "how": "low, dry, tired, short sentences" } },
  { "name": "The front room", "kind": "place", "look": "A narrow parlour, an old upright piano, one window with half drawn curtains, a standing lamp." },
  { "name": "The Mother", "kind": "voice", "voice": { "sex": "f", "age": "young", "how": "warm, hurried, on the telephone" } } ],
 "narrator": { "sex": "m", "age": "old", "how": "close, calm, plain" } }
```

- **Names** as in the outline. `kind`: `person`, `place`, `thing` (one that matters and comes back), `voice` (only heard). Everybody of the outline, and the few places and things one sees again.
- **`look`**, in the language of the story, is what a painter needs and one can see: age, build, face, hair, one outfit for the whole story. Of a thing: how many, open or folded, the few words on it. Of a place with a window: what is behind the glass at the hour of the story, and how high up ("night, lit windows across, fourteenth floor"). Two people are told apart at a glance, also from behind.
- **`style`** is one line on lens, texture and colour for every picture. No place, hour, weather or light: that is each scene's own `light`.
- **`voice`**, for everybody who speaks: `sex` f or m, `age` child, young, middle or old, `how` a few plain English words about the sound. Two who talk to each other sound different. `narrator` the same, only where somebody tells what nobody says.
- **Somebody who changes**, when a night, a year or a wound leaves traces one sees, has a second look, without a voice: `{ "name": "Rosa in black", "of": "Rosa", "kind": "person", "look": "The same Rosa three years on: hair grey at the temples and pinned up, black wool coat, a scar through the left eyebrow." }`. The plan of a scene that plays then says once `"as": { "Rosa": "Rosa in black" }`, and `@Rosa` stays `@Rosa` in its prompts. A scene that several paths lead to shows no trace that only one of them has left. Not for a mood, wet hair or a coat taken off: a prompt says that.
