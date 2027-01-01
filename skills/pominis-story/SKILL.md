---
name: pominis-story
description: "Writes stories people play in the browser: scenes, choices, several endings, in words, in any language, checked so that nobody gets stuck, as one file to send. Use it when somebody asks for an interactive story, interactive fiction, a choose-your-own-adventure, a text adventure or a story game (互动故事, 互动小说, 文字冒险, 多结局), wants \"a story about …\" that one can play, wants such a story changed, checked, packed or illustrated with their own pictures, or wants to write an ending of their own to somebody else's."
license: Apache-2.0
compatibility: Node.js 22 or newer. No network, no key, no installation.
---

# An interactive story

A person says one sentence and gets a story they can play in the browser: scenes, choices, endings, told in words, in the language they write in. Everything is done with one program, `scripts/kit.mjs` in this skill's folder. It needs only Node, and each answer says the next step, with the line to run:

    node <this skill's folder>/scripts/kit.mjs check <story folder>

So: make a folder named after the story, write `outline.json` into it as this page says, run `check`, and do what it prints, until the story plays. It names the page for the next step, `references/scenes.md`: read it there and not before.

Begin at once. Until it plays ask nothing, show no outline and wait for no yes: the first thing they get is a story they can play, and all of it can be changed then. Only when there is no idea at all, ask for one in one short question. A script or a chapter they bring is told and not used as an idea: its people, its order, its words and its ending stay, a choice stands where somebody in it could have done otherwise, and only what follows from that is yours.

In the chat, when it plays: who they are in it, in one or two sentences that make them want to begin and give nothing away; the address; that you change whatever they like, and make it one file for their friends. No list of scenes, no word about how it was made.

## 1. The outline

What they write is the idea of a story, whatever it sounds like: "I" is the person the viewer plays, and nothing in it is happening to them. Keep the kind they have asked for, from the title to the last line: a funny story makes one laugh, one for children is told so that a child follows it and wants to know what comes next, in a crime story one can find out.

This is an outline as it stands at the end. Its story is one of many; learn the form from it, and not the tone:

```json
{
 "title": "The Dead A", "genre": "A chamber piece", "language": "en", "aspect": "9:16", "length": "short",
 "premise": "A piano tuner finds what a girl has hidden from her father, and he is on his way home.",
 "truth": "The money in the piano is two train tickets for the girl and her mother, two weeks short.",
 "people": [
  { "name": "Rosa", "you": true, "about": "Tunes pianos, wants to be paid and gone. Dry, short sentences." },
  { "name": "The Girl", "about": "Ten. Wants two more weeks of silence. Answers with something else." },
  { "name": "The Father", "about": "Wants to know what is said when he is out. Polite, exact, asks everything twice." } ],
 "variables": { "envelope": { "type": "enum", "initial": "piano", "values": ["piano", "girl"] } },
 "start": "s1",
 "nodes": {
  "s1": { "kind": "scene", "title": "Behind the hammer", "what": "One note is dead. Rosa finds banknotes taped behind the hammer, and the girl standing in the door.", "next": "c1" },
  "c1": { "kind": "choice", "title": "The envelope", "prompt": "The girl is watching your hands.", "options": [
   { "id": "a", "label": "Press the tape flat again", "then": "The money stays safe, and the note stays dead.", "to": "s2" },
   { "id": "b", "label": "Hold it out to her", "then": "The piano rings again. Now she has it on her.", "to": "s3", "do": [{ "set": "envelope", "to": "girl" }] } ] },
  "s2": { "kind": "scene", "title": "Still dead", "what": "The key knocks on wood. The girl asks whether it can be mended, and then asks her not to. Tyres on gravel.", "next": "s4" },
  "s3": { "kind": "scene", "title": "Two tickets", "what": "She counts without touching the notes: two more weeks. It goes under her jumper. Tyres on gravel.", "next": "s4" },
  "s4": { "kind": "scene", "title": "Exact change", "what": "The father pays coin by coin and lays a finger on the A without pressing it.", "next": "c2" },
  "c2": { "kind": "choice", "title": "His question", "prompt": "And what was wrong with it?", "options": [
   { "id": "a", "label": "\"A moth in the felt.\"", "then": "He sits down to hear for himself. What he hears depends on where the money is.", "to": "b1" },
   { "id": "b", "label": "\"Ask your daughter.\"", "then": "You are out of it. She is not.", "to": "s5" } ] },
  "b1": { "kind": "branch", "title": "Where the envelope is", "cases": [{ "if": { "var": "envelope", "is": "==", "value": "girl" }, "to": "s6" }], "else": "s7" },
  "s5": { "kind": "scene", "title": "She answers", "what": "The girl tells him, in one breath, that she put a coin in there. He asks which coin. Rosa has her coat on.", "next": "e1" },
  "s6": { "kind": "scene", "title": "It rings", "what": "The A rings, and he is pleased. The girl takes Rosa to the door, her arms folded over her jumper.", "next": "e2" },
  "s7": { "kind": "scene", "title": "He takes the torch", "what": "The A knocks. He takes the torch out of Rosa's hand, shines it inside, and lays the envelope beside the coins.", "next": "e3" },
  "e1": { "kind": "ending", "title": "Forty, exactly", "what": "He thanks Rosa and shuts the door. From the street she hears the lid fall." },
  "e2": { "kind": "ending", "title": "Two weeks", "what": "Next month somebody else tunes the piano, in a house with one child less." },
  "e3": { "kind": "ending", "title": "He counts it twice", "what": "That night the piano is carried out. The girl holds the door open for the men." }
 }
}
```

