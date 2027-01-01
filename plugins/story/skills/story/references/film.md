# From the storyboard to video

A finished storyboard, its pictures and voices, can be played and published as it is. The card above the message box turns it into video, with its price: that press is the person's. What follows is for when they ask for it in the chat.

**A film is one whole path at least**: beside lips that move every still mouth looks like a fault. "Make it a film", `拍成视频`, is `pominis story film way`: every scene of one path, the one they have played last or the one with the fewest shots. `pominis story film all` is every path. One scene (`pominis story film s1`) only when they name it, and then say in one sentence that among still ones it feels broken.

1. The command lays the shots a scene still has on the canvas, a row for each: words, with a line that is said its recording, too → picture → video. It makes nothing and costs nothing. In a series that is filmed every picture is a shot, and only a written page stands still. In a visual novel it is the lines whose speaker is seen, only while their picture is on the screen, so look at the lines first (`pominis story show s1`) and change the scene's plan where needed: begin a spoken line on the speaker's face, show a hand or a thing after it, and come back to the same picture of the face.
2. Better how it is acted, where you know more than the program did, with `pominis canvas apply steps.json --base REV` on the notes (`film-s1-…-words`, op `set`, `text`; the revision from `pominis canvas read`): who, in brackets how they say it, a small action before or after, the camera if it moves: `老人（低哑，慢，说完垂下眼睛）：“到您家，还有两盏灯。”` One shot, one person who speaks, one thing that happens.
   - **What stands in quotation marks is spoken, word for word, and nothing else is.** It is the line of the story exactly. A sign or a letter is named without quotation marks.
   - `opts.sec` is as long as the recording. Longer than eight seconds a face begins to drift: propose to make two lines of it.
   - Leave the recording (`film-s1-…-voice`) and the model as they are.
   - **What the body does, not what is felt**: the jaw, the breath, where the eyes go, a hand that stops. Whoever listens answers with the face before the line is over.
   - **What is there, not what is missing**: "falls on his face", "exactly three people". What one forbids tends to appear.
   - Words may be many, a moment may not be crowded. What does not come after a few tries is not said better but made simpler, or two shots.
   - A hard movement is under way when the shot begins ("already mid-swing"), never in its middle.
   - Left and right are the camera's; where somebody stands is said from things that stay, in metres, the same in every shot of the scene, and the camera keeps to its side.
   - Size needs a measure beside it: "his hand as wide as the car".
   - No music in a clip, only what one would hear there.
3. Then stop. Say in two sentences what lies there and what it costs, and that they press "Make all" (全部生成) at the group, or one shot first. Only when they ask you to make them: `pominis media get video` for one shot after the other, with the note's words and the node's prompt, `--input-reference` its picture and `--voice` its recording (`--first-frame` where there is none), `--model` and `--duration` as on the node, and add each file as the node's version. The Studio asks the person for each.

What was made goes to its line by itself, in the language that is spoken. When the words of a line change afterwards, `pominis story film` lays that shot anew.

You cannot hear. Look at each with `pominis story sheet s1`: whether the right mouth moves, and whether hands and faces hold. What is plainly wrong you name; whether it is made once more, they decide.
