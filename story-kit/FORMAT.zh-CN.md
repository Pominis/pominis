# <!--name-->Pominis Story format<!--/name-->，第 1 版

[English](FORMAT.md) · **简体中文**

可以玩的故事：用文字、图片或视频讲的场景，加上选择、变量和结局。它只是数据，人、工具和 AI 都能读、能写、能检查。还没有人玩之前，程序就能证明：没有观众会卡住。一个故事可以慢慢长大，不用重写：先是文字，再加图片、音乐和配音，最后在要紧的地方换成视频。

本文以[英文版](FORMAT.md)为准。同一个文件夹里还有：[`story.schema.json`](story.schema.json)（第 2、3、5、9 节的字段名、类型和必填项）、第 8 节说的[样例答案](fixtures)，以及检查、播放、打包故事的[三个命令](README-zh-CN.md)。

## 从这里开始

下面是一个完整的故事。播放器放一个场景，问一句，再按回答往下走。

```json
{
  "format": "interactive-story", "formatVersion": 1,
  "episode": { "title": "The door", "aspect": "9:16" },
  "languages": { "default": "en" },
  "people": [ { "name": "ADA" } ],
  "variables": { "key": { "type": "bool", "initial": false } },
  "start": "hall",
  "nodes": {
    "hall":  { "kind": "scene", "title": "A knock at night", "text": "Rain. Three slow knocks.\nADA: Who is there?", "next": "c1" },
    "c1":    { "kind": "choice", "prompt": "Who is it?", "timer": 10, "default": "wait",
               "options": [
                 { "id": "look", "label": "Look through the window", "to": "yard", "do": [ { "set": "key", "to": true } ] },
                 { "id": "wait", "label": "Stay quiet", "to": "dark" } ] },
    "yard":  { "kind": "scene", "title": "A key on the step", "next": "b1" },
    "dark":  { "kind": "scene", "title": "The knocking stops", "next": "b1" },
    "b1":    { "kind": "branch", "cases": [ { "if": { "var": "key", "is": "==", "value": true }, "to": "open" } ], "else": "alone" },
    "open":  { "kind": "ending", "title": "The open door" },
    "alone": { "kind": "ending", "title": "Alone" }
  }
}
```

**写一个故事**：节点的名字自己起，写上 `start`，再用 `next`、`to`、`else` 一个连一个，直到每条路线都走到一个 `ending`。**scene（场景）**给人看东西，**choice（选择）**提问，**branch（分支）**自己决定。这样就是一份*草稿*：播放器能放；告诉检查器这是草稿，它也收。

**加上图片和声音**：把文件放在旁边，按场景写上名字（第 5 节）。这样它就是一个*包*：一个文件夹或 ZIP，里面有 `manifest.json`，也就是草稿再加上 `storyId`、`clips`（可以是空的）和 `files`。第 11 节有两个小例子。

**播放一个故事**，几百行程序就够：
1. 读 `manifest.json`，第 4 节说要拒绝的就拒绝。每个变量取它的 `initial`。
2. 走到 `start`。到每个节点：先判断它的条件，再记下“来过”，再执行它的 `do`。然后
   - 场景：放它的视频；或者一行一行地放文字、配上图片；或者用一张卡片放文字。然后去 `next`；
   - 选择：列出能选的选项，等观众选或者时间到，执行选项的 `do`，去它的 `to`；
   - 分支：去第一个成立的条件，都不成立就去 `else`；
   - 结局：显示标题和小结，说出故事是谁的（第 8 节），并且可以再玩一次；
   - 其他：显示它的 `fallback` 文字，按那里写的结果往下走。
3. 场景开始时，用状态的一份副本穿过后面的分支往前看：如果接下来是带倒计时的选择，它就在这段视频的末尾打开。到了那一刻，再真正走一遍。

播放器还必须做什么、可以不做什么，见第 8 节。

---

“必须”和直接陈述的句子是规则。“应该”是建议，“可以”由你决定。

## 1. 原则

1. **只有数据。** 没有代码，没有 HTML，没有放在别处的东西。故事里的网址是给观众自己去点的，播放器从不自己去读。所有文字都是纯文字。不靠任何人的服务器也能播放。
2. **同样的输入，同样的故事。** 两个播放器，同一个故事，观众做同样的事，就走过同样的节点，得到同样的变量和结局。图片、音乐、配音和声音永远不决定任何事。
3. **可以检查。** 程序能走遍格式允许的每一种状态，也包括播放器不认识某种节点的情况。

## 2. 清单文件

`manifest.json` 是一个扁平的 JSON 对象，用 UTF-8 写。同一个对象里，一个名称不能出现两次，因为读它的程序只会看到其中一个；文件开头的标记（BOM）略过不读。必填：`format`、`formatVersion`、`episode.title`、`episode.aspect`、`languages.default`、`start`、`nodes`；在包里（schema 里叫 *published*）还有 `storyId`、`clips` 和 `files`。

| 字段 | |
|---|---|
| `storyId` | 这是哪一个故事：`[a-z0-9]{4,64}` |
| `series` | `id`（写法同下面的 id）、`title` |
| `episode` | `title`、`aspect`（`9:16` 或 `16:9`）；可选 `id`（写法相同）、`number`（整数）、`synopsis`、`genre`（这是什么作品，一两个词，写在标题上面：“童话”）、`next`（下一集的 `storyId`） |
| `languages` | `default`；可选 `text`：播放器可以提供的语言，`["en", "zh-Hans"]` |
| `url` | 在哪里能玩这个故事 |
| `credits` | `author`；`url`，作者自己的网页；`remix`，别人可不可以改；`license`（SPDX 编号或网址）；`ai`：`none` · `assisted` · `generated`；`sources`：里面用了谁的声音、音乐和图片，一个列表，每样有 `name`，有的话再写 `by`、`license`、`url`；`tool`：用什么程序做的，`name` 和 `url`，作者愿意说才写；这两样播放器都在结局之后列出来 |
| `parents` | 它是从哪些故事来的 |
| `cover` | 这一集的封面图，`images/` 里的一个文件 |
| `seconds` | 最短和最长的路线各要多久，`[76, 137]`，由打包工具量出来，写在封面上用。可以绕圈的故事，算到达每个结局最短的路线 |
| `people` | 谁在说话，一个 `name` 的列表（第 3 节） |
| `start` | 除结局以外的任何节点 |
| `notes` | 给接着写的人看的（第 9 节） |
| `$schema` | `story.schema.json` 在哪里，给文本编辑器用；播放器和检查器不看它 |

