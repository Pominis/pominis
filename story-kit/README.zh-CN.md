# Pominis Story

[English](README.md) · **简体中文**

**互动故事的开放格式，附带检查器、播放器和打包工具。**

[**玩一个**](https://pominis.com/zh/w/wi9ckwni7m) · [**在浏览器里写一个**](https://pominis.github.io/pominis/) · [使用指南](GUIDE.zh-CN.md) · [示例](examples) · [格式说明](FORMAT.zh-CN.md) · [更新记录](../CHANGELOG.md)

<p align="center">
  <img src="../pominis/pictures/play.webp" width="720" alt="影片停在一个问题上：吹出飞镖，还是悄悄绕过。选一个答案，影片沿着这条路线走到结局。" />
</p>

一个故事就是一个文本文件。下面就是完整的一个：

```json
{
  "format": "interactive-story", "formatVersion": 1,
  "episode": { "title": "敲门声", "aspect": "9:16" },
  "languages": { "default": "zh-CN" },
  "start": "hall",
  "nodes": {
    "hall": { "kind": "scene", "text": "慢慢的三下敲门声。\n小雨：谁？", "next": "ask" },
    "ask": { "kind": "choice", "prompt": "没有人回答。", "options": [
      { "id": "open", "label": "开门", "to": "step" },
      { "id": "wait", "label": "不出声", "to": "quiet" } ] },
    "step": { "kind": "ending", "title": "湿脚印", "summary": "只有进来的，没有出去的。" },
    "quiet": { "kind": "ending", "title": "明年再来", "summary": "和往年一样。" }
  }
}
```

可以在任意位置添加图片、配音、音乐和视频，并按需使用条件、限时、隐藏结局和更多集数。

- **每条路线都经过证明，能够到达结局。** 检查器会遍历观众可能处于的每一种状态，而不是抽查。
- **开放的格式，任何播放器都可以读取。** 采用普通 JSON，附[完整说明](FORMAT.zh-CN.md)、JSON Schema 和测试用例。
- **一个文件，离线可玩。** 没有账号，没有跟踪，不向任何服务器发送请求。

## 三种开始的方式

**在浏览器中。** [打开此网页](https://pominis.github.io/pominis/)，或双击本文件夹中的 [`try.html`](try.html)：左侧是故事，右侧是播放器，错误会标明所在的行。它只有一个文件，可以离线使用。

**在终端中**，需要 [Node.js](https://nodejs.org) 22 或更新版本。无需安装，无需账号，无需密钥：

```sh
npx pominis-story new my-story
npx pominis-story play my-story
```

故事会在浏览器中打开。用编辑器修改 `my-story/story.json` 中的一行并保存，网页会以新的文字重新开始。示例和[使用指南](GUIDE.zh-CN.md)中的命令需要先克隆仓库：`git clone --depth 1 https://github.com/Pominis/pominis.git`，再在其中的 `story-kit` 文件夹运行 `node kit.mjs play examples/last-train`。

**使用你的编程助手**（Claude Code、Codex、Cursor、opencode 等）。安装技能后，说明你想要的故事，例如“写一个有趣的故事，主角是我家的猫，它以为自己是房东”。助手会检查故事，在浏览器中打开，并打包成一个可以发送的文件：

```sh
npx skills add Pominis/pominis
```

## 文档

| | |
|---|---|
| [使用指南](GUIDE.zh-CN.md) | 手动编写、导入已有影片、放到你的网页上、在程序中使用 |
| [格式说明](FORMAT.zh-CN.md) | 每个字段和规则，附 [JSON Schema](story.schema.json) |
| [参考](REFERENCE.md) | 命令、播放器页面、带类型的函数、检查器的每一条消息 |
| [示例](examples) | 从三场纯文字故事，到带图片、配音和音乐的故事 |
| [测试用例](fixtures) | 附有预期结果的故事，用于测试你自己的播放器或检查器 |

## 目前的状态

版本 0.3。工具包尚处于早期阶段；格式将长期沿用。

- **已测试**：命令在每次改动后都会在 macOS、Linux 和 Windows 上测试；播放器已在 Mac 上的 Chrome 159、Firefox 157 和 WebKit（Safari 的内核）中测试。
- **尚未测试**：播放器在真实手机上（仅在手机尺寸的窗口中测试过）、Safari 本身和 Edge。

## 来源与许可

这个工具包是 [Pominis Studio](../README.zh-CN.md) 中可以独立使用的部分：规则、播放器和打包工具完全相同。Studio 还可以为故事制作画面、配音和剪辑，并能打开工具包支持的所有故事；`pack` 也接受磁盘上的 Studio 项目（需要 [ffmpeg](https://ffmpeg.org)）。在 [pominis.com](https://pominis.com) 上，观众可以观看此类故事，免费或按作者定价。

格式的规则和引擎最早来自 [OpenFMV](https://github.com/Sheldon23357/OpenFMV)（MIT）。播放器包含 React（MIT）和 Material Symbols（Apache-2.0），它们的许可见 [`player/LICENSES.txt`](player/LICENSES.txt)。

代码使用 [Apache 2.0](LICENSE) 许可，格式说明和示例使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)：[各部分的作者](LICENSE.md)（英文）。你制作的故事归你所有，可用于商业用途，无需注明使用了此工具包。

页首图片中的影片为《Charge》，© Blender Foundation，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，有改编。
