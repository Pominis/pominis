# Security

[中文](#中文)

## Before you use the Studio

**What the assistant can do on your computer depends on which one you use:**

- **The built-in assistant** (your own key, a local model or an account) runs its commands in a macOS or Linux sandbox. They can write only inside the project, can read little else, and have no network access of their own. On a system without such a sandbox, it asks you before each command.
- **Claude Code, Codex and other agents of your own** work with the settings you gave them. When they ask for permission, the Studio approves the request, for that one time, without showing it to you. Assume they can do anything on this computer that you can.

The assistant reads the scripts and stories you open, so open only what you trust.

The keys of connected services are stored in the Studio's own folder, readable only by your user account: encrypted with the system keychain in the desktop app, as plain files when the Studio is started from a terminal.

In practice:

1. **Inspect projects and scripts from strangers before you open them.** A sentence hidden in a script can instruct the assistant to do something. A finished story sent to you as a ZIP is a web page: opened with a double click, your browser runs the code in it, as with any page. If you drop it on the Studio or run `pominis play its.zip`, only the story and its media are extracted, each file is checked, and its code is never used.
2. **Install only plugins you trust.** A plugin's page runs in the Studio's window, and its programs run like any program you install. The Studio asks once and shows what the plugin says about itself. It does not verify those statements.
3. **Use keys with a spending limit** set at the service. The Studio has none.
4. The Studio listens on this computer only. The address it prints works once, but other programs on the same computer can still reach its port.

**What leaves your computer.** What you ask of an assistant or a service goes to that service, with your key. Signing in, publishing and the community use Pominis (`api.pominis.com` and `pominis.com`). Signing in sends the name of this computer, so that you can recognise it in your list of devices. The Studio reads the public community as it opens: the lists, pictures and clips on its first page. Unless you are signed in, no account goes with that request, and nothing about you or your work ever does. The pictures and clips come from `cdn.pominis.com`. To turn this off, start the Studio with `POMINIS_COMMUNITY=none`. It also reads the public list of models and their prices; with `POMINIS_SERVICE=none` and `POMINIS_SITE=none` as well it does not contact Pominis at all. The downloaded app also asks `cdn.pominis.com` for a newer version shortly after it starts and every six hours; the request carries a random number made for this installation, and nothing about you or your work. While you are signed in, the Studio reads your account: credits, models and prices, and community content. If Pominis does not answer, its shelves stay empty and everything else keeps working. The free library of sounds and music is hosted at openfilm.dev. It is contacted when you open or search it, and receives your search terms. There is no telemetry. Tests enforce all of this: `pominis/web/test/library.test.mjs` and `pominis/dev/silent.sh` in a browser.

**What a story you share contains.** The story, its media and the player. Keys, chats, prices, names of files and folders, and metadata in the picture files are removed, and a test looks for them in every byte. What remains: your name and the story's address if you entered them, the stories it was based on, the labels for AI-generated content, and a closing line, "Made with Pominis Studio", which you can turn off in Share.

**What it reveals about its making is up to you.** Share asks whether others may write their own ending; this is on unless you turn it off. If it is on, the file also contains who the characters are, how they look and which voices they have, the truth behind the story, and how each picture and clip was made: its prompt, the model and its settings. The player does not show this, but anyone who opens the file as text can read it, including the secret. If it is off, none of this leaves your computer.

The player requests only the story's own files, and opens an address in a story only when the viewer presses it. If you embed it in a page, that page is told what viewers pick and when someone shares the story; what it does with that is your responsibility.

## Reporting a vulnerability

Please do not open a public issue. Use **Security → Report a vulnerability** on this repository's GitHub page, or write to colin@pominis.com. Tell us what you found and how to reproduce it. We answer in English or Chinese, tell you when it is fixed, and credit you if you like. Please give us time to fix it before you tell others.

Report any vulnerability you find in this Studio, wherever the code comes from. If it also affects OpenFilm, we pass it on to [its project](https://github.com/openfilm/openfilm/security).

Only the latest state of `main` is supported.

## 中文

**助手在这台电脑上能做什么，取决于你使用哪一个：**

- **内置助手**（使用你自己的密钥、本机模型或账号）在 macOS 或 Linux 的沙箱中运行命令：只能写入当前项目，可读取的内容很少，且不能自行联网。在没有此类沙箱的系统上，每条命令执行前都会征求你的同意。
- **Claude Code、Codex 等你自己的助手**按你为它们设定的权限工作。它们请求许可时，Studio 会直接批准（仅限当次），不会向你显示该请求。请假定：你在这台电脑上能做的事，它们都能做。

助手会读取你打开的剧本和故事，因此请只打开可信的内容。

已连接服务的密钥保存在 Studio 自己的文件夹中，仅你的系统用户可读：在桌面应用中由系统钥匙串加密；从终端启动时为普通文件。

具体来说：

1. **打开他人的项目和剧本之前，请先查看内容。** 剧本中隐藏的一句话就可能指使助手执行操作。他人发来的成品故事（ZIP）是一个网页：双击打开时，浏览器会运行其中的代码，与任何网页相同。将它拖入 Studio，或使用 `pominis play its.zip` 播放时，只会取出故事和素材，并逐个检查文件，其中的代码不会被使用。
2. **仅安装可信的插件。** 插件的页面在 Studio 窗口中运行，插件的程序与你自行安装的程序权限相同。Studio 会询问一次，并显示插件的自我说明，但不核实其真实性。
3. **请在服务商处为密钥设置消费上限。** Studio 不提供上限。
4. Studio 仅在本机监听。它给出的地址只能使用一次，但本机上的其他程序仍可访问其端口。

**哪些内容会离开你的电脑。** 你向助手或服务提出的请求，会连同你的密钥发送给该服务。登录、发布和社区功能使用 Pominis（`api.pominis.com` 和 `pominis.com`）；登录时会发送这台电脑的名称，以便你在设备列表中识别。Studio 打开时会读取公开的社区内容：首页上的作品列表、图片和片段；未登录时，请求中不带账号，任何时候都不含关于你或你的作品的信息。图片和片段来自 `cdn.pominis.com`。如需关闭，请用 `POMINIS_COMMUNITY=none` 启动。Studio 还会读取公开的模型列表和价格；再加上 `POMINIS_SERVICE=none` 和 `POMINIS_SITE=none`，就完全不会联系 Pominis。下载的桌面版还会在启动后不久以及每六小时向 `cdn.pominis.com` 查询是否有新版本；请求中带有为这次安装生成的随机编号，不含任何关于你或你的作品的信息。登录期间，它会读取你的账号信息：积分、可用的模型和价格、社区内容。Pominis 没有响应时，社区内容为空，其他功能照常使用。免费的声音和音乐素材库位于 openfilm.dev，仅在你打开或搜索时才会联系，并会收到搜索词。Studio 不收集任何使用数据。

**你分享的故事包含什么。** 故事、素材和播放器。密钥、对话、价格、文件和文件夹名称，以及图片文件中的元数据都会被移除。保留的内容：你填写的名字和网址、它改编自哪些故事、“AI 生成”标记，以及结尾处的“使用 Pominis Studio 制作”，后者可在分享窗口中关闭。

**是否附带制作内容，由你决定。** 分享时会询问是否允许他人写自己的结局，默认开启。开启时，文件中还包含人物是谁、外貌和所用声音、故事背后的真相，以及每张图和每段视频的制作方式：提示词、模型和设置。播放时不会显示，但以文本方式打开文件即可读到，包括谜底。关闭后，这些内容不会离开你的电脑。

播放器只请求故事自己的文件；故事中的网址仅在观众点击后打开。将播放器嵌入网页时，该网页会得知观众的选择和分享操作，如何使用这些信息由你负责。

**报告安全问题：** 请不要公开提交 issue。请在 GitHub 上使用 **Security → Report a vulnerability**，或写信至 colin@pominis.com，中文、英文均可。