- **是哪一个故事。** `storyId` 只生成一次，是随机的（十个字符就够）；每一份拷贝、以后的每一版都不变，标题改了也不变。谁把它改编成自己的故事，就给自己的那个生成新的，并在 `parents` 里写上原来的。播放器靠它找回观众看到的地方，别人写的结局靠它回家（第 9 节）。
- **是谁的。** Bo 给 Ada 的故事多写了一个结局：
```json
{ "storyId": "bo7k2door5", "url": "https://example.org/bo/door/",
  "credits": { "author": "Bo", "remix": true, "ai": "assisted" },
  "parents": [ { "storyId": "door01", "title": "The door", "author": "Ada", "url": "https://example.org/ada/door/", "options": ["c1.d"] } ] }
```
  - `remix`：`true`，别人可以改这个故事，比如写自己的结局，写好的也可以发给别人，只要在 `parents` 里写明从哪里来。`false`，先问作者。不写，就是没有人说过，也要先问。给观众看的话是：“你可以写自己的结局。”`license` 是法律上的说法；它允许得更少时，以它为准。
  - `parents`：整条来历，最早的故事在最前面，最后一个是被改的那一个；最多 100 个。谁改了一个故事，就把它加在这里，原有的都留着，再把作者的名字和网址换成自己的。只有 `title` 必填。`options` 是新写的部分从这个故事的哪些选项开始，写法和 `picked` 一样（第 4 节）；哪天某个选项没有了，也不算错。
  - 网址（`url`）以 `https://` 开头，最多 500 个字符，照浏览器写出来的样子：没有空格，ASCII 以外的字要编码。
- **文字**（所有标题、简介、作品种类、正文、选项、提示、通知、小结、`lockedText`、`alt`、`author`、评语，消息和 `notes` 里的话）可以是一个字符串，表示默认语言；也可以是“语言 → 字符串”的表，其中必须有默认语言，写法和 `languages.default` 完全一样。选项、`lockedText`、`genre`、角色名，还有 `parents` 和结局里的 `author`，最多 80 个字符，提示、通知、评语和 `alt` 最多 200，其他最多 2,000。
- **观众看到哪种语言。** 故事用它 `languages` 里的一种语言来讲，默认语言排第一，然后是 `text`，按写的顺序。播放器先拿观众最熟的语言去找：标签一样的；没有，就找同一种语言、同一种文字的（`zh-TW` 和 `zh-Hant` 是一种写法，`zh` 和 `zh-Hans` 是一种写法，按 Unicode 的 likely subtags）；再没有，就找同一种语言的。都没有，就换观众第二熟的语言再找；最后用默认语言。单独的一段文字也按这三步找，没有的用默认语言；两个一样近时，先取默认语言，再取字母顺序在前的。不分大小写。
- **id**（节点、选项、结果、变量、枚举值、音乐）：`[a-z][a-z0-9_]{0,31}`；选项不能叫 `timeout`，音乐不能叫 `silence`。
- **`variables`**：`"trust": { "type": "int", "initial": 0, "min": 0, "max": 10 }`（整数，上下限最多相差 10,000）、`{ "type": "bool", "initial": false }`，或 `{ "type": "enum", "initial": "none", "values": ["none", "police"] }`，有 2 到 32 个值。
- 变量上的 **`carry`**：`"out"`（交给下一集）、`"in"`（从上一集接过来）或 `"both"`，按变量的 id 对应。一集在结局处交出，结局之后的内容也会交出（断掉的路线什么都不交出）；一集接过来的，是同一个 `series.id` 的另一集最后交出的值，重看时接过来的还是同样的值。没有值、类型不对、枚举里没有这个值，就用 `initial`；`int` 会被收进上下限。
- **系列。** 每一集都是独立的故事，有自己的文件、`storyId`、开头和结局，可以单独播放。把它们连在一起的，是每一集里相同的 `series.id`；它和 `storyId` 一样，只随机生成一次，因为两个系列的 `id` 相同时，会互相交出变量的值。下面是两集，只写和这件事有关的部分：
```json
[ { "storyId": "harbour1", "series": { "id": "k3v9w2qd", "title": "The harbour" },
    "episode": { "title": "The letter", "aspect": "9:16", "number": 1, "next": "harbour2" },
    "variables": { "trust": { "type": "int", "initial": 5, "min": 0, "max": 10, "carry": "out" } },
    "nodes": { "e1": { "kind": "ending", "title": "The boat leaves", "continues": true } } },
  { "storyId": "harbour2", "series": { "id": "k3v9w2qd", "title": "The harbour" },
    "episode": { "title": "The island", "aspect": "9:16", "number": 2 },
    "variables": { "trust": { "type": "int", "initial": 5, "min": 0, "max": 10, "carry": "in" } } } ]
```
  - 有 `"continues": true` 的结局之后，故事还会继续。接到哪里，先看这个结局自己的 `next`，没有就看 `episode.next`：写的是 `storyId`，从不写网址。那一集放在哪里、有没有发布、要不要付费，都不写在文件里，由播放故事的地方决定。打不开那一集的播放器只说“未完待续”，不提供别的。
  - 第二集开始时的 `trust`，就是第一集结束时的值；没看过第一集的人，用 `initial`。交给下一集的只有变量。后面的一集需要知道之前的哪个选择，就让那个选项写进变量（`do`）。
  - 这些值属于观众：播放器把它们留在设备上，外面的网页也会收到（`variables`，第 6 节）。
- **`x`** 可以放在任何字段固定的对象上，里面写什么都行，给工具用；播放器不看它。每个节点都可以有 **`title`**，用在卡片、地图和列表上；结局必须有。省略一个字段时不能写 `null`。
- 上限：2,000 个节点、200 个变量、200 个人物、100 个 `parents`（每个最多 100 个 `options`）、20,000 个文件、清单 8 MiB；对象和列表一层套一层最多 100 层，清单本身算一层，`x` 和 `config` 里面的也算。

## 3. 节点

