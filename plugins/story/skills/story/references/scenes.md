# The scenes, after a yes

On a clear yes run `pominis story agree` and do what it prints: small edits, one scene at a time, in its order. The person reads and plays every scene as soon as it is there.

What is seen, what is said and what is told are three things, and each has its own line:

- **Seen** stands in brackets, `(She puts the letter into her glove.)`, in Chinese `（她把信塞进手套里。）`. It is drawn, never read aloud, and lasts about two seconds: one thing one sees, one line.
- **Said**: `NAME: words`. What can be read in the picture is a line in brackets with its few words, `(On her telephone, from Mom: Text me at Stonebridge.)`, and is not said as well.
- **Told**, without a name and without brackets, is what no picture can show: the time, a sound, what happened before. At most 10 words, or 20 characters, two lines in a scene, never the first one. Most scenes need none.

A scene of about half a minute. The girl has hidden money in the piano, and Rosa knows:

    (The front room. The father stands in the door with his coat on.)
    (He lays the fee on the lid of the piano, coin by coin.)
    The Father: Forty. That is what you said on the telephone.
    Rosa: Forty.
    The Father: On the telephone.
    (He lifts the lid. His finger comes to rest on the A.)
    It is the third time he has asked.
    The Father: And what was wrong with it?
    (Behind him the girl looks at Rosa. She has stopped chewing.)

- Its first line is seen: where this is and what somebody does.
- A new line, written `\n`, for every one of these, and for every speaker: `NAME: words`. Before a colon stands a name of the outline, as it is written there, never a sentence. `people` in `story/story.json` is the list of who speaks: somebody new goes into it first, `{ "name": "The neighbour" }`, or nobody is heard to say the line. A double quote inside the text is written `\"`.
- A scene is written out, as long as you are told: they want different things, something gets in the way, and at its end somebody knows, has or has lost something. The sketch in the outline is not its text.
- What people say and do carries it. Nobody says what somebody feels.
- A line is short enough for one breath and is what a mouth can say: no list, no sign, no abbreviation. How it is said may stand behind the name, two or three words, only where the words alone would be heard wrong: `Rosa (quietly): Forty.`
- Begin in the middle of something, and end on what makes the choice hard. The first words after a pick show what it did.
- The last line prepares the choice. Something to look for: the scene has shown why, and ends on the room, `(The coat hangs on its hook, the drawer is not quite closed.)`. Something to do in time: the thing as it begins, `(The lamp tips.)`. A silence: the question. The scene after a silence, or after being too late, begins with its effect and never says that the viewer was silent or slow.
- Where paths have met, write only what is true and was said on all of them, or part them with a branch. Read each path once from its start to its ending, also the one where nobody picks: who knows what, who has what, who is in the room. Then `check` asks for a second reader of these places: you know too much to see what one path lacks.

**When it is to be filmed** (`"length": "film"` in the outline) every line somebody says is a shot of whoever says it, and is paid for: 20 to 30 in the whole story, three or four in a scene, each at most eight seconds (30 characters, 18 words). Who speaks is in the room and looks at somebody. What needs no words is a line in brackets; those are shots, too, one for two or three that stand together. **Nobody tells**: every line has a name before it or stands in brackets.

Then `pominis story check`, repair what it names, and go on with what it says comes next, the people too; it says when to stop. Only there, in the chat: one or two sentences for somebody about to play, and `[Play it](story/story.json#scene=s1)` in their language, with the first scene's id.

## A story they are building

Some build it with their own hands, and some of it is still empty: `pominis story show` says what lacks. You are a guest in it.

- What stands there stays word for word, also a short or rough line. You add to a scene that has words only when they ask for more of it.
- "Finish it": read every path first, then fill what is empty and lead on what leads nowhere, so that what they have set up pays off. A new scene or ending is one you need, no more. What lies loose on the board (`pominis canvas read`) is their note to it.
- "Pictures for this scene": `pominis story draw s2`, and what it prints.
- One scene, one line, one question: only that.

In the chat: what you have added, by the names of the scenes, and that their own words are as they were.
