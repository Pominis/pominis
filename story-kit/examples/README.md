# Examples · 例子

| | | |
|---|---|---|
| [the-door](the-door/story.json) | Three scenes in words, one choice, a thing remembered, three endings. One file, read in a minute. Begin here. | 三场，只有文字，一个选择，一个变量，三个结局。一个文件，一分钟读完。从这里开始。 |
| [harbour](harbour) · 港湾 | Two short episodes with everything a story can ask of a viewer, each thing once: an option that is locked, one that goes away, things tapped in the picture, a second to act in, a choice over the end of a clip, a path that breaks off, a hidden ending, a game a player does not have, a message after the end, and a second episode that knows how the first one ended. In English and Chinese, 1 MB. `node kit.mjs play examples/harbour/1` | 短短两集，故事能向观众提的每一种问题各用一次：锁住的选项，选过就没有的选项，点画面里的东西，限时三秒的动作，压在视频末尾的选择，走不通的路线，隐藏的结局，播放器没有的小游戏，结局之后的消息，还有知道上一集结局的第二集。中英文，1 MB。 |
| [last-train](last-train) · 关一盏灯 | Nine scenes with 86 pictures (29 of them move), voices in Chinese and English, music, an option on the picture, somebody to talk to after the end, and `notes` for whoever wants to write an ending to it. 12 MB. | 九场，86 张图（29 张会动），中英文配音，音乐，一个放在画面上的选项，结局之后还能和人说句话，还有给接着写的人看的 `notes`。12 MB。 |
| [another-player](another-player/player.py) | A second player: the rules of the format in Python, without anything to install, written from `FORMAT.md` and nothing else. `python3 examples/another-player/player.py examples/the-door/story.json` plays in the terminal. | 第二个播放器：用 Python 写成，不用安装任何东西，只照着 `FORMAT.md`。在终端里播放。 |

`node kit.mjs play examples/last-train`

## Who made them · 谁做的

**the-door**: written with AI. **harbour**: written with AI; its pictures, its clip and its sounds are drawn and computed by a program of ours. **last-train**: written with AI; pictures by OpenAI's image model, the moving ones by Google Gemini Omni; voices by Google Gemini TTS; music by Google Lyria; bell, doors, train and match computed by a program of ours. All people are invented; no picture or voice was made after a real person, and nothing comes from a library or somebody else's work. 人物都是虚构的，没有照着真人做图或配音，也没有用别人的作品。

[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): copy, share, adapt and use them, including commercially; credit "Pominis".