**场景。**
```json
{ "kind": "scene", "title": "The dinner", "text": "MOTHER: Who invited her?", "music": "rain", "do": [], "next": "c1", "choiceAt": "tail" }
```
有**视频**就放视频；没有视频、有**图片**就放图片，文字一行一行地走；都没有就用一张**卡片**放标题和全文（视频和图片写在哪里，见第 5 节）。
- 文字的**行**：两个换行（`\n`）之间的内容，去掉首尾空白；空行不算。有图片没有文字的场景，算有一行空的。
- **谁在说话**，写在 `people` 里：`[ { "name": "Mr. Lee" }, { "name": { "en": "The father", "fr": "Le père" } } ]`。一行以其中一个名字开头（哪种语言的都算），后面也许有 `(how)`，再是冒号（`:` 或 `：`）和话，这一行就是那个人说的；它们之间有没有空格都一样。冒号前面的部分单独显示，照原文的写法。别的人都不说话：其他的行原样显示，列表是空的就每一行都原样显示。名字逐字比较，按 Unicode 的 NFC 形式，不看只改变书写方向的记号。
- **没有 `people`** 时，由名字的样子决定，每个播放器都一样：`NAME: words` 和 `NAME (how): words` 里，冒号前面的部分单独显示。名字不算 `(how)` 最多 24 个字符，里面没有以小写字母开头的词，也没有 `( ) （ ）` 和 `. , ; : ! ? " “ ” 。 ， ； ： ！ ？ 「 」` 这些符号。冒号后面有一个空格（用 `：` 时不需要），接着的话不以 `" “ 「 『` 开头。其他的行原样显示。这样认得出 MOTHER 和林夏，认不出 Mr. Lee 和 le père；在没有大写字母的语言里，还会把“墙上写着：”当成一个人。写了 `people` 就什么都不用猜。
- **括号里的话**，`( )` 或 `（ ）`，是写给画故事和配音的人的。有人说的一行里，`(how)` 和话中间的括号都不显示：`ADA (quietly): Go. (She turns away.) Now.` 这一行，观众看到的是 Ada 的名字和“Go. Now.”。没有人说的行，括号照样显示。
- **只看不念的一行**，整行就是一个括号：`(She puts the letter into her glove.)`。有图片时，画面上不出字，因为图里看得到；它停 2 秒就自己往下走，一行一行点着看的观众也一样；有配音时，和其他行一样，配音结束后再往下走。在卡片上照样读出来，去掉括号。有人的话里只有一个括号，`ADA: (She nods.)`，就只显示名字，过了它的阅读时间（第 4 节）自己往下走。
- `music`：从这里开始放的音乐，写 `music`（第 5 节）里的名字；`"silence"` 是安静；不写，就继续放正在放的，再写同一个名字也是继续。有名字没有声音，就是安静。
- `choiceAt`：`tail`（默认）让后面的选择在这个场景的视频末尾打开，`end` 是放完以后再打开。

**选择。**
```json
{ "kind": "choice", "prompt": "Everyone is looking at you.", "timer": 10, "default": "b",
  "options": [
    { "id": "a", "label": "Stand by her", "to": "s2a", "do": [ { "add": "trust", "by": 10 } ], "notice": "She will remember that" },
    { "id": "b", "label": "Wait", "to": "s2b" },
    { "id": "c", "label": "Show the ledger", "to": "s2c", "if": { "var": "ledger", "is": "==", "value": true },
      "otherwise": "locked", "lockedText": "You have not found it yet" } ] }
```
- 1 到 6 个选项。任何观众走到这里，至少有一个能选：检查器会证明这一点；播放器如果一个都找不到，就以 `no_option` 停下。`if` 不成立的选项，按 `otherwise` 处理：`hidden`（默认，不显示）或 `locked`（显示，但不能选）。
- `timer`：2 到 60 的整数秒。不写，就一直等观众。
- 有倒计时，就必须在这两样里正好有一样：`default`（一个没有 `if` 的选项），或 `"timeout": { "to": …, "do": [] }`，来不及选时单独的一条路线。没有倒计时，`default` 不起作用。
- 选项上的 `place`：它的按钮中心在画面上的位置，`[0.7, 0.4]`，从左、从上算起，占整张画面宽和高的比例。按钮和它的文字一样大。播放器就算裁掉了画面的边，也按整张画面来算；为了让按钮看得见、不压住别的按钮，只移动最少的距离。没有写位置的选项，由播放器来放。一个有位置的选项、`timer` 为 2、再加一个 `timeout`，就是“及时点到那扇门”。
- 用选择的 id 命名的视频，会在画面本该静止时一遍一遍地放。
- `notice` 在选完之后显示一小会儿。

**分支。** `cases`（可以一个都没有）里第一个成立的算数，否则走 `else`（必填）。它不花时间。

**结局。** `title`，可选 `summary`，还有：
- `author`：这个结局是谁写的，要播放器说出来时才写：比如作者把别人写的结局收了进来。
- `do`：改变，进入这个结局时执行，和场景一样。这样结局就能告诉下一集，这一集是怎么结束的：`"do": [ { "set": "ended", "to": "e1" } ]`，变量上写 `"carry": "out"`。它的 `remarks` 的条件在这之前判断；它的 `after` 后面的内容知道这些改变。
- `hidden`：没有走到之前，会列出结局的播放器把它计入总数，但不列出来。
- `"continues": true`：这一集完了，故事没完。播放器写“未完待续”，并给出结局自己的 `next` 里的那一集（一个 `storyId`，只有这种结局才有），没有就用 `episode.next`，前提是它能打开那一集。
- `"setback": true`：不是结局，而是断掉的一条路线，比如主角死了。播放器不把它算进结局，应该先给出“回到上一个选择”，在地图上也用不同的样子。它没有 `do`、`hidden`、`continues`、`next`、`remarks` 和 `after`。
- `remarks`：最多 9 条 `{ "by": "Mara", "text": "You waited for me.", "if": … }`，角色怎么看这位观众。走到结局时条件成立的前三条，按这个顺序和结局放在一起。
- `after`：一个扩展节点，或者通向扩展节点的分支。后面的一切叫*结局之后*。里面只有分支和扩展节点，别的地方都不能通进来，没有 `to` 的结果就此结束。它是一个**邀请**：结局上有一个不起眼的入口，观众打开之前，里面的节点一个都没有进入，什么都没有改变。打开之后，有 `to` 的结果会马上往下走，里面没有任何东西会自己往下走。

**扩展节点。** 其他任何东西，比如一个小游戏。
```json
{ "kind": "com.example.lock", "version": 1, "config": { "code": 47 },
  "outcomes": { "open": { "to": "s5", "do": [] }, "shut": { "to": "s6" } },
  "fallback": { "outcome": "open", "text": "The lock gives way." } }
```
- 种类名是你拥有的域名倒过来写，再加一个名字。`std` 属于本格式。
- 它以 `outcomes` 里正好一个结果结束，这是它影响故事的唯一方式。在“结局之后”以外，每个结果都有 `to`。
- `fallback`：播放器没有这个种类的这个版本时，有视频就放一次节点的视频，没有（以及在“结局之后”里一律）就像没有标题的卡片一样显示 `text`，然后当作报告了 `outcome`，继续往下走。

