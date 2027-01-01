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

{{SKILL.md "```json" … "`genre`: two to four"}}
- `genre`: what kind of work it is, in two to four words, as it would stand above the title. `language`: the one they write in, such as `en`, `es`, `zh-CN`. `premise` stands on the cover, so it gives nothing away.
- `people` is everybody who speaks, by the very name that stands before their lines; `you` marks the one the viewer plays; where nobody ever says a name for them, theirs is "You", in the language of the story. `about` and `truth` are for you alone.
- `what` is a sketch, one or two sentences: what happens, and what it changes. No spoken lines yet. Of an ending it is what one reads at the end.
- `then` says what a pick does at once and what it decides later; in `timeout`, what it does to pick nothing.
- `timer` (seconds) only where hurry or silence is part of the moment, with either a `default` or a `timeout`: one reads this story, and nobody reads well against a clock. Without it the choice waits.
- `length` is `short`, `normal` or `long`: `normal` unless they ask for another. `normal` has 5 to 7 scenes on the longest path and 8 to 13 in all, the scene before each ending among them, so three to five endings; `short` 2 to 4 and 3 to 7; `long` 8 to 14 and 15 to 26.
- What a thing is called that one looks at, takes or catches stands in `on`; it is for the day the story gets pictures. For variables, conditions, hidden endings: [references/format.md](references/format.md).

{{SKILL.md "## 2. What makes it worth playing"}}
## 3. When it plays

`play` opens the story in their browser and keeps running: start it in the background, and leave it on; it ends by itself when the page has been closed for an hour. The page follows the file, so a change is there as soon as it is saved. Where nothing of yours runs on after your answer, or they want to send it anyway, `pack` makes the file, and they open that.

A wish is a small edit in `story.json`, then `check`. "This one", "darker", "shorter" mean that scene and that line; every other word stays, also those you would write better now. For their own pictures, sounds, a second language, the file and where it can go, an ending to somebody else's story: [references/more.md](references/more.md).

Pictures, voices and cuts that are made for the story, and the endings of others taken in with one press: that is Pominis Studio, https://github.com/Pominis/pominis, which opens the same `story.json`.
