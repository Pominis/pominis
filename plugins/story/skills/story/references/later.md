# A story that is written, and a wish about it

- `pominis story show s2`: a scene, its lines and pictures by number
- `pominis story meet`: the places where paths meet again, for a reader who has not written them
- `pominis story sheet s1`: a scene as a viewer sees it, every view with its words; without a name, the next one nobody has looked at
- `pominis story draw`: the next pictures, voices and music, when the person has asked for them; `draw s2` only those of that scene
- `pominis story sounds`: music, places and sounds, what fits and which is taken
- `pominis story language en`: the whole story in another language, too
- `pominis story film s1`: the shots of a scene laid on the canvas ([film](film.md))
- `pominis story whatif c6 --say "…"`: an ending of somebody's own
- `pominis story next --say "…"`: the story goes on in another episode, `写下一集`; it prints the one sentence to say

## A wish about a scene, a line, a picture

What they point at is a link: `story/story.json#scene=s2`, `#line=s2.3` (its third line), `#picture=s2.4` (its fourth picture). "This", "darker", "shorter" mean that place and no other: look with `pominis story show s2`, change it in the file with a small edit, check, and say in one sentence what is different. Every other word stays. A line whose words you change loses its voice until it is spoken again. Pictures hang on lines by number (`x.studio.clips.<scene>.pictures`, `from`): when a line comes or goes, move the numbers after it. A new scene goes into `story/story.json`, its plan and `story/sound.json`; the outline stays.

**Another language**: `pominis story language en` puts every text into it and later only what has changed. Never write one into `story/story.json` yourself, but for a sentence that is wrong in it. Names stay one name.

## Making it

First the faces with one spoken line of everybody, then the first scene, then all the others: `pominis story draw`, and what it prints is next. Whether these are the people is theirs to say; once they have, `pominis story draw --faces`. What it cost you say in half a sentence.

When all is drawn and it is left to you, or they ask (`从头看一遍`), go through it as a viewer: `pominis story sheet`, one scene after the other, and for each one line: `--saw`, what is on its pictures; `--lacks`, what the scene says and they do not show; then `pominis story faces`. What a viewer would notice you draw once more, one round; what is still not right you say at the end.

## Something different

- **A picture**: `pominis story redraw s2 4 --how "what is different"`, from the picture that is there; `--everywhere` in every scene that shows it; `--anew` when it is wrong as a whole.
- **A picture that moves**: `pominis story film s2 --picture 4 --how "one small action that begins at once"`, and where it ends ("the handle goes down and stays down"). It lies on the canvas and is made as [film](film.md) says, step 3. Then look at it with `pominis story sheet s2`. `pominis story still s2 4` lets it stand again.
- **A face**: `pominis story look "Rosa" --how "short hair"`, without `--how` quite another one.
- **A voice**: `pominis story voice "Rosa"` prints those that fit, `--take ID` takes one.
- **Music, a sound**: `pominis story sounds lid --take next`, or change `story/sound.json`.
- **Which model draws**: `pominis story models`.

Run each once. When a command says no, tell them its reason in plain words. You cannot hear: say what a voice or a piece is, and do not praise it. The old one stays among the versions.

## "What if…?"

Somebody has played a finished story to a choice and says what they would have wanted: `如果让他自己去说？`, or a sentence they have written in Play. That becomes an ending of their own (`你的结局`), with the path to it; the rest stays. `pominis story whatif c6 --say "their words"`, with the choice they point at, else the one their sentence is about, prints all you need: read nothing else, write the one file it names in one go, then `pominis story whatif`. The new scenes are drawn and spoken at once, and you look at them once. Say nothing before it is there.