**`std.message`** 是格式自带的：一个角色有话要说。它只出现在“结局之后”。
```json
{ "kind": "std.message", "version": 1,
  "config": { "character": "Mara", "message": "Same train tomorrow.",
              "replies": [ { "id": "come", "label": "I will be there", "answer": "Don't be late." },
                           { "id": "refuse", "label": "And if I don't come?" } ] },
  "outcomes": { "come": {}, "refuse": {} },
  "fallback": { "outcome": "come", "text": "Mara: Same train tomorrow." } }
```
1 到 3 个回复，每个回复对应一个同名的结果；`answer` 可以没有。观众主动去找她：结局上用观众的语言写着“和 Mara 说句话”，节点的图片是她的脸，打开以后消息才出现。选了回复，就报告结果并进入它的 `to`；回答一直看得到。没有回复就关掉，就没有结果；可以再打开，那时不会重新进入任何节点。

## 4. 故事怎么走

**条件**：`{ "all": [c…] }` · `{ "any": [c…] }` · `{ "not": c }` · `{ "var": v, "is": op, "value": x }` · `{ "var": v, "is": op, "other": w }` · `{ "visited": node }` · `{ "picked": "c1.a" }`
- `op`：`==` `!=`，`int` 还可以用 `<` `<=` `>` `>=`。两边类型相同，两个枚举的 `values` 也相同。不能有空列表；最多 8 层、100 个部分，组也算。
- `picked`：那个选项、那个结果（`x1.open`）或那次超时（`c1.timeout`，只限有 `timeout` 的选择）**曾经**发生过，就成立。

**改变**：`{ "set": v, "to": x }` · `{ "add": v, "by": n }`（n 是整数，可以是负的），都可以加 `"once": true`（每次游玩最多一次）。可以作为 `do` 写在场景、结局、选项、结果和 `timeout` 上。一列改变按顺序执行；每一步的结果都收进 `min` 和 `max`。

**状态**：当前节点、变量、来过的节点、曾经选过的选项和结果、用掉的 `once` 改变、正在放的音乐。

1. **进入节点**：判断它自己的条件 → 记进 `visited` → 执行它的 `do`。
2. **往前看**不改变任何东西：播放器可以提前载入后面的内容，但要到下一个选择打开或者场景结束时才进入。
3. **选择什么时候打开**：在前面视频的 `max(0, 长度 − timer)` 处；场景写了 `"choiceAt": "end"` 或者没有倒计时，就在视频结束时；图片或卡片之后，是最后一行或卡片结束时；前面没有场景，就马上在当前画面上打开。它在整个倒计时里都开着；视频先放完，就停在最后一帧，或者循环放选择的视频。哪些选项能选，在打开的那一刻决定。
4. **跳过选择**：只有一个选项会被*显示*，有倒计时，又没有 `timeout`。如果下一个选择在同一个场景上打开，就在那时取这个选项，否则在场景结束时取；总是在判断它后面的选项之前。
5. **选了**，或者时间到：记下来 → 执行它的 `do` → 马上进入目标。
6. **扩展节点**报告一个结果：记下来 → 执行它的 `do` → 进入它的 `to`。

**时钟。** 有视频的场景，长度是 `clips[id].seconds`，永远不用解码器报的。画面暂停或载入时，倒计时停住。时间到之前的选择都算。按这个时钟，选择打开后的头 0.3 秒里的点击不算。

**图片和卡片**会等观众：点一下往前走一行，从最后一行（或卡片）走到后面，并结束这一行的配音。播放器提供退回一行时，那一行重新开始；第一行之前没有可退的。有配音的行，在配音结束 0.5 秒后自己往下走，静音也一样；放不出来的配音当作没有。观众可以让一切**自己往下走**：这时没有配音的行或卡片停留它的**阅读时间**，1.5 秒，再加名字（连同 `(how)`）和话语每个字符 0.06 秒，卡片是标题和正文，都照写的算，括号也在内（汉字、假名和谚文一个算三个），从它出现或者从观众打开这个开关时算起。没有倒计时的选择还是会等。只有当故事有正文语言的配音时，才应该一开始就这样。

**音乐**循环播放，跨过剪切、选择和结局继续；故事暂停或载入时停住，跟故事一起静音。画面上有视频时它低 8 dB；有配音的行，或者写了 `spoken` 的视频，低 12 dB；视频自己带着 `music` 时，听不到它。结局的文字出来以后，过一会儿可以让它淡出。

**回去**：回到一个场景，就以进入它之前的状态重新进入。回到一个选择，就像没有选过一样再问一次，并且从通向它的那个场景开始：同样重新进入那个场景，选择马上打开；播放器也可以从稍早一点开始，那就晚一点打开。前面没有场景的选择（故事从它开始，或者紧跟在另一个选择后面），就重新进入它自己，状态和当时进入它时一样。之后选过的都忘掉，条件和 `picks`（第 6 节）都是这样，声音和配音也停下。*上一个选择*是最后离开的那一个，不管是选了还是时间到了。拖动进度只在当前视频里，不超过它的选择打开的地方。

**改天接着看**：提供这个功能的播放器，记下当前场景、在它之前选过的，以及在它之前的扩展节点得出的结果（在断掉的路线上：上一个选择之前的场景），不显示地把这些重新做一遍，再从那个场景开始。玩了多久（`ms`，第 6 节）从那个场景开始时的数接着算：离开之前在这个场景里玩的不算。（路线断掉，而那个选择和断掉的地方之间还有场景：从断掉时的数接着算。）从头开始也不会失去什么的时候，什么都不记：在第一个场景里（除非在它之前已经有过选择），和在没有断掉的结局上。播放器也可以从观众停下的那一行接着放，视频则从停下的那一秒（稍往前一点）接着放，这时第一个场景也记；其他的都不变。如果因为故事改过，这些选择不再走到那里，就只能从头开始。

**循环**是允许的。连续超过 100 个分支和被跳过的选择，播放器就以 `instant_loop` 停下。

**播放器在第一个场景之前拒绝**：别的 `format`，和更高的 `formatVersion`。它也应该拒绝不符合 schema 的；不认识的字段和过长的文字，它不理会。其余是检查器的事；检查不通过的故事，播放器怎么做没有规定。

## 5. 包

```json
{ "clips":    { "s1": { "file": "clips/s1.mp4", "seconds": 30.125, "captions": { "en": "subs/s1.en.vtt" } } },
  "pictures": { "s2": [ { "file": "images/s2-1.jpg", "alt": "An empty platform" },
                        { "file": "images/s2-2.jpg", "video": "clips/s2-2.mp4", "from": 3, "at": 0.5, "dissolve": true },
                        { "file": { "en": "images/note-en.jpg", "zh": "images/note-zh.jpg" }, "from": 4 } ],
                "m1": [ { "file": "images/mara.jpg" } ] },
  "music":    { "rain": { "file": "audio/rain.m4a", "seconds": 24 } },
  "sounds":   { "s2": [ { "file": "audio/door.m4a", "from": 3, "at": 0.5 } ] },
  "voices":   { "s2": { "en": [ null, "audio/s2-en-2.m4a", null, null ] } },
  "files":    [ { "path": "clips/s1.mp4", "bytes": 5650000, "sha256": "…", "seconds": 30.125 } ] }
```

