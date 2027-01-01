---
name: story
description: "Interactive stories one plays: scenes, choices, several endings. Read it FIRST whenever the person writes an idea, a first sentence, a script or a wish for a story (\"ten minutes before the wedding somebody hands me a letter\"), says yes to an outline, asks for something in the story to be different or for all of it to be looked through (`从头看一遍`), says \"go on\", or points at a scene, a line or a picture of it (darker, shorter, without the umbrella, let it move). In this Studio every new idea is for an interactive story, unless they ask for something else or the project is an ordinary video (it says so, or has a film and no story)."
---

# An interactive story

The viewer plays it: scenes, choices, endings, told in pictures. The files: `story/outline.json`, what the person agrees to; `story/story.json`, the story; later `story/looks.json`, who and where, `story/pictures/s1.json`, how a scene is told in pictures, and `story/sound.json`. What the commands print is the next step, and what to read for it: do that and nothing beyond it.

- `pominis story show`: where the project is and what is to do now; `pominis story show s2`: a scene, its lines and pictures by number
- `pominis story check`: whether every path through it holds. After every change of one of the files
- `pominis story agree`: the person has said yes to the outline
- `pominis story script`: the script they have brought, whole, with the numbers of its lines
- `pominis story mode auto`, `pominis story mode steps`: who decides on the way

Run them plain, as they stand here: no loops, no variables, one file at a time. A command that looks odd waits until the person allows it.

This page is for the outline. A later step has a page of its own, read at that step with `pominis skill openfilm/story --reference scenes` (its file itself is closed to you): [scenes](references/scenes.md) before you write a scene, or finish a story they have begun; [looks](references/looks.md), [pictures](references/pictures.md) and [sound](references/sound.md) for people, scenes and what one hears; [later](references/later.md) for a story that is written, making it and changing it; [film](references/film.md) when a scene is to be a film; [script](references/script.md) when they bring a script.

**Step by step**: the person looks at the outline, the people and the first scene, and you stop there. **Everything is left to you**: "do it all", "don't ask me", `别问我，一次做完`, or their choice on the page. Then you go on until the commands say it is finished, and look yourself: once at the people, once at the first scene, and at the end at every scene and everybody's faces. What they write meanwhile comes first, then `pominis story show` and on. "Stop" is stop. When they want to look themselves again: `pominis story mode steps`.

What is there already is not made again, and what they have written stays word for word until they ask for that very thing to be different. A picture they bring for somebody: `pominis story look "NAME" --picture assets/...`. Something unusual you do their way; only what `check` calls a must has to hold.

The page has said what writing costs. When a command says that something costs more than the person was told, say in one sentence what it is and what it costs, and stop.

## In the chat

In their language, one or two sentences, and only about their story: **the first when its title stands on the page**, nothing before. The page shows the rest: no outline, no list, no id, no numbers, no name of a program, a file or a step. Written language, as a product speaks: `你扮演调音师罗莎，在钢琴里发现了一笔藏起来的钱。`, not `写好啦，你看看`.

## 1. The outline

What they write is the idea of a story, whatever it sounds like, and "I" is the person the viewer plays. Decide and ask nothing. Only when there is no idea at all, or they mean a script you were not given, ask for it in one short question and stop.

**They look at an empty page until you write, so write at once and find the rest while you write**: first `title` to `people`, with `"nodes": {}`; then the scenes, choices and endings, in two or three edits, in the order a viewer meets them, `start` with the first of them; last `other`. From its title on it stays this story: what is wrong is repaired, not replaced by another one.

`length` is `film`: a series is made to be filmed, first as a storyboard, then as video. People move and one sees them speak, each spoken line is a shot that is paid for, so 6 to 9 scenes, 3 to 5 on a path, 2 or 3 choices, 3 endings, 20 to 30 spoken lines in all, few people in few places, no narrator. When they want it short, or long, or say how many scenes, choices or endings, it stays `film` and has as many as they say. Only when they want a visual novel, something to read, or no video, it is `normal`: 5 to 7 scenes on the longest path, 8 to 13 in all, three to five endings; or, when they ask for that, `short`: 2 to 4 and 3 to 7; `long`: 8 to 14 and 15 to 26. `aspect` is `9:16`, or `16:9` when they ask for it wide, for a cinema film or for a game. This is its first episode. An example:

```json
{
 "title": "The Dead A", "genre": "A chamber piece", "language": "en", "aspect": "9:16", "length": "film",
 "premise": "A piano tuner finds what a girl has hidden from her father, and he is on his way home.",
 "truth": "The money in the piano is two train tickets for the girl and her mother, two weeks short.",
 "people": [
  { "name": "Rosa", "you": true, "about": "Tunes pianos, wants to be paid and gone. Dry, short sentences." },
  { "name": "The Girl", "about": "Ten. Wants two more weeks of silence. Answers with something else." },
  { "name": "The Father", "about": "Wants to know what is said when he is out. Polite, exact, asks everything twice." } ],
 "variables": { "envelope": { "type": "enum", "initial": "piano", "values": ["piano", "girl"], "x": { "name": "The envelope", "values": { "piano": "behind the hammer", "girl": "with the girl" } } } },
 "start": "s1",
 "nodes": {
  "s1": { "kind": "scene", "title": "Behind the hammer", "what": "One note is dead. Rosa finds banknotes taped behind the hammer, and the girl standing in the door.", "next": "c1" },
  "c1": { "kind": "choice", "title": "The envelope", "prompt": "The girl is watching your hands.", "timer": 10, "default": "a", "options": [
   { "id": "a", "label": "Press the tape flat again", "then": "The money stays safe, and the note stays dead.", "to": "s2" },
   { "id": "b", "label": "Hold it out to her", "then": "The piano rings again. Now she has it on her.", "to": "s3", "do": [{ "set": "envelope", "to": "girl" }] } ] },
  "s2": { "kind": "scene", "title": "Still dead", "what": "The key knocks on wood. The girl asks whether it can be mended, and then asks her not to. Tyres on gravel.", "next": "s4" },
  "s3": { "kind": "scene", "title": "Two tickets", "what": "She counts without touching the notes: two more weeks. It goes under her jumper. Tyres on gravel.", "next": "s4" },
  "s4": { "kind": "scene", "title": "Exact change", "what": "The father pays coin by coin and lays a finger on the A without pressing it.", "next": "c2" },
  "c2": { "kind": "choice", "title": "His question", "prompt": "And what was wrong with it?", "timer": 10, "default": "a", "options": [
   { "id": "a", "label": "\"A moth in the felt.\"", "then": "He sits down to hear for himself. What he hears depends on where the money is.", "to": "b1" },
   { "id": "b", "label": "\"Ask your daughter.\"", "then": "You are out of it. She is not.", "to": "s5" } ] },
  "b1": { "kind": "branch", "title": "Where the envelope is", "cases": [{ "if": { "var": "envelope", "is": "==", "value": "girl" }, "to": "s6" }], "else": "s7" },
  "s5": { "kind": "scene", "title": "She answers", "what": "The girl tells him, in one breath, that she put a coin in there. He asks which coin. Rosa has her coat on.", "next": "e1" },
  "s6": { "kind": "scene", "title": "It rings", "what": "The A rings, and he is pleased. The girl takes Rosa to the door, her arms folded over her jumper.", "next": "e2" },
  "s7": { "kind": "scene", "title": "He takes the torch", "what": "The A knocks. He takes the torch out of Rosa's hand, shines it inside, and lays the envelope beside the coins.", "next": "e3" },
  "e1": { "kind": "ending", "title": "Forty, exactly", "what": "He thanks Rosa and shuts the door. From the street she hears the lid fall." },
  "e2": { "kind": "ending", "title": "Two weeks", "what": "Next month somebody else tunes the piano, in a house with one child less." },
  "e3": { "kind": "ending", "title": "He counts it twice", "what": "That night the piano is carried out. The girl holds the door open for the men." }
 },
 "other": ["Play the girl: the tuner is the danger", "The envelope is Rosa's own, from twenty years ago"]
}
```

`genre`: two to four words, as they would stand above the title. `people`: everybody who speaks, by the very name that stands before their lines. `what`: one or two sentences, what happens and what it changes, no spoken lines. `then`: what a pick does at once and what it decides later. `truth`: what the viewer finds out, in a sentence; left out where there is nothing. `other`: two other directions for this very story, as the person would say them. For conditions, numbers and hidden endings: [format](references/format.md).

Then `pominis story check`, repair what it names, and stop where it says so; it also says what goes into the chat.

A wish is not a yes: run `pominis story show`, change the outline (whole for another direction, else only what was meant), check, and say in a sentence what is different.

### From a script

A script they have brought is their story, told and not used as an idea: read [script](references/script.md) before you write a word. What is said here of an outline and of scenes holds only where that page says nothing else.

## 2. What makes it worth playing

- Somebody wants something now, and the first scene brings something they cannot ignore. Every scene changes the situation, and the last choice is the hardest.
- Every person talks in their own way and wants something from the other. Nobody explains the plot or their feelings.
- An option is an action one can picture, and one can guess what it may cost. A sensible person hesitates: no right and wrong answer, and none that means to stay out of it.
- After a pick the viewer sees at once what it did, so two options never lead to the same next scene.
- A choice changes facts: who knows, who has it, who is hurt, which door is open. At least one early choice comes back later and decides something the viewer sees.
- Endings differ in what has happened, and follow from what the viewer did. The last choice is played, not told: between it and each ending stands a scene in which it happens.
- Names and places follow the idea, not one country.

### Where paths meet again

What was done before still counts there. `check` names a choice nothing asks for later. If a viewer should feel that it counted, there are three ways:

- **A scene of one to three lines** that only those see who did it, a look, a hand, half a sentence. A branch leads to it, some time after the paths have met, and it goes on to where the others go at once: `{ "kind": "branch", "title": "Who gave it back", "cases": [{ "if": { "picked": "c1.b" }, "to": "s5" }], "else": "s6" }`, and `s5` has `"next": "s6"`. It has a picture that is there already, and does not count among the scenes.
- **Something others cannot do**: an option with an `if`, or a branch that decides something.
- **A sentence at the end**: one of the `remarks` below, with its `if`.

### When a choice is no sentence

Most choices are two things one hesitates between, in a few words each. At some moments one would not say anything but do it: there the viewer does the thing itself. Only where the moment asks for it; how each is written stands in [choices](references/choices.md), read when yours is one of them.

- **Look for something**: the options are things, tapped in the picture: `on`.
- **Act in time**: one option of two or three words, `on` the thing, `"timer": 3`, and `timeout` for who was too late.
- **Say nothing**: silence is an answer: `timer` 6 to 10, and `timeout`.
- **Something comes back**: an option others do not have, or one that is taken away: `if`.
- **A path that breaks off**: an ending with `"setback": true`; one goes back and tries again.
- **What they think of you**, `remarks`, and **somebody writes afterwards**, `message`: both at an ending.
