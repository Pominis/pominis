# When a choice is no sentence

How each kind is written in `story/outline.json`. A story has the ones its moments ask for, or none.

- **Look for something.** One is alone with things for a moment and has a reason to look. The options are the things, and they are tapped in the picture: `on` says what, `label` what the hand does with it, short and whole ("Open the drawer", not "Open it"): the story is played as text, too, before there is a picture. Each thing knows something the others do not, and `then` says what.

      { "kind": "choice", "title": "Sugar", "prompt": "She has gone for sugar.", "options": [
       { "id": "a", "label": "Feel in the coat", "on": "the coat", "then": "A pay slip from a harbour that has been closed since March. He will ask you what you know of it.", "to": "s3" },
       { "id": "b", "label": "Open the drawer", "on": "the drawer", "then": "Two passports with one face. Whose coat that is, you will only learn when he puts it on.", "to": "s4" } ] }

- **Act in time.** Something falls, shuts, drives off. One option of two or three words, `on` the thing, `"timer": 3`, no question; and `timeout` for who was too late, which is as good a scene, with something in it that the quick one never sees. The scene before has shown what is about to happen.

      { "kind": "choice", "title": "The lamp", "timer": 3, "options": [
       { "id": "a", "label": "Catch it", "on": "the lamp", "then": "He sleeps on. You have the lamp in both hands and no hand for the door.", "to": "s5" } ],
       "timeout": { "to": "s6", "then": "It breaks. He is awake, and the first thing he says is not your name." } }

- **Say nothing.** Somebody asks, and hears something in a silence: a yes, a guilt, a goodbye. The options are what one could say, `timer` is 6 to 10, and `timeout` is the silence. Where nobody would mind, an option is the `default` instead.

      "timeout": { "to": "s7", "then": "He takes it for a yes, and he is glad of it. You have promised something." }

- **Something comes back.** What one has done gives one an option later that others do not have, or takes one away: `"if": { "picked": "c1.b" }`. Others never learn of it, or see it locked: `"otherwise": "locked", "lockedText": "You gave the letter back"`. Never points that are counted.
- **A path that breaks off.** An ending with `"setback": true`: the ice gives way, one is found out; one goes back to the choice and tries again. Only after a pick whose danger could be seen, and in one short scene at most.
- **What they think of you.** At an ending people of the story say in a sentence what they have seen you do: `"remarks": [{ "by": "The Girl", "text": "She gave it back to me. Then she told him to ask me.", "if": { "picked": "c1.b" } }]`. A deed, no praise and no moral.
- **Somebody writes afterwards.** Some time after an ending, and you can answer: `"message": { "by": "The Girl", "text": "The new school has a piano. One note is dead.", "replies": [{ "label": "Who mends it?", "answer": "Nobody. I like it dead." }] }`. A few words, about something small. Most ends need none.