| 文件夹 | 文件 |
|---|---|
| `clips/` | `.mp4`：H.264，最高 High 4.1，8 位 4:2:0，声音 AAC-LC 48 kHz，索引在前；没有声音的视频带一条无声的音轨。图片的 `video` 不需要音轨，最大 20 MiB |
| `subs/` | `.vtt`：只有纯文字和换行的 WebVTT，最大 1 MiB |
| `images/` | `.jpg`、`.png`、`.webp`，最大 10 MiB |
| `audio/` | `.m4a`：AAC-LC，最大 20 MiB |

- **视频**属于场景、选择和扩展节点，按 id 写。`captions`：每种语言一个文件。观众看到的是他们给字幕选的语言，一开始就是讲故事的那种；某段视频没有这种语言，就用默认语言，再没有，就用字母顺序在前的那种。
- **有人说话的视频**要写明说的是哪种语言：`"spoken": "en"`。用另一种语言看故事的观众，如果这个场景有那种语言的 `pictures` 和 `voices`，看到的就是图片，不是这段视频。`"music": true`：音乐已经在视频里。`captionLook`：字幕的样子，`all` 是全部，单独几条按它们在所说语言的字幕文件里的序号写：`{ "all": { "scale": 1.2, "color": "#ffd166" }, "own": { "2": { "italic": true } } }`。我们的播放器认得哪些，schema 里写着；每个播放器能显示多少就显示多少，其余的略过。
- **图片**属于场景，按 id 写；或者属于一个 `std.message`，作为那个人的脸。每张图一直停到下一张，在选择下面和结局后面也是；卡片没有图。`from`（不写是 1）是它随哪一行出现，从 1 数起；`at`（不写是 0）是那一行的比例，0 到 1：`0.5` 就是这一行过了一半。每张都必须比前一张晚，第一张从第 1 行开头就在。图片直接切入，写 `"dissolve": true` 就用 0.4 秒叠化在前一张上。`alt` 说明画面是什么。
- **图片可以动**：`video` 是一段短片，开头正好就是这张图。图片出现时它开始放，放一次，停在最后一帧，直到下一张。它不决定任何事：没有哪一行因为它变长或变短，写了 `stays` 才例外；它如果有声音，也听不到。故事暂停时它也停住；退回一行，如果它是随那一行来的，就重新开始。所以一张脸可以说任何语言：话在 `voices` 里，动的只是画面。视频还看不到时、放不了时、观众要求少一些动态时、在封面上和作为脸时，显示的都是 `file`。
- 有 `video` 的图片可以写 `stays`：这段短片要看满这么多秒，最多 600。从图片出现时算起，看满了，它随着出现的那一行才自己往下走；点一下马上就走。
- **口型和声音**（建议）：短片随一行的开头出现，而这一行有配音，两样就应该一起开始，先准备好的等另一个。差二十分之一秒就看得出来。
- **静图**可以慢慢地动（建议），这样用图片讲的场景不像放幻灯片。我们的播放器让第一张推近（6 秒放大 12 %），下一张横移（放大 12 %，4.5 秒移过宽度的 9 %），第三张拉远（4.5 秒从放大 12 % 退到 3 %），然后都慢下来。叠化进来的图片，接着前一张的动作走。故事暂停时，或者观众要求少一些动态时，都不动。
- **`at` 按什么算**：按这一行配音的长度，用正在听的语言（不算后面的半秒）；没有配音就按它的阅读时间（第 4 节），只看不念的一行按它停留的 2 秒，哪怕这一行之后还在等人点。
- **图片的 `file`** 可以是“语言 → 文件”的表，用在信和手机屏幕上；取哪个和文字一样，其中必须有默认语言。它的 `video` 和 `cover` 也可以。
- **声音**在场景的图片上放一次，铃声、关门、划火柴，每种语言都一样：`from` 和 `at` 与图片相同，顺序随意。一个声音会放完，也会放过下一行或下一个场景；它跟故事一起暂停、一起静音。
- **一个地方自己的声音**，雨、大厅、安静的房间，是带 `"loop": true` 和 `seconds`（一圈有多长）的声音：`{ "file": "audio/hall.m4a", "loop": true, "seconds": 12.032 }`。它从自己那一行开始一圈一圈地响，选择打开时、结局后面也在，直到来了一个没有它的场景；下一个场景用的是同一个文件，就不断开。同时只有一个：最后开始的那个。旧的播放器只放一次。
- 点一下往前走，就略过这一行里还没来的东西，但是下一行、选择或结局开始时，画面是没有人点的话会在那里的那一张。退回一行，就重新开始那一行。等在某种语言没有的行上的东西，永远不会来。
- **音乐**：从 0 到 `seconds` 的一段循环。
- **配音**：语言的写法和正文里完全一样，这种语言的正文有几行就写几项，没有人说话的写 `null`。
- 只有用图片讲的场景才有声音和配音；视频有它自己的，卡片没有。
- **响度**写在文件里。播放器用同一个音量放所有东西，只降低音乐。说话应该在 −14 LUFS 左右，耳语按需要更轻，音乐在 −20 左右，一个地方自己的声音在 −40 左右。
- 图片和视频**铺满播放器的画面**：形状不合的部分从边上裁掉，两边一样多。手机比 9:16 更长，所以播放器可能从左右各裁掉画面宽度的十分之一，而且文字常常压在下面三分之一：脸、字和要点的东西都别放在那里。
- 打包工具在重写视频时，保留来源和 AI 生成的标记（标签、XMP、C2PA）；签名的标记不再相符时要说出来。
- **文件名**：路径的每一段用 `[A-Za-z0-9._-]`，不以点开头，整条路径最多 120 个字符，不分大小写不能重复，也不用 Windows 保留的名字。
- `files` 列出除 `manifest.json` 以外的所有文件；播放器不需要它。声音和视频上的 `seconds` 是它有多长：由打包工具写上，播放器不用先打开配音，就知道一行的一半是多久。真正听到的长度更算数。

它是一个**文件夹**（服务器应该支持 Range 请求），或者那个文件夹的 **ZIP**，里面的视频、图片和声音不再压缩；电脑自带的压缩功能会把所有文件都压一遍，所以接收 ZIP 的程序也可以接受压缩过的。检查器拒绝：指向外面的路径、列出却不存在或大小、哈希不符的文件、同名的两个文件、加密、链接、解压后大出许多倍的媒体，以及和表里说的不一样的图片 `video`，按文件本身判断，不按名字。播放器不向包以外要任何东西。

