# 使用指南

[English](GUIDE.md) · **简体中文**

本文介绍 [README](README.zh-CN.md) 中第一个故事之外的功能。请在克隆的文件夹中运行命令；使用 npm 时，将 `node kit.mjs` 换成 `npx pominis-story`。

## 手动编写

`play` 运行期间，或执行 `node kit.mjs check my-story` 时，错误会连同行号一起列出：

```
错误  第 12 行  此处指向 “aks”，但该节点不存在。是否应为 “ask”？  [shape_link_unknown /nodes/hall/next]
```

提示的语言跟随终端，也可以用 `--lang zh` 或 `--lang en` 指定。`check` 最多检查 200,000 种状态，超过时会说明；这里的示例有 8 到 26 种。它还会指出哪些选择不起作用；`node kit.mjs meet my-story` 列出各条路线重新会合的地方，供作者以外的人校对。

接下来可以参考 [`examples/harbour`](examples/harbour)：共两集短篇，格式支持的每一种选择各使用一次。要添加图片和声音，把文件放在故事旁边（`images/hall.jpg`、`audio/rain.m4a`），再按场景列出：

```json
"pictures": { "hall": [ { "file": "images/hall.jpg" }, { "file": "images/knock.jpg", "from": 2 } ] },
"music": { "rain": { "file": "audio/rain.m4a", "seconds": 24 } }
```

