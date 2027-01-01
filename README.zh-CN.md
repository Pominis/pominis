<p align="center"><a href="https://pominis.com"><img src="pominis/page/mark.svg" width="76" alt="Pominis" /></a></p>
<h1 align="center">Pominis</h1>
<p align="center"><strong>开源的 AI 互动剧集创作工具</strong></p>

<p align="center">
  <a href="https://github.com/Pominis/pominis/actions/workflows/check.yml"><img src="https://github.com/Pominis/pominis/actions/workflows/check.yml/badge.svg" alt="检查" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="许可：AGPL 3.0" /></a>
  <a href="https://www.npmjs.com/package/pominis-story"><img src="https://img.shields.io/npm/v/pominis-story?label=pominis-story" alt="npm" /></a>
  <a href="https://discord.com/invite/9BpmqB2hEa"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white" alt="Discord" /></a>
</p>

<p align="center">
  <a href="https://pominis.com"><b>pominis.com</b></a> ·
  <a href="https://pominis.com/zh/w/wi9ckwni7m"><b>玩一个故事</b></a> ·
  <a href="https://pominis.github.io/pominis/">在浏览器里试用故事格式</a> ·
  <a href="#文档">文档</a> ·
  <a href="https://github.com/Pominis/pominis/discussions">讨论区</a> ·
  <a href="https://discord.com/invite/9BpmqB2hEa">Discord</a> ·
  <a href="README.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center"><a href="https://pominis.com/zh/w/w65ixz1mxo"><img src="pominis/pictures/make.webp" width="880" alt="片段导入 Studio 后成为画布上的场景。一句话加入选择和结局；再一句话把精彩镜头在时间线上剪成 15 秒，并加上标题；又一句话把标题换成电池的绿色。接着播放：画面上出现问题，选择一个答案，影片沿着这条路线走到结局。" /></a></p>

### 简介

输入一句话，制作可以玩的剧集。AI 与你一起完成编写、绘制、配音和拍摄，由观众决定故事的走向。