## 6. 放进别人的网页

```html
<iframe src="player/?story=../my-story/" title="My story" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>
```
框架里的播放器用 `postMessage` 告诉外面的网页发生了什么：`{ "format": "interactive-story", "formatVersion": 1, "storyId": …, "name": …, … }`，有这些名字和字段：

| `name` | 字段 | 什么时候发 |
|---|---|---|
| `ready` | | 一次，故事被接受时 |
| `node` | `id` | 每进入一个节点，分支也算；回去之后再进也算 |
| `choice` | `id` | 选择打开时 |
| `pick` | `choice`、`option`、`by`、`ms` | `by`：`viewer` 或 `time`；走了超时那条路线时 `option` 是 `timeout`；`ms` 从选择打开算起。被跳过的选择发 `node` 和这个，`by` 是 `only`，`ms` 是 0，但不发 `choice` |
| `outcome` | `node`、`outcome`、`fallback`、`variables` | `fallback`：true 或 false |
| `end` | `ending`、`picks`、`variables`、`ms` | 进入结局时；断掉的路线带 `"setback": true` |
| `sent` | `ending` | 观众在那里把故事发给了别人：用手机分享了，或者复制了网址 |
| `error` | `code` | `load`：故事读不到或被拒绝；`no_option`、`instant_loop` |

`variables` 里是 `carry` 为 `out` 或 `both` 的变量；`picks` 是每个选择最后一次的结果，被跳过的和 `timeout` 也在内；结局时的 `ms` 是从故事开始算起玩了多久：选择算在内，暂停和载入不算，往回走不会减少，改天接着看就接着算（第 4 节）。“结局之后”改变的东西随 `outcome` 到来，所以网页保留最后收到的 `variables`，断掉的路线发来的不算。

有了 `web-share`，观众在手机上就能把故事发给别人。网页应该检查 `event.source` 是不是它自己的那个框架。播放器不听任何消息，所以没有网页能改变故事。

## 7. 检查

1. **形状**：字段、引用、上限、语言、文件。要求时也收草稿。
2. **每一种状态。** 从 `initial` 开始，也从每一种能交进来、并且有条件会注意到的值的组合开始；试每个能选的选项、每次超时、每个结果和每段“结局之后”。不超过 200,000 种状态的故事，检查器都能走完；如果后面还会问到的东西（变量值、去过的节点、选过的选项）超过 50 样，一种状态可以算作几种。
3. **什么都不做**：按默认选项和超时一直走；等观众不算错。
4. **旧播放器**：每个扩展节点都给出它的 `fallback` 结果。

| 代码 | |
|---|---|
| `dead_end` | 错误：从这里再也走不到结局或断掉的路线 |
| `dead_end_fallback` | 错误：对没有某个扩展的播放器来说是这样 |
| `never_ends` | 错误：什么都不做，会永远走下去 |
| `instant_loop`、`no_option` | 错误：播放器会在这里停下 |
| `never_shown`、`never_available`、`never_taken`（分支的一种情况）、`ending_unreachable`、`always_skipped` | 提醒 |
| `setback_by_default` | 提醒：什么都不选，会在下一个选择之前就断掉 |
| `setback_only` | 提醒：观众可能走到一个地方，前面只剩断掉的路线 |
| `same_either_way` | 提醒：这个选择不管选哪个，接下来都一样，后面还能走到的地方也没有一处问起选了什么 |
| `after_only` | 提醒：一个要交给下一集的变量，只有很多人不会打开的“结局之后”才改变它 |
| `text_gap`、`caption_none`、`caption_gap`、`picture_unused`、`sound_unused`、`music_missing` | 提醒：`languages.text` 里的某种语言，缺了一些要读或要选的字；这段视频里有人说话，而所有视频都没有字幕；别的视频有的字幕，这里没有；图片或声音等着某种语言里没有的一行；音乐有名字，没有声音 |
| `speaker_unknown` | 提醒：一行的开头像是有人在说话，却没有算成谁说的：要么 `people` 里少了这个人，要么冒号后面的字该加引号 |
| `notes_closed` | 提醒：故事带着 `notes`，而 `credits.remix` 不是 `true` |
| `not_fully_checked` | 提醒：到了上限 |
| `shape_unknown_field` | 提醒：写错了，或者故事比检查器新 |
| `shape_…` | 错误，第 2 到 5 节和第 9 节的规则每条一个；`shape_name_twice` 只有读文件原文的检查器才会给出 |

**一个选择有没有用**，也是这样走一遍得出来的。从两种状态往后，只要选得一样，看到的和交给下一集的就一直一样，不管走多远，那么往后就是同一个故事。所以一个变量，只有后面还能走到的地方会读它，或者它会交给下一集，才算数；来不及选，也算一种做法；说一个选择怎么样，观众带着哪种状态走到这里都成立。有人问，检查器就说出每个选择（`choices`；我们的是 `check --json`）：
- `same`：没有任何不同，也就是 `same_either_way`。可以是故意的，喘口气，或者一个玩笑；没有故事会因此被拒绝。
- `seconds`：最多只有这么久看到的不一样，按第 4 节的时钟算；再往后，能遇到的事，不管选了什么都能遇到。`null`：多久由观众决定，或者缺一个长度。`meets`，这里和 `same` 里都有：从哪个地方起全都一样，只有一个这样的地方时才写。
- `later`：它在哪里回来。两个观众在这里选得不一样，又走到同一个地方，以后选得都一样：到了这些选择、场和结局，其中一个看到的不同，或者只有一个走得到。`next`：下一集得到的不一样。
- `endings`：这些结局和断掉的路线，都只有选了其中一部分选项才走得到，路线在那以前没有再汇合过。

一个选择，哪一条都证明不了，就什么也不说。两场的视频或图片、声音和文字都一样，在这里算一场，不管文件叫什么名字。`notice`、接着放的音乐和还停在那里的图片，不算不同。`sameLast` 列出这样的结局：不管从哪条路线来，最后的视频或图片都和另一个结局相同。

## 8. 播放器必须做什么，可以做什么

**必须**，否则同一个故事在两个播放器里结局不同：
- 第 2 到 4 节里下面没有提到的一切；回去和改天接着看可以不做，做了就要照那里说的做；
- 图片、它的视频或声音载入不了，就略过，位置空着，故事继续。视频载入不了可以再试；播放器要说出来，并且等着。

