# What one hears: `story/sound.json`

Once, for the whole story. All of it comes from a free library, by itself.

```json
{ "music": {
   "lid": { "name": "Under the lid", "find": "uneasy solo piano", "seconds": 60 },
   "road": { "name": "The road", "find": "slow warm strings", "seconds": 60 } },
 "beds": { "parlour": { "name": "The front room", "find": "quiet room tone" } },
 "sounds": {
   "door": { "name": "The front door", "find": "door closing", "seconds": 2 },
   "coins": { "name": "Coins", "find": "coin stack", "seconds": 2 } },
 "scenes": {
  "s1": { "music": "lid", "bed": "parlour" },
  "s2": { "music": "lid", "bed": "parlour", "sounds": [ { "line": 4, "play": "door" } ] },
  "s4": { "music": "silence", "bed": "parlour", "sounds": [ { "line": 2, "play": "coins" }, { "line": 2, "at": 1.2, "play": "coins" } ] } } }
```

- `find`: one to three plain English words, the label an archive would have: `door latch`, `phone buzz`, `hall room tone`. `name` is in the language of the story. `"gain": -6` is quieter, `4` louder.
- **Sounds** are what one sees happen: the door that closes, the cup that is set down. Two or three in a scene, five at most, at the line in which one sees it, `at` seconds after that begins. None for a feeling.
- **A bed** for every place, very quiet, in every scene that plays there. Voices in it only where people would be talking now.
- **Music**: two or three pieces for a story, no words sung. Scenes that follow each other share a piece; change it where the story turns. Every scene names one or `"silence"`, and the moment that matters most is stronger in silence. The scene before an ending has a piece.
- `check` shows up to three it has found for each and takes the first. You cannot hear them: read the names. `pominis story sounds latch --take 2`, or other words, or leave it out.
- The person's own: `"file": "assets/rain.m4a"`, or a name of the library, `"find": "music/slow-rain"`. To have one made: `--take none` and a `prompt`; its price stands on the page.
