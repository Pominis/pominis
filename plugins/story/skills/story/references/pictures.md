# A scene in pictures: `story/pictures/s1.json`

`check` names the scenes that need a plan, with their lines, the seconds each stands, and how many pictures they may have. One file each; a plan costs nothing.

```json
{ "light": "Four in the afternoon in November, already dusk behind the curtains; the standing lamp is on, everything else is brown shadow",
 "pictures": [
  { "id": "1", "prompt": "Wide: @The Father in the door of @The front room, in the upper half, his coat still on, looking across at the piano" },
  { "id": "2", "prompt": "@The Father, chest up, a little right of the middle, in @The front room, looking down at his own hand on the piano" },
  { "id": "3", "prompt": "The same, his eyes have come up", "like": "2" },
  { "id": "4", "prompt": "Close, from above: the hand of @The Father squaring a row of coins on the piano in @The front room" } ],
 "views": [
  { "line": 1, "show": "1" }, { "line": 1, "at": 2.5, "show": "4" },
  { "line": 2, "show": "2" }, { "line": 3, "show": "1", "close": "left" },
  { "line": 4, "show": "3", "dissolve": true }, { "line": 5, "show": "s1.3" } ] }
```

## The plan

- `light`, always: the hour, what one sees through the windows, where the light comes from, and at night what one can still see. It goes with every picture of the scene.
- `pictures` are drawn; `views` say which one stands from which line on. `at`: seconds after the line begins. `close`: a part of it, nearer: `top`, `bottom`, `left`, `right`, `middle` or two of them, or `[left, top, width]` in shares of the picture where the sheet shows the wrong part. `s1.3`: the third picture of scene s1 once more. `like`: from an earlier picture of the scene, same place and framing, say only what is different.
- Another view every 2 to 3 seconds, from few pictures: back to a face, closer, the hand, the one who listens. Who speaks is seen from the first word of the line on, or the one it hits. Never the same size and side twice in a row.
- A line in brackets has one picture, of just that. The last picture waits under the choice and shows what it speaks of: the hand held out, the door handle.
- Where a scene goes on in the same place at the same moment, it begins with the last picture of the one before, `{ "line": 1, "show": "s1.7" }`; else with a new one.
- A picture or a clip of the person's own: `{ "id": "2", "own": "assets/street.mp4" }`, no `prompt`. A clip is silent.

## A scene that is filmed

`check` asks for "a list of its shots" then. Every picture becomes a clip that begins with it, so in place of what is said of views above:

- **One picture is one shot, shown once.** It does not come back, nearer (`close`) or later, and none is taken from another scene. Half a minute has five to eight.
- **A line somebody says is a shot of its own**, from its first word to its last: one sees them say it. With the next line another picture begins.
- One shot goes on through two or three lines nobody says that belong together, eight seconds at most. Draw how it begins and leave room for what happens in it: the lamp still behind the door, the hand not yet at the hairpin.
- The scene begins with a picture of its own, also where the one before has just ended. Only a written page stands still.

Six lines, of which the third and the fifth are said: `"views": [{ "line": 1, "show": "1" }, { "line": 3, "show": "2" }, { "line": 4, "show": "3" }, { "line": 5, "show": "4" }, { "line": 6, "show": "5" }]`

## A prompt

As for any picture: what is seen at that instant and where the camera is, not what it means. No looks, no style, no light: the program adds them.

- `@Name` puts somebody, a thing or a place of the looks into it. Every prompt names its place; who is not to be seen has no @.
- The words and the answers cover the lower part: what matters stands above it.

## Words one has to read

A picture model misspells a letter, a chat, a ticket, a headline. Write it as a web page, `story/pages/letter.html`, and give the picture `"page": "story/pages/letter.html"` in place of `prompt`; `check` draws it, sharp and at no cost. 1080 by 1920 (1920 by 1080 when the story lies wide): the thing large in the upper half, a little turned, light and paper as in the story's style, dark or out of focus behind it, a font like a hand where a hand has written ("Hannotate SC", "Bradley Hand"). At its end `<script>window.film = { frame() {}, width: 1080, height: 1920 };</script>`. Another language has its own: `"pages": { "en": "story/pages/letter.en.html" }`. A few words on a thing go into the prompt as they stand there.

## Something that is tapped

`check` says where one taps something in the last picture of a scene. The things are in it whole and large, in the upper half, well apart, nothing else like them, and `taps` says in shares of the picture where the middle of each is, from the left and from the top, and how wide it is:

```json
  { "id": "4", "prompt": "@The kitchen at night, nobody in it. At the left, large, a third of the frame wide: the coat on its hook, in the light of the hall. At the right, half way up: the drawer, pulled out by a hand's breadth. Between them bare wall" } ],
 "views": [ …, { "line": 7, "show": "4" } ],
 "taps": { "a": [0.28, 0.4, 0.34], "b": [0.72, 0.5, 0.36] }
```

What has to be done in time is a third of the frame wide at least, with nothing beside it. For a person `on` is their name, and the program finds the face. The view has no `close`. Where several scenes lead to the choice, all end on this one picture. `pominis story sheet` shows a white frame where one taps: where it is off, other numbers in `taps`; nothing is drawn for that.