**必须**，因为这是有人做出来的：说出 `author` 是谁、用了 AI（`ai`）；有 `parents` 的故事，还要说出最早那一个的标题和作者，写在封面上，或者写在每个结局上；结局自己有 `author`，就和结局一起说。

**应该**：图片、音乐、配音和声音照第 5 节来；从右往左写的语言，文字从右边开始；观众语言的字幕，直到被关掉；选项是真正的按钮，至少 44 像素高，键盘和读屏软件都够得着；显示还剩多少时间；断掉的路线带人回到选择；集与集之间的 `carry`。

**可以**：故事有 `url` 时，给一个发给别人的办法，没有就什么也不放；`remix` 是 `true` 时，说一句“你可以写自己的结局”，再写上从哪里去写，不是就什么也不说；封面、看过的地图、结局列表、评语、扩展（`std.message` 也算：没有它就显示它的 fallback）、给外面网页的事件、按 `place` 放选项。

[样例答案](fixtures)把同样的话说给程序听：`cases.json` 和 `stories.json` 给出故事、检查器会发现什么，以及按时间给出输入后随之而来的事件、文字行、图片、图片的视频、声音和音乐；`shape.json` 是一个故事，以及每改一处之后哪里错了；`speakers.json` 是十四种语言的文字，每一行是谁说的，检查器会问起谁；`readers.json` 说谁会看到哪种语言。

**不同时候写的故事。** 按第 1 版写的程序，不管是播放器、检查器还是工具，遇到
- 不认识的字段：照常播放，不管它；检查器给出提醒。把故事再写出去的工具要留着它，就像留着 `x`；
- 不认识的节点：用这个节点的 `fallback`（第 3 节）；
- 更高的 `formatVersion`：不开始播放，并说明需要更新的程序；
- 第 1 版更早的故事：和它写成的那天一样播放。

[`story.schema.json`](story.schema.json) 不接受不认识的字段，因为它是给写故事的人用的，写错了好知道。接收别人故事的程序，不因此拒绝。

**版本。** 第 1 版的故事永远能放，在以后的每一个播放器里，走到同样的结局：样例答案今天写的，以后不会改，只会增加。会改变观众走到哪里的字段，只随新的 `formatVersion` 出现；这一版里的新行为是扩展节点；只是多一样可看、可听、可读的字段，可以加进第 1 版，旧播放器不理会它。

**2026 年 12 月 24 日加进来的**（工具包 0.2.0）：故事的 `seconds` 和 `files` 里的 `seconds`；视频的 `spoken`、`music` 和 `captionLook`；图片的 `stays`；最多 100 层；结局的 `do`。最后这一样是上面那条规则的例外：旧播放器走到的结局一样，但交给下一集、交给结局之后的内容的，是改变之前的值。所以让它们用那些值也说得通；检查器本来就都会试。我们的创作台以前把它们写在 `x` 下面（`x.seconds`、`x.spoken`、`x.music`、`x.captions`、`x.stays`）：想照原来的意思放那些文件的播放器，也要从那里读（`older.json`）。我们的播放器一直这么做、这次才写下来的：括号里的话，观众看到哪种语言，路线断掉以后的时间。从这一天起允许的：从停下的那一行接着放。

**2026 年 12 月 28 日写得更清楚的**（工具包 0.3.0）：这一天，只照着这份文字写出了第二个播放器（[`examples/another-player`](examples/another-player)）。写清楚的是：遇到不认识的字段怎么办，同一个名称出现两次，第一行没有可退的，只看不念的一行有配音时怎样，`stays` 管的是哪一行，只看不念的一行过了一半是多久，在结局上什么都不记。播放和以前一样，只改正了我们播放器的两处错误：结局的评语，在这个结局算作 `visited` 之前判断；只有一个括号的卡片，停留它的阅读时间。第 3、4 节一直是这样写的。

**2026 年 12 月 30 日加进来的**（工具包 0.3.0）：`$schema`，文本编辑器会找它；还有 `credits.tool`。

## 9. 接着写

`remix` 是 `true` 的故事，谁都可以写一个自己的结局，用什么工具都行，只要能写 JSON；写好的结局能回到作者那里：

1. 把故事解压，从它的 `manifest.json` 里去掉 `storyId`、`files` 和 `seconds`：它又是一份草稿了。打包工具会给它生成自己的 `storyId`，重新列出文件，再量一遍长度。
2. 在一个选择上加一个选项，后面接上新的节点，id 不要和已有的重复。别的都不要动。新的图片和声音放在原来的旁边。
3. 把你拿来写的那个故事加进 `parents`，带上它的 `storyId`，并在 `options` 里写上你的选项。`credits.author` 写你的名字；原作者的网址换成你自己的，没有就去掉。
4. 检查，打包，发出去。

原来的作者可以把这个结局收进去：作者的程序按 `parents` 里的 `storyId` 找到故事，只加进 `options` 后面的内容，别的都不碰，并在结局上写你的名字（`author`）。

**`notes`** 写的是接着写需要知道、而观众不会知道的事：每个人是谁，长什么样，声音怎样，以及故事背后的真相。
```json
{ "notes": {
    "truth": "Mara has let this train go every night for a year.",
    "style": "Film still, cold light from above, little color.",
    "cast": [
      { "name": { "en": "MARA", "zh": "玛拉" }, "about": "Works nights. Wants to be asked, not saved.",
        "look": "About thirty, short black hair, a gray coat too large for her.", "picture": "images/mara.jpg",
        "voice": "A young woman, low, a little hoarse.", "voices": { "en": { "service": "example.com", "id": "v-1042" } } },
      { "name": "You", "you": true, "about": "On the way home. Only the hands are ever seen." },
      { "name": "The platform", "kind": "place", "look": "Underground, white tiles, one lamp flickering.", "picture": "images/platform.jpg" } ] } }
```

| 字段 | |
|---|---|
| `truth` | 故事背后到底是怎么回事 |
| `style` | 所有图片是什么样子：光线、镜头、颜色 |
| `cast` | 需要知道的每一个人、每一样东西，最多 200 |
| `name` | 唯一必填的；人物用 `people` 里的那个名字 |
| `kind` | `person`（可以不写）、`place`、`thing`，或者 `narrator`：没有人说的话由谁来念 |
| `you` | `true`：观众扮演的就是这个人 |
| `about` | 是谁，想要什么 |
| `look`、`picture` | 看上去是什么样，用文字写给要画的人；以及 `images/` 里有这个人或东西的一张图 |
| `voice`、`voices` | 声音怎样，用文字写；按语言写明台词用的是谁的声音：`service`、它在那里的 `id`，也许还有它的 `name` |