`"from": 2` 表示“随第二行出现”。要用这段音乐，在场景里写 `"music": "rain"`。完整写法见[第 5 节](FORMAT.zh-CN.md#5-包)。图片须为 JPEG、PNG 或 WebP，声音为 M4A，视频为 MP4；其他格式可以用 [ffmpeg](https://ffmpeg.org) 转换：`ffmpeg -i rain.mp3 -c:a aac rain.m4a`。

列出说话的人，播放器就知道哪一行是谁说的，任何语言都可以：

```json
"people": [ { "name": "Mr. Lee" }, { "name": { "en": "The father", "fr": "Le père" } } ]
```

这样 `Mr. Lee: Sit down.` 就是他的台词。如有遗漏，`check` 会指出，并给出可直接粘贴的完整名单。没有 `people` 时，按名字的写法识别：可以识别 `ADA:`，无法识别 `Mr. Lee:`。

## 导入已有的互动影片

如果片段已剪辑完成，且已确定每个选择通向哪里，请将全部片段和一张表格放在同一个文件夹中，用 Excel 或 Numbers 填写表格，然后运行

```sh
node kit.mjs import 我的影片                # → 我的影片-story，已通过检查，可以试玩和打包
```

如有错误，会按表格的行号一次列出，语言与表格一致（中文或英文）。原文件夹只会读取，不会更改。示例表格和一页说明见 [`template/`](template/README.zh-CN.md)。需要 [ffmpeg](https://ffmpeg.org)。

## 署名，以及他人写的结局

```json
"credits": { "author": "Ada", "remix": true, "ai": "none" }, "url": "https://example.org/door/"
```

- 播放器会在封面和每个结局处显示作者；用了 AI 也会注明。
- `"remix": true` 表示允许他人写自己的结局并继续传播，你的署名会一直保留；`false` 表示需要先征得你的同意。
- 有 `url` 时，每个结局都有一个将故事发给朋友的按钮，以及一个返回你网页的链接。

只要作者允许，有故事文件即可为其编写结局。`node kit.mjs ending 他的故事.zip 我的结局` 把它打开到一个新文件夹，并说明有哪些人物、要添加什么；`check` 确认其余部分没有改动；`pack` 生成可以寄回给作者的文件。详见格式说明：[署名](FORMAT.zh-CN.md#2-清单文件)、[接着写](FORMAT.zh-CN.md#9-接着写)。

## 放进你的网页

```sh
node kit.mjs pack my-story                 # 发给朋友的一个文件：The door.html；有了图片，就是一个 ZIP
node kit.mjs pack my-story site/door       # 放到网页空间的文件夹
```

第一次打包时，`pack` 会在 `story.json` 里写入一个 `storyId`。请保留它：它用于识别同一个故事的新版本。仅当用此文件的副本编写另一个故事时，才需要删除。

把文件夹上传到任何网页空间，再用一行代码嵌入：

```html
<iframe src="door/" title="The door" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>
```

- **大小**：不限，播放器会铺满它的框。竖版故事适合 9:16，例如 `style="width:min(100%,400px);aspect-ratio:9/16;border:0"`；横版用 16:9。不要小于约 280 × 420。
- **观众的操作**会以消息的形式传给你的网页，例如到达结局时：

  ```js
  const frame = document.querySelector("iframe");
  addEventListener("message", (event) => {
    if (event.source !== frame.contentWindow || event.data?.format !== "interactive-story") return;
    if (event.data.name === "end") console.log(event.data.ending, event.data.picks);
  });
  ```

  消息共有 `ready`、`node`、`choice`、`pick`、`outcome`、`end`、`sent` 和 `error`，见[第 6 节](FORMAT.zh-CN.md#6-放进别人的网页)。播放器不接收任何消息，所以没有网页能改变故事。（与播放器在同一网址下的网页，可以自己显示标题和结局，并操作播放器的按钮：[`host: true`](REFERENCE.md#for-a-page-of-the-players-own-address)，英文。）
- **网络请求**：播放器只加载故事自己的文件。没有跟踪，也不从别处加载字体。看过的内容只保存在观众自己的浏览器里。
- **语言**：故事有几种语言时，观众看到的是自己最熟悉的一种，并支持从右向左书写的文字；`door/?lang=ar` 可以指定语言。播放器界面支持 14 种语言。要增加一种，把 [`player/words/en.json`](player/words) 复制为 `player/words/it.json` 并翻译：`play` 和 `pack` 会自动找到它，没有翻译的词显示英文。

**一个网站放置多个故事**：上传一份 [`player/`](player)，每个故事各用一个文件夹，打包后的或未打包的均可：`<iframe src="player/?story=../stories/door/story.json">`。这个网页只加载本站的故事；要允许其他网站，见 `player/index.html` 里的说明。全部网址参数、快捷键和保存的内容见 [`REFERENCE.md`](REFERENCE.md#the-players-page)（英文）。

**分集的故事**：每一集一个文件夹，写上相同的 `series`，让一个结局继续下去（`"continues": true`），再按顺序一起打包：

```sh
node kit.mjs pack examples/harbour/1 examples/harbour/2 --out site/harbour
```

这个结局会通向下一集，离线也可以；用带 `carry` 的变量，把这一集发生的事告诉下一集。多个故事共用一个播放器时，在网址里写明下一集：`player/?story=../harbour-1/&next=../harbour-2/`。详见[第 2 节](FORMAT.zh-CN.md#2-清单文件)里的“系列”。

**可以上传到哪里**：`pack` 生成的是网页和它的文件，所以整个文件夹可以放到任何网页空间。有些平台直接接受 ZIP：[itch.io](https://itch.io/docs/creators/html5) 作为 HTML 游戏（最多 1,000 个文件，总共 500 MB，单个 200 MB，路径最长 240 个字符；[由 AI 制作的内容](https://itch.io/docs/creators/quality-guidelines)需要注明），[Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/)（最多 1,000 个文件，单个 25 MiB）。[Netlify Drop](https://docs.netlify.com/site-deploys/create-deploys/) 接受解压后的文件夹，不需要账号。我们目前最大的故事有 338 个文件，共 41 MB，最大的单个文件 7 MB。以上为各平台 2026 年 12 月 23 日公布的规定；我们尚未在其中任何一处上传过。

## 在程序中使用

[`core.mjs`](core.mjs) 是不含界面的检查器和引擎，可用于 Node 和浏览器：

```js
import { checkShape, walkStory, sentence } from "./core.mjs";
const story = JSON.parse(text);
const findings = checkShape(story);                                  // 字段、连接、上限
if (!findings.some((one) => one.level === "error"))
  findings.push(...walkStory(story).findings);                       // 观众可能处在的每一种状态
for (const one of findings) console.log(one.level, one.place, sentence(one));
```

全部函数见 [`REFERENCE.md`](REFERENCE.md#coremjs)（英文），并附有类型（[`core.d.mts`](core.d.mts)）。其他程序可以使用 `node kit.mjs check story.json --json`。退出码 0 表示没有错误，1 表示有错误或文件无法读取，2 表示命令有误；加上 `--strict`，提醒也算错误，适合用在自动检查中。它还会说明每个选择是否起作用、影响多久、在哪里再次出现（`choices`，见[第 7 节](FORMAT.zh-CN.md#7-检查)）。

**编写自己的播放器或检查器**，用什么语言都可以：从 [FORMAT.zh-CN.md](FORMAT.zh-CN.md) 的“从这里开始”读起，再看第 8 节。[`fixtures/`](fixtures) 用于验证实现是否正确：102 个故事和其中必须发生的事，对其中一个故事的 141 处改动和必须查出的结果，以及 14 种语言的文字和每一行的说话人。程序逐行回答问题，即可用一条命令完成全部测试：`node fixtures/run.mjs <你的程序>`。[`examples/another-player`](examples/another-player) 是一个例子：仅根据格式说明用 Python 编写的第二个播放器。支持 JSON Schema 的编辑器（例如 VS Code）可以边写边补全和检查，只要故事第一行写明 [Schema](story.schema.json) 的位置：`"$schema": "https://raw.githubusercontent.com/Pominis/pominis/main/story-kit/story.schema.json"`。用 `new` 新建的故事已有这一行。

## 目录

| | |
|---|---|
| `FORMAT.zh-CN.md`、`story.schema.json` | 格式，名为 <!--name-->Pominis Story format<!--/name-->；第 1 版的故事永远可以播放（[承诺](FORMAT.zh-CN.md#8-播放器必须做什么可以做什么)） |
| `try.html` | 编写、检查和播放故事的网页 |
| `kit.mjs` | 命令：`new`、`check`、`meet`、`play`、`pack`、`ending`、`import` |
| `core.mjs`、`core.d.mts` | 供程序使用的检查器和引擎，以及类型 |
| `player/` | 网页播放器：一个网页，一个约 520 KB 的脚本（压缩后约 165 KB），以及 [`words/`](player/words)：界面文字，每种语言一个文件 |
| `server.mjs` | 供接收他人故事的服务器使用：安全地打开 ZIP，并检查故事 |
| [`REFERENCE.md`](REFERENCE.md) | 命令、播放器的网页、`core.mjs` 的函数、各种上限，以及检查器的全部提示（中英对照）；由代码生成，说明为英文 |
| [`examples/`](examples) | 只有文字的三场短故事，用到每一种选择的两集，一个有图片、配音和音乐的故事；以及第二个播放器 |
| [`template/`](template/README.zh-CN.md) | 导入已有影片时使用的表格及填写方法 |
| [`fixtures/`](fixtures) | 附有预期结果的故事，以及用来测试你的程序的工具 |
| [`WORDS.md`](WORDS.md) | 用词表：中文和英文，以及日语、韩语和西班牙语的主要用词 |
| `../skills/pominis-story` | 给编程助手的技能，工具包已包含在内 |
| `src/`、`build.mjs`、`test/` | 源码、构建脚本和测试；`site.mjs` 生成这个仓库的网页 |

`kit.mjs`、`core.mjs`、`server.mjs`、它们的类型、`try.html`、`player/`、`REFERENCE.md` 和技能里的 `scripts/` 为生成的文件，已包含在仓库中，无需构建即可使用；它们由 `build.mjs` 从 `src/` 和 Studio 的源码生成。