- `genre`: what kind of work it is, in two to four words, as it would stand above the title. `language`: the one they write in, such as `en`, `es`, `zh-CN`. `premise` stands on the cover, so it gives nothing away.
- `people` is everybody who speaks, by the very name that stands before their lines; `you` marks the one the viewer plays; where nobody ever says a name for them, theirs is "You", in the language of the story. `about` and `truth` are for you alone.
- `what` is a sketch, one or two sentences: what happens, and what it changes. No spoken lines yet. Of an ending it is what one reads at the end.
- `then` says what a pick does at once and what it decides later; in `timeout`, what it does to pick nothing.
- `timer` (seconds) only where hurry or silence is part of the moment, with either a `default` or a `timeout`: one reads this story, and nobody reads well against a clock. Without it the choice waits.
- `length` is `short`, `normal` or `long`: `normal` unless they ask for another. `normal` has 5 to 7 scenes on the longest path and 8 to 13 in all, the scene before each ending among them, so three to five endings; `short` 2 to 4 and 3 to 7; `long` 8 to 14 and 15 to 26.
- What a thing is called that one looks at, takes or catches stands in `on`; it is for the day the story gets pictures. For variables, conditions, hidden endings: [references/format.md](references/format.md).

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

- **A scene of one to three lines** that only those see who did it, a look, a hand, half a sentence. A branch leads to it, some time after the paths have met, and it goes on to where the others go at once: `{ "kind": "branch", "title": "Who gave it back", "cases": [{ "if": { "picked": "c1.b" }, "to": "s5" }], "else": "s6" }`, and `s5` has `"next": "s6"`. It does not count among the scenes.
- **Something others cannot do**: an option with an `if`, or a branch that decides something.
- **A sentence at the end**: one of the `remarks` below, with its `if`.

### When a choice is no sentence

Most choices are two things one hesitates between, in a few words each. At some moments one would not say anything but do it: there the viewer does the thing itself. Only where the moment asks for it; how each is written stands in [choices](references/choices.md), read when yours is one of them.

- **Look for something**: the options are things: `on`.
- **Act in time**: one option of two or three words, `on` the thing, `"timer": 3`, and `timeout` for who was too late.
- **Say nothing**: silence is an answer: `timer` 6 to 10, and `timeout`.
- **Something comes back**: an option others do not have, or one that is taken away: `if`.
- **A path that breaks off**: an ending with `"setback": true`; one goes back and tries again.
- **What they think of you**, `remarks`, and **somebody writes afterwards**, `message`: both at an ending.

## 3. When it plays

`play` opens the story in their browser and keeps running: start it in the background, and leave it on; it ends by itself when the page has been closed for an hour. The page follows the file, so a change is there as soon as it is saved. Where nothing of yours runs on after your answer, or they want to send it anyway, `pack` makes the file, and they open that.

A wish is a small edit in `story.json`, then `check`. "This one", "darker", "shorter" mean that scene and that line; every other word stays, also those you would write better now. For their own pictures, sounds, a second language, the file and where it can go, an ending to somebody else's story: [references/more.md](references/more.md).

Pictures, voices and cuts that are made for the story, and the endings of others taken in with one press: that is Pominis Studio, https://github.com/Pominis/pominis, which opens the same `story.json`.
