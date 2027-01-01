<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./icon-dark.png">
  <img src="./icon.png" alt="" width="72" align="right">
</picture>

# code-to-video

`code-to-video` 是面向 AI Agent 的动效短片插件。你描述观众应该看到什么，Agent 编写可编辑的动画页面，插件用 Chrome 逐帧渲染，再用 FFmpeg 输出 MP4。可以先看一个镜头，检查主体有没有出画、动作有没有踩准音效，再决定是否导出全片。

[下载插件](https://github.com/Dsk-Milk/code-to-video/archive/refs/heads/main.zip) · [安装与接入](#安装与接入) · [试做一条短片](#试做一条短片) · [导演审片](#导演审片) · [14 个 MCP 工具](#14-个-mcp-工具) · [验证记录](#验证记录)

## 安装与接入

下载并解压仓库，保留包含 `plugin.json`、`mcp.json`、`server.js` 的完整目录。用 ZIP 更新时请解压到新目录，避免旧的风格入口留在原处。所有 Agent 共用这套文件，按客户端支持的接入方式选一条即可。

- **支持 [Agent Plugins](https://agent-plugins.org/) 的客户端**　导入仓库根目录。支持 Skill 和本地 MCP 的客户端可从 [`skills/code-to-video/SKILL.md`](skills/code-to-video/SKILL.md) 读取创作流程，按 [`mcp.json`](mcp.json) 启动工具。
- **支持本地 stdio MCP 的客户端**　将下方服务合并到客户端的 MCP 配置。把 `args` 里的路径换成本机 `server.js` 的绝对路径。如果客户端不自动发现 Skill，让 Agent 先读上面的创作流程。服务名沿用 `mg-styles-15`，已有配置可以继续用。
- **能读文件并运行本地命令的 Agent**　让它从 [创作入口](skills/code-to-video/SKILL.md) 开始，按其中的本地调用说明使用 Node.js 模块。只读文件时可以查风格、写分镜，实际渲染需要执行权限。

```json
{
  "mcpServers": {
    "mg-styles-15": {
      "command": "node",
      "args": ["/absolute/path/to/code-to-video/server.js"]
    }
  }
}
```

本地服务需要 Node.js 22.12+，无需 `npm install`。渲染还需要 Chrome 或兼容的 Chromium 浏览器、`ffmpeg` 和 `ffprobe`。可选配乐工具的依赖及采样下载说明见[运行环境和数据](#运行环境和数据)。

接入 MCP 后，请 Agent 做一次检查。正常应发现 1 个创作入口、14 个工具、18 种风格和 36 份参考。

> 请用 code-to-video 的 env_check 检查环境，告诉我有哪些工具、包根在哪里，以及 Chrome、FFmpeg 和 ffprobe 是否可用。

## 试做一条短片

将下面的提示词发给已接入插件的 Agent。

> 用 code-to-video 做一条 8 秒的有声短片。深蓝色信封从画面左侧滑进来，打开后飞出一只折纸鸟。纸鸟展开翅膀时响起一声清脆的纸响。先给我看展翅前后的连续帧，再输出 1920×1080、24 fps 的 MP4，保留可编辑的页面和音轨。

想先看动作时，可以指定“只预览第 3 到第 5 秒”。想比较两版时，分别保留两个输出目录，再请智能体把同一时刻的画面并排展示。只渲染自己信任的页面，浏览器会执行页面里的 JavaScript。

## 风格和知识

可以从零构思，也可以从 [18 种风格](shared/styles.md) 中挑选技法。风格目录由 MCP 按需读取，插件只注册一个创作入口。用 `list_styles` 取得准确的 `slug`。除了上游的 15 种风格，这里还包括机能风图文 OP、产品发布和屏幕镜头特写。

| get_style 的 section | 读取的文件 | 何时取用 |
|---|---|---|
| `principles` | principles.md | 只看视觉原理与适用条件 |
| `techniques` | techniques.md | 查实现、参数调节与失败表现 |
| `examples` | examples.md | 主动查看具体案例。新增分镜构思单独标明尚未制作 |
| `full` 或省略 | full.md | 保留原始全文和署名，接口返回时去掉 frontmatter |

`get_reference({})` 列出 36 份文档，含 `shared/upstream/` 下的 2 份原件。按名称一次取一份，如 `get_reference({name:"camera-motion"})`。常用参考按问题分组。

| 问题 | 参考名 |
|---|---|
| 摄影、运镜、灯光、美术、叙事与剪辑 | cinematography、camera-motion、lighting、art-direction、storytelling、editing-rhythm |
| 建模、十类材质、表面、影棚、物理与渲染 | 3d-modeling、3d-materials、3d-surface-detail、3d-studio-lighting、3d-physics、3d-rendering |
| 作曲、拟音、声场、混音 | music-composition、foley-design、spatial-audio、mixing |

## 导演审片

先写下这一镜观众应该看见的变化。比如纸鸟展翅时，双翼要留在画面里，纸响要跟上动作。用 `get_reference({name:"director-review"})` 读取[逐帧示例和五项审片指南](shared/director-review.md)。

1. **预演**　给 `director_review` 传页面目录 `demoDir`、分镜意图 `intent`、全片帧区间 `[fromFrame,toFrame)` 和新的 `outDir`。第 0 帧是首帧，终点不包含在内。工具生成原速片段、原尺寸关键图和 `review.json`。页面通过 `window.directorFrame` 提供主体投影和动作时，还能核对入画、连续出画、动作帧和调用者指定的音效时差。
2. **审看**　用关键图与主体局部看造型和构图，原速看完整片段检查运动和摄影，再用观众的复述核对叙事。投影框入画仍可能被遮挡。没有实际看过、听过或做过盲看的部分要单独标明。
3. **复核成片**　从第 0 帧调用 `render_range`，可用新的 `out` 和 `traceFile` 保存成片与对应轨迹。改用 `file` 调 `director_review`，再把分镜中的每个区间和对应的 `reportFile` 交给 `verify_film` 的 `directorShots`。已有视频也能直接审看，缺少轨迹时会标明哪些目标无法核对。

`ok` 只报告技术检查。另看 `director.shots` 中各镜的状态。`revise` 表示未达到声明的目标，`insufficient` 表示证据不足，`needs_review` 表示还需看实际画面。

## 14 个 MCP 工具

| 工具 | 输入和结果 |
|---|---|
| `env_check` | 返回版本、包根、入口、工具与知识数量、采样目录、Chrome、FFmpeg 和可选 Python 环境 |
| `list_styles` | 列出风格 slug、原理简介和文件大小 |
| `get_style` | 按 slug 和可选 section 取风格正文 |
| `get_reference` | 传 name 取文档，可省略 .md。无参数时列清单 |
| `render_stills` | 传 demoDir、root 和 times 秒数组，输出原页面静帧 PNG |
| `render_range` | 正式逐帧渲染 H.264 MP4，可选 AAC。支持运动模糊、超采样和 10 位编码，可用 traceFile 导出同一次渲染的轨迹 |
| `render_preview` | 用原构图预览 [from,to) 秒，保留原页面时间。输出到独立 MP4 |
| `review_frames` | 从成片、静帧或源页面生成带帧号或时间标记的 PNG，返回路径和每格位置 |
| `director_review` | 传 demoDir 或 file，对照分镜目标生成原速片段、关键图、可用的主体局部及逐镜审片记录 |
| `shot_analysis` | 对 file 的整片、切点或时间区间做分析。可附 compareFile 逐区比较 |
| `measure_audio` | 传 path 测综合响度、真峰值、LRA 与音画起始偏差。detailed 可选 |
| `ensure_samples` | 列出缺失的 CC0 VCSL 采样。只有 fetch 为 true 时下载 |
| `cue_validate` | 传 cueFile、fps、frames 或 duration，可加 videoFile、audioFile 核对画面和起音 |
| `verify_film` | 传 file 和目标 expect，可加 cueFile 和页面工程。用 directorShots 单独复核所列镜头的成片、报告和片段是否一致 |

### 看画面和听声音时怎么用

页面暴露 `window.DEMO`、`window.renderAt(t)` 和 `window.__ready`。路径建议用绝对路径。`root` 省略时默认 `demoDir`，资源在别处时把 `root` 指向包含页面和全部资源的最小站点目录。帧号从 0 开始，时间用秒。

- `render_preview` 默认半尺寸、原帧率。传 width 或 height 自动按比例补齐另一边，指定的宽高需为正偶数。scale 与宽高互斥。可用 fps 改预览帧率，区间对应的帧数向上取整。提供整片音轨 audio，或使用默认的 out/audio.wav，工具会按原时间截取。noaudio 为 true 时静音。默认写 out/preview.mp4，拒绝已有文件和名为 video.mp4 的输出。
- `review_frames` 传新的 PNG 路径 out，输入在 file、images、demoDir 中选一个。contact_sheet 可传 times、cueFile 或均匀采样。motion_strip 传中心 frame 与 count。compare_versions 另传 compareFile、compareImages 或 compareDemoDir，同一时刻排在一行。已有静帧按输入顺序排列，跨视频比较时提供对应时间。总计最多 48 格。打开返回的 PNG 看实际画面，标注本身不说明质量。
- `shot_analysis` 可传 from/to，或用 cuts 整数帧号、cueFile、ranges 秒区间这三种方式之一划分镜头。ranges 自带起止时间。输出亮度分布、主要颜色、九宫格运动、静止、跳变、相邻镜头差及快速明暗反转。比较片按真实呈现时间对齐。72×36 缩图只定位复看片段，不能判断细字、局部频闪或光敏安全。
- `measure_audio({path,detailed:true})` 新增 analysis，包含逐声道样本峰值、左右相关性、单声道折叠损失、低电平区间、频段能量、频谱重心变化和突发峰值。时间从首个解码样本算起，多于两声道时先降混至双声道并标明来源。未开启 detailed 时保留旧返回结构。

### 怎么看验收结果

`verify_film` 面向 H.264，默认 yuv420p，有声时要求 AAC 48 kHz 双声道。10 位像素格式传 `pixFmt:"yuv420p10le"`，`pixFmt:"any"` 仅放开像素格式。宽、高、帧率、帧数、时长与目标响度按委托填写。无音轨的交付传 `audio:false`。工具对照实际解码帧数、容器和各流时长、声道峰值及音画起点。给 demoDir 后默认对首尾与代表时刻分别渲染两次。默认允许 RGB 通道相差 1 级，`determinismMaxDiff:0` 要求逐字节相同。

两种验收共用 `lib/checks.js`。cue 可用数组或 `{fps,cues:[...]}`。所有事件都检查整数帧、范围、可选时间与 ID，硬切还检查顺序与两侧局部变化。近似等亮的颜色切换或小面积变化须看原彩色帧。

`hard[].status` 为 pass、fail 或 unchecked。必需项失败或证据不足时 ok 为 false。另看 unchecked 里的 required 和 needsHuman，分清可选项未执行与需要人工判断的内容。字体、遮挡、动作观感和听感要单独确认。

## 运行环境和数据

- 服务使用 Node 22.12+ 内置模块。页面渲染需要 Chrome 或兼容浏览器，可用 `MG_CHROME` 指定路径。视频和音频处理需要 FFmpeg 及 ffprobe。MCP 的 `lib/cdp-render.js` 通过 CDP 逐帧截图，无需安装 npm 包。渲染工具不给 `root` 时默认 `demoDir`。
- Python 用于管理采样（`tools/mg_samples.py`）。可选配乐工具 mgaudio 另需 Python 3.11+ 和 `skills/code-to-video/scripts/requirements.txt` 中的库。env_check 根据版本和模块可发现性返回 python.audioToolkitReady。预检不能证明母带链已实际跑通。缺库时可用已有授权音轨或 FFmpeg 合成，渲染、测量、成片验收均不依赖这些 Python 库。
- 采样目录优先取 `MG_STYLES_DATA_DIR`，默认 `~/.cache/mg-styles-15`，Windows 使用 `%LOCALAPPDATA%\mg-styles-15`。包只带采样索引，不含完整音色文件。
- 本地服务会读取指定的页面、音轨、成片和分镜表，向指定位置写入图片、视频、轨迹及审片报告。Chrome 会执行页面脚本。只渲染可信页面，尽量缩小 `root` 的范围。
- `env_check` 与采样工具会按需创建上述数据目录。渲染分段会用到其中的 `tmp/`，Chrome 临时配置和检查文件使用系统临时目录。完整采样约 175 MB，仅在用户同意后由 `ensure_samples({fetch:true})` 从 `raw.githubusercontent.com` 下载。

## 验证记录

在 macOS、Node.js 22.23.2、Chrome 和 FFmpeg 上，以下 7 组测试共 54 项通过，0 项跳过。单独按上面的 stdio 配置从仓库外启动服务，14 个工具都实际调用过。采样工具仅列出缺项，没有触发下载。

另用[指南](shared/director-review.md)中的页面渲染了一段 2 秒、10 fps 的有声短片。成片解码得到 20 帧，轨迹也有 20 帧。第 5 到第 9 帧，红色方块的左沿依次位于第 50、60、70、80、90 列，实际在第 8 帧越线。把预期改成第 7 帧，审片返回 `revise`。拿页面预演报告验收成片，得到 `insufficient`。目标全满足时仍保留 `needs_review`。

在包根运行以下命令可复测服务接入、风格与参考、导演审片、预览、画面对比、镜头分析和成片验收。测试使用本机 Chrome 和 FFmpeg 生成短片，并按 `mcp.json` 启动独立的 stdio 服务。

```bash
node --test --test-reporter=spec --test-concurrency=1 tests/server.test.js tests/styles.test.js tests/director-review.test.js tests/preview.test.js tests/review-frames.test.js tests/shot-analysis.test.js tests/verify-film.test.js
```

### 既有样片与故障复测记录

- 真实 10 秒样片为 1920×1080、30 fps、300 帧。12 个切点均有画面变化证据。7 个代表时刻重复渲染通过。成片测得 −14.0 LUFS、−2.3 dBTP，音画起点差 0 秒。错报宽度和声明无音轨均被拦下。
- 样片按 cue 生成 13 格总览，动作帧条覆盖第 27–33 帧。另一组屏幕镜头成片做了同刻比较。0.8–1.6 秒预览为 640×360、15 fps、12 帧，音频和视频各 0.800 秒。
- 修复前能复现只传单边尺寸、意外音轨、音频提前结束、非法普通事件和首帧以外随机变化等漏检。后续还复现并修复短预览音轨过长、同帧数错帧率、总览丢首镜、比较片复用末帧及同文件不同名称误覆盖。回归用例保留在 tests/。

**尚未验证**　没有逐一实测各 Agent 客户端的安装界面，也没有在 Windows 或 Linux 上重跑这些测试。未下载完整采样库、执行完整的 Python 配乐和母带流程或逐一对照十种材质。技术检查无法替代实际观看与试听。

### 早期 CDP 与上游渲染器对照记录

实测对照（同一页面、同一时刻、1920×1080）：

- 静帧 t=0 / 1.5 / 2.9：与上游渲染器的 PNG **逐字节一致**（sha256 相同，像素差 0）。
- 整段 90 帧：两支视频逐帧平均绝对差 0.0；帧数、分辨率、帧率、时长一致。
- `mb=2` + `workers=2` 分支：同样 90 帧 / 3.000 s，逐帧差 0.0。

## 来源与许可

- 本插件基于 [Vincentwei1021/mg-styles-15](https://github.com/Vincentwei1021/mg-styles-15) 开发。原方法、15 份提示词、渲染器和配乐工具包保留上游 [MIT 许可及版权声明](skills/code-to-video/LICENSE-mg-styles-15)，Copyright (c) 2026 Vincentwei1021。
- 音色选集来自 CC0 的 VCSL。本包仅包含采样索引，下载由使用者主动开启。
- 项目维护者为 [Dsk-Milk](https://github.com/Dsk-Milk)。新增的制作方法与验收判据来自实际创作。