- **由你导演。** 从一个想法、一份剧本、自己的片段或已完成的影片开始。告诉助手需要修改的内容，在画布上调整场景，或在时间线上逐个镜头剪辑。
- **前后一致。** 人物在每个镜头中的形象和声音保持一致；下一集会记住观众在上一集的选择。
- **没有死路。** 检查器遍历观众可能处于的每一种状态（最多 20 万种），证明每条路线都能到达结局。
- **作品归你。** 完成的故事是一个文件，采用[开放格式](story-kit/FORMAT.zh-CN.md)。可以离线播放，可以放在任何网页上，也可以发布到 [pominis.com](https://pominis.com) 并为每一集定价。
- **作品自带制作过程。** 开放的作品可以查看每个场景、选择和剪辑，以及 AI 画面的提示词、模型和参考图。[打开一部看看](https://pominis.com/zh/w/wodlimlr21/project)。其中许多可以改编。

### 产品

| | 适合 |
|---|---|
| [桌面版](https://pominis.com/zh/download) | 在自己的电脑上创作，文件留在本地，断网也能使用。支持 macOS（Apple 芯片）和 Windows |
| [网页版 Studio](https://studio.pominis.com) | 无需安装，立即开始 |
| [pominis.com](https://pominis.com/zh) | 观看他人的作品，发布自己的作品，可免费，也可自行定价 |
| [故事工具包](story-kit) | 把故事放到自己的网页上，或制作自己的播放器和工具：`npx pominis-story` |

### 安装

**桌面应用**，支持 macOS（Apple 芯片）和 Windows，推荐使用：[pominis.com/download](https://pominis.com/zh/download)

**在浏览器中使用**，无需安装：[studio.pominis.com](https://studio.pominis.com)

**从源码运行**：支持 macOS 和 Linux，需要 [Node.js](https://nodejs.org) 22.18 或更新版本、[pnpm](https://pnpm.io) 和 [ffmpeg](https://ffmpeg.org)（Mac 上：`brew install node pnpm ffmpeg`）：

```sh
git clone --depth 1 https://github.com/Pominis/pominis.git && cd pominis
npm link        # 安装命令 pominis
pominis demo    # 试用：无需密钥和账号，不产生费用
pominis start   # 正式使用
```

`npm link` 需要 npm 全局目录的写入权限。没有该权限时，请使用 `node pominis/cli.mjs demo` 和 `node pominis/cli.mjs start`。首次运行会下载约 450 MB 的依赖包，需要几分钟时间和 6 GB 可用磁盘空间，其中约 2 GB 会被占用。Windows 请使用 WSL（尚未测试）。

**在自己的编程助手中使用**：适用于任何装有 Node.js 的系统，不需要 Studio。支持 Claude Code、Codex、Cursor 等：

```sh
npx skills add Pominis/pominis
```

### 模型与密钥

助手可以是你已登录的 Claude Code、Codex 等，也可以通过 API 密钥使用其他模型，或使用本机上的模型。图片、配音、音乐和视频由你在设置中连接的服务生成，一个 [OpenRouter](https://openrouter.ai) 密钥即可全部覆盖。也可以登录 Pominis，使用账号中的积分。确认之前会显示价格。

Claude Code、Codex 等你自己的助手在处理项目时请求许可，Studio 会直接批准，不向你显示该请求。使用前请阅读 [SECURITY.md](SECURITY.md#中文)。

Studio 不收集任何使用数据。首页会读取公开的社区作品；下载的桌面版还会检查是否有新版本。

### 社区

[pominis.com](https://pominis.com) 是观看、学习和发布互动剧集的地方。

- **向完整作品学习。** 打开整个项目，查看每个场景、选项、剪辑和镜头提示词：[ZEPHYR](https://pominis.com/w/wxvjeg7rd2/project)、[《花》](https://pominis.com/w/wdm0nmgu5e/project)、[KOK BORU](https://pominis.com/w/wodlimlr21/project)。点击“在 Studio 中改编”，即可制作自己的版本。
- **发布你的作品**，可以免费，也可以自己定价。每笔销售和打赏扣除支付手续费后，80% 归你。
- **扩展 Studio。** [插件](pominis/PLUGINS.md)可以增加编辑器或服务，技能可以教会助手新的做法。
- **参与交流：** [Discussions](https://github.com/Pominis/pominis/discussions) 和 [Discord](https://discord.com/invite/9BpmqB2hEa)。

### 文档

| | |
|---|---|
| [使用指南](https://pominis.com/zh/guide) | 在 Studio 中制作第一部互动剧集 |
| [故事工具包](story-kit/README-zh-CN.md) | 手动编写、检查、打包，将故事放到自己的网页上 |
| [格式说明](story-kit/FORMAT.zh-CN.md) | 每个字段和规则，附 [JSON Schema](story-kit/story.schema.json) |
| [参考](story-kit/REFERENCE.md) | 命令、播放器页面、带类型的函数、检查器的每条提示 |
| [插件](pominis/PLUGINS.md) | 在 Studio 中通过自己的标签页读取和修改故事 |
| [代码结构](pominis/README.md) | 目录、构建、测试 |

### 状态

版本 0.1。macOS 和 Windows 应用可在 [pominis.com/download](https://pominis.com/zh/download) 下载：macOS 版已签名并通过 Apple 公证，Windows 安装包尚未签名。播放器尚未在大量真实手机上测试。打开他人的项目之前，请先阅读 [SECURITY.md](SECURITY.md#中文)。

### 参与

欢迎用中文或英文提交 issue 和 pull request。[CONTRIBUTING.md](CONTRIBUTING.md) 介绍从克隆仓库到提交 PR 的步骤；[适合入门的 issue](https://github.com/Pominis/pominis/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) 不要求了解全部代码。如果你擅长编写带选择的故事，[指导助手写作的页面](plugins/story/skills/story)均为纯文本，欢迎改进。

### 许可

Studio 使用 [GNU AGPL 第 3 版](LICENSE)：可以使用、修改和销售；如果对外提供修改版，或让他人通过网络使用修改版，须以同一许可公开其源代码。故事工具包、播放器和助手技能使用 [Apache License 2.0](story-kit/LICENSE)，可放入任何产品。详见 [LICENSING.md](LICENSING.md)（英文）。其他项目的部分保留各自的许可，格式说明和示例故事采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。使用 Studio 制作的作品归你所有，可用于商业用途；使用免费 Pominis 账号的积分生成的内容，仅限非商业用途。“Pominis” 名称和标志[不在许可范围内](TRADEMARK.md)。

使用了 [OpenFilm](https://github.com/openfilm/openfilm)、[OpenFMV](https://github.com/Sheldon23357/OpenFMV)、[OpenDirector](https://github.com/ThinkFlowLab/OpenDirector)、[React](https://react.dev)、[Mediabunny](https://mediabunny.dev)、[FFmpeg](https://ffmpeg.org) 等项目，全部名单和许可见 [NOTICE.md](pominis/NOTICE.md)。

上方图片中的影片素材来自《Charge》，© Blender Foundation，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，有改动。