Pominis Studio 还在这里记下每个文件是怎么做出来的，写在 `notes.x.made`：按文件写明它的 `kind`（`image`、`video`、`music`、`sfx`）、提示词 `prompt`、模型 `model`、参数 `settings`，以及用了哪些文件 `from`。

故事里每张图画了什么，写在它的 `alt` 里。播放器不理会 `notes`。谁打开文件都能读到它，真相也在内：所以 `credits.remix` 不是 `true` 时，打包工具不带上它，也不带上只有它用到的图片。

## 10. 有意不做的

- 场景中途的改变、文字变量、公式：那样程序就走不完每一种状态了。
- 代码、HTML、外部文件、现场的 AI：故事明天就不是同一个了，打开也不再安全。
- 跨多次游玩的解锁、账号、付费、多人同看：由放故事的地方决定。
- 一个视频的几种尺寸、音量曲线、静图怎么移动、故事自己那些行的字体和颜色：由播放器或打包工具决定。
- 有几个场景、几个结局：程序能数出来。

## 11. 还有两个小例子

**用图片讲**，两种语言，有音乐、一句配音、一个声音、一个画面上的选项和一条断掉的路线。
```json
{
  "format": "interactive-story", "formatVersion": 1, "storyId": "lasttrain",
  "episode": { "title": { "en": "The last train", "zh": "末班车" }, "aspect": "9:16", "genre": { "en": "Interactive drama", "zh": "互动短剧" }, "synopsis": "The doors are closing." },
  "languages": { "default": "en", "text": ["en", "zh"] },
  "people": [ { "name": { "en": "MARA", "zh": "玛拉" } } ],
  "credits": { "author": "Ada", "remix": true, "license": "CC-BY-4.0", "ai": "generated" },
  "cover": "images/platform.jpg",
  "start": "platform",
  "nodes": {
    "platform": { "kind": "scene", "title": "00:47", "music": "night", "next": "doors",
                  "text": { "en": "An empty platform.\nMARA: Are you coming?", "zh": "站台上没有人。\n玛拉：你来不来？" } },
    "doors":    { "kind": "choice", "timer": 3, "timeout": { "to": "late" },
                  "options": [ { "id": "hold", "label": { "en": "Hold the door", "zh": "挡住门" }, "place": [0.68, 0.42], "to": "inside" } ] },
    "inside":   { "kind": "ending", "title": { "en": "On the way", "zh": "上车了" }, "remarks": [ { "by": "Mara", "text": "You ran for me." } ] },
    "late":     { "kind": "ending", "title": { "en": "The platform is empty", "zh": "站台空了" }, "setback": true }
  },
  "clips": {},
  "pictures": { "platform": [ { "file": "images/platform.jpg", "alt": "An empty platform at night" },
                              { "file": "images/mara.jpg", "from": 2 },
                              { "file": { "en": "images/sign-en.jpg", "zh": "images/sign-zh.jpg" }, "from": 2, "at": 0.6, "dissolve": true } ] },
  "music":    { "night": { "file": "audio/night.m4a", "seconds": 24 } },
  "sounds":   { "platform": [ { "file": "audio/bell.m4a", "from": 2, "at": 0.8 } ] },
  "voices":   { "platform": { "en": [ null, "audio/mara-en.m4a" ] } },
  "files": [
    { "path": "images/platform.jpg", "bytes": 212000, "sha256": "0000000000000000000000000000000000000000000000000000000000000001" },
    { "path": "images/mara.jpg", "bytes": 198000, "sha256": "0000000000000000000000000000000000000000000000000000000000000002" },
    { "path": "images/sign-en.jpg", "bytes": 90000, "sha256": "0000000000000000000000000000000000000000000000000000000000000003" },
    { "path": "images/sign-zh.jpg", "bytes": 91000, "sha256": "0000000000000000000000000000000000000000000000000000000000000004" },
    { "path": "audio/night.m4a", "bytes": 385000, "sha256": "0000000000000000000000000000000000000000000000000000000000000005" },
    { "path": "audio/bell.m4a", "bytes": 21000, "sha256": "0000000000000000000000000000000000000000000000000000000000000006" },
    { "path": "audio/mara-en.m4a", "bytes": 17000, "sha256": "0000000000000000000000000000000000000000000000000000000000000007" }
  ]
}
```
英文里，说到 Mara 那句话时，站台换成她的脸；她的配音过了 60 % 换成告示牌，80 % 时铃响。中文没有她的配音：这一行读完要 1.5 + 0.06 × 19 = 2.64 秒，所以告示牌在 1.6 秒后出现，铃在 2.1 秒后响，然后等人点。

**当电影讲**：一个有视频的场景，最后十秒上有一个选择，每条路线一段视频。
```json
{
  "format": "interactive-story", "formatVersion": 1, "storyId": "dinner01",
  "episode": { "title": "The dinner", "aspect": "16:9", "number": 1, "next": "dinner02" },
  "languages": { "default": "en" },
  "people": [ { "name": "MOTHER" } ],
  "start": "table",
  "nodes": {
    "table": { "kind": "scene", "title": "The dinner", "text": "MOTHER: Who invited her?", "next": "side" },
    "side":  { "kind": "choice", "prompt": "Everyone is looking at you.", "timer": 10, "default": "wait",
               "options": [ { "id": "stand", "label": "Stand by her", "to": "leave" }, { "id": "wait", "label": "Wait", "to": "quiet" } ] },
    "leave": { "kind": "scene", "title": "You leave together", "next": "door" },
    "quiet": { "kind": "scene", "title": "She leaves alone", "next": "door" },
    "door":  { "kind": "ending", "title": "The door", "continues": true }
  },
  "clips": {
    "table": { "file": "clips/table.mp4", "seconds": 42.5, "captions": { "en": "subs/table.en.vtt" } },
    "leave": { "file": "clips/leave.mp4", "seconds": 18 },
    "quiet": { "file": "clips/quiet.mp4", "seconds": 16.2 }
  },
  "files": [
    { "path": "clips/table.mp4", "bytes": 9800000, "sha256": "0000000000000000000000000000000000000000000000000000000000000001" },
    { "path": "clips/leave.mp4", "bytes": 4100000, "sha256": "0000000000000000000000000000000000000000000000000000000000000002" },
    { "path": "clips/quiet.mp4", "bytes": 3700000, "sha256": "0000000000000000000000000000000000000000000000000000000000000003" },
    { "path": "subs/table.en.vtt", "bytes": 310, "sha256": "0000000000000000000000000000000000000000000000000000000000000004" }
  ]
}
```
选择在 `table` 的第 32.5 秒打开，视频继续放，它开着十秒。

---

规则、引擎和“走遍每种状态”的做法，最早来自 OpenFMV（MIT，© 2026 Sheldon23357）。
