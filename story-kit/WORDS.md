# Words · 用词

One thing has one name: in the player, in this kit, in the Studio and on every page of ours. Look here before you write a sentence for somebody. The right column says where the player keeps the word (`player/words/en.json`, `zh.json`). The Studio takes its words for the player from the same files, and a test looks through all texts of the Studio, the kit and the read-mes for words that are not said any more.

一样东西只有一个叫法：播放器、这个工具包、创作台、每一个网页，都一样。要写一句给人看的话，先看这里。创作台里的播放器用的是同一份文件；还有一个测试，在创作台、工具包和说明文件里找不再用的说法。

| | English | 中文 | Player |
|---|---|---|---|
| What one plays | story | 故事 | |
| What kind of work it is | in the story's own words: “A fairy tale” | 故事自己说：“童话” | |
| What it becomes: told in pictures, or one sees everybody move and speak | storyboard, short film | 故事板，短片 | |
| A part of a series | Episode | 集 | |
| What is shown between two questions | scene | 场 | |
| The question, and what one can pick | choice, option | 选择，选项 | |
| How it ends | Ending | 结局 | `endingTag` |
| What a viewer walks, from the beginning to an ending | path | 路线 | |
| A path that breaks off | Dead end | 此路不通 | `setbackTag` |
| A line that is nothing but a bracket: the picture shows it, nobody reads it | only seen | 只看不念 | |
| Where a path to an unseen ending begins | This leads to an ending you haven't seen | 通往未解锁的结局 | `door` |
| All one has seen, on one page | Story map | 剧情地图 | `map` |
| **The button** that begins an ending of one's own | What if…? | 如果……？ | |
| **What comes of it** | your own ending | 自己的结局 | |
| **The permission**, asked of the author | Others may write their own ending | 允许他人写自己的结局 | |
| The same, said to a viewer | You may write your own ending | 你可以写自己的结局 | `yourEnding` |
| **A version**, by where it is new and who wrote it | new from {at} on, by {name} | 从{at}起，由 {name} 新写 | `newFromBy` |
| The story it was made from | Changed from “{title}” by {by} | 改编自《{title}》，原作 {by} | `changedBy` |
| Who made it | By {name} | 作者 {name} | `by` |
| The program it was made with, where they let that be said | Made with {name} | 使用 {name} 制作 | `madeWith` |
| An ending the author has taken in from somebody | This ending is by {name} | 结局作者 {name} | `endingBy` |
| To somebody else | Send to a friend | 发给朋友 | `send` |
| Pictures that become moving shots | Convert to video | 转为视频 | |
| A picture that moves | Animate, motion | 添加动态，动态 | |
| What a story keeps of what a viewer does | Story variables | 故事变量 | |
| A scene as somebody has cut it | your cut | 剪辑版 | |

- **path / 路线** is only what a viewer walks: “every path reaches an ending”, “十九条路线都走到了结局”. What somebody writes is an ending.
- A version is named by the choice where it begins and by its author (“new from “Two hundred people” on, by Bo”, “从「两百个人」起，由 小北 新写”), never by a number: the file knows both, and there is nothing to miscount.
- **Not said any more:** way through, route (path) · 一条路，走法（路线） · 换作是你，会怎么做？ · 走这条路 · 写一个你的结局 · 新的路 · 你的版本 · Make your version · Your own version · write my way · What the story remembers · Make it film · 记住的事 · 拍成视频 · 剪法 · 片子.

## The Studio's other languages · 创作台的另外三种语言

The Studio speaks Japanese, Korean and Spanish, too, and the player eleven languages more than English, Chinese and Spanish (`player/words`). The same holds in each: one thing, one word.

创作台也说日语、韩语和西班牙语；播放器的文字在 `player/words` 里，每种语言一个文件。每种语言里也一样：一样东西只有一个叫法。

| English | 日本語 | 한국어 | Español |
|---|---|---|---|
| story | ストーリー | 스토리 | historia |
| storyboard, short film | ストーリーボード，ショートフィルム | 스토리보드, 단편 영화 | storyboard, cortometraje |
| Episode | 第 {n} 話，エピソード | {n}화, 에피소드 | Episodio |
| scene | シーン | 장면 | escena |
| choice, option | 選択，選択肢 | 선택, 선택지 | decisión, opción |
| Ending | エンディング | 엔딩 | Final |
| path | ルート | 루트 | ruta |
| Dead end | 行き止まり | 막다른 길 | Callejón sin salida |
| Story map | ストーリーマップ | 스토리 맵 | Mapa de la historia |
| What if…? | もし……？ | 만약에…? | ¿Y si…? |
| your own ending | 自分のエンディング | 나만의 엔딩 | tu propio final |
| outline | 構成 | 개요 | esquema |
| board | ボード | 보드 | tablero |
| viewer | 視聴者 | 시청자 | espectador |

Written by the AI that builds the Studio. A program looks for gaps, and the main path has been looked at in pictures; nobody who grew up with the language has read them yet. If a sentence sounds wrong to you, it is: please say so.

这些译文由做创作台的 AI 写成。程序会查缺漏，主要流程对着画面看过一遍，还没有请母语的人读过。哪一句读着别扭，请告诉我们。

## Ready to be used · 现成的句子

| Where | English | 中文 |
|---|---|---|
| Sharing: where a file can go | Any web space plays it. itch.io takes the ZIP as it is. | 可在任意网页空间播放。itch.io 支持直接上传此压缩包。 |
| Under a story one may not change | The author wants to be asked first. | 作者未开放改编，请先联系作者。 |
