<p align="center"><a href="https://pominis.com"><img src="pominis/page/mark.svg" width="76" alt="Pominis" /></a></p>
<h1 align="center">Pominis</h1>
<p align="center"><strong>インタラクティブシリーズのためのオープンソース AI スタジオ</strong></p>

<p align="center">
  <a href="https://github.com/Pominis/pominis/actions/workflows/check.yml"><img src="https://github.com/Pominis/pominis/actions/workflows/check.yml/badge.svg" alt="チェック" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="ライセンス: AGPL 3.0" /></a>
  <a href="https://www.npmjs.com/package/pominis-story"><img src="https://img.shields.io/npm/v/pominis-story?label=pominis-story" alt="npm" /></a>
  <a href="https://discord.com/invite/9BpmqB2hEa"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white" alt="Discord" /></a>
</p>

<p align="center">
  <a href="https://pominis.com"><b>pominis.com</b></a> ·
  <a href="https://pominis.com/w/wi9ckwni7m"><b>作品を遊ぶ</b></a> ·
  <a href="https://pominis.github.io/pominis/">ブラウザーでフォーマットを試す</a> ·
  <a href="#ドキュメント">ドキュメント</a> ·
  <a href="https://github.com/Pominis/pominis/discussions">ディスカッション</a> ·
  <a href="https://discord.com/invite/9BpmqB2hEa">Discord</a> ·
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center"><a href="https://pominis.com/w/w65ixz1mxo"><img src="pominis/pictures/make.webp" width="880" alt="クリップを Studio に読み込むと、ボード上の場面になる。ひとことで選択肢と結末が加わり、次のひとことで見どころがタイムライン上で 15 秒に編集され、タイトルが付く。さらにタイトルが電池の緑色に変わる。続いて再生すると、画面に問いが現れ、答えを選ぶと、その道を通って結末へ進む。" /></a></p>

### 概要

一文を書くだけで、遊べるシリーズが作れます。AI があなたと一緒に書き、描き、声を付け、撮影します。物語の行方を決めるのは観る人です。

- **監督はあなた。** アイデア、脚本、手持ちの映像、完成した作品のどれからでも始められます。変えたいところをアシスタントに伝え、ボード上で動かし、タイムラインでショットごとに編集します。
- **つながりが崩れない。** 登場人物はどのショットでも同じ顔、同じ声です。次の回は、観る人が前の回で何を選んだかを覚えています。
- **行き止まりがない。** チェッカーが、観る人のあらゆる状態をたどり、どの道も結末に着くことを確かめます。
- **作品はあなたのもの。** 完成した物語は[公開フォーマット](story-kit/FORMAT.md)の一つのファイルです。オフラインでも、どのウェブページでも、[pominis.com](https://pominis.com) でも再生できます。pominis.com では一話ごとに価格を付けられます。
- **作り方がそのまま見られます。** 公開された作品では、場面、選択肢、編集のすべてと、AI が描いた画像のプロンプト、モデル、参考画像を見られます。[作品の中を見る](https://pominis.com/w/wodlimlr21/project)。多くの作品は、自分の版を作ることもできます。

### 製品

| | 用途 |
|---|---|
| [デスクトップアプリ](https://pominis.com/download) | 自分のコンピューターで制作。ファイルは手元のまま、オフラインでも使えます。macOS（Apple シリコン）と Windows |
| [オンライン版 Studio](https://studio.pominis.com) | インストールなしですぐに始める |
| [pominis.com](https://pominis.com) | ほかの人の作品を見る。自分の作品を無料または好きな価格で公開する |
| [ストーリーキット](story-kit) | 物語を自分のページに載せる。プレーヤーやツールを自作する：`npx pominis-story` |

### インストール

**アプリとして**（macOS（Apple シリコン）と Windows、おすすめ）: [pominis.com/download](https://pominis.com/download)

**ブラウザーで Studio を使う**(インストール不要): [studio.pominis.com](https://studio.pominis.com)

**ソースから**: Mac または Linux。[Node.js](https://nodejs.org) 22.18 以降、[pnpm](https://pnpm.io)、[ffmpeg](https://ffmpeg.org) が必要です(Mac では `brew install node pnpm ffmpeg`)。

```sh
git clone --depth 1 https://github.com/Pominis/pominis.git && cd pominis
npm link        # コマンド pominis を使えるようにする
pominis demo    # 試す: キーもアカウントも費用も不要
pominis start   # 本番用の Studio
```

`npm link` には、npm のグローバルフォルダーへの書き込み権限が必要です。権限がない場合は、`node pominis/cli.mjs demo` と `node pominis/cli.mjs start` を使ってください。初回の起動では約 450 MB のパッケージをダウンロードします。数分かかり、6 GB の空き容量が必要です(使用するのは約 2 GB)。Windows では WSL を使ってください(動作は未確認です)。

**お使いのコーディングエージェント**: Node.js があればどの環境でも、Studio なしで使えます。Claude Code、Codex、Cursor などに対応しています。

```sh
npx skills add Pominis/pominis
```

### モデルとキー

アシスタントには、サインイン済みの Claude Code や Codex など、API キー、またはお使いのコンピューター上のモデルを使えます。画像、声、音楽、動画は、設定で接続したサービスが作ります。[OpenRouter](https://openrouter.ai) のキー一つですべてに対応します。Pominis にサインインして、アカウントのクレジットを使うこともできます。料金は、確定する前に表示されます。

Claude Code や Codex など、お使いのエージェントがプロジェクトの作業中に許可を求めると、Studio は確認を表示せずに承認します。先に [SECURITY.md](SECURITY.md) をお読みください。

Studio は利用状況のデータを収集しません。最初のページでは公開コミュニティの作品を読み込みます。ダウンロードしたアプリは、新しい版があるかも確認します。

### コミュニティ

[pominis.com](https://pominis.com) は、シリーズを楽しみ、作り方を学び、公開する場所です。

- **完成した作品から学ぶ。** すべてのシーン、選択肢、カット、ショットのプロンプトを含むプロジェクト全体を開けます：[ZEPHYR](https://pominis.com/w/wxvjeg7rd2/project)、[Flowers](https://pominis.com/w/wdm0nmgu5e/project)、[KOK BORU](https://pominis.com/w/wodlimlr21/project)。「Remix in Studio」を押すと、自分の版を作れます。
- **自分の作品を公開する。** 無料でも、自分で決めた価格でも公開できます。販売とチップは、決済手数料を引いた額の 80% があなたの収入になります。
- **Studio を拡張する。** [プラグイン](pominis/PLUGINS.md)でエディターやサービスを追加し、スキルでアシスタントに新しいやり方を教えられます。
- **話す場所：** [Discussions](https://github.com/Pominis/pominis/discussions) と [Discord](https://discord.com/invite/9BpmqB2hEa)。

### ドキュメント

| | |
|---|---|
| [ガイド](https://pominis.com/guide) | Studio で最初のシリーズを作る手順（英語） |
| [ストーリーキット](story-kit/README.md) | 手で書く、チェックする、パックする、自分のページに載せる |
| [フォーマット](story-kit/FORMAT.md) | すべての項目と規則。[JSON Schema](story-kit/story.schema.json) 付き |
| [リファレンス](story-kit/REFERENCE.md) | コマンド、プレーヤーのページ、型付きの関数、チェッカーの全メッセージ |
| [プラグイン](pominis/PLUGINS.md) | Studio の中の自分のタブから物語を読み、変更する |
| [コードの構成](pominis/README.md) | フォルダー、ビルド、テスト |

これらの文書は英語です。

### 現在の状態

バージョン 0.1。Mac と Windows のアプリは [pominis.com/download](https://pominis.com/download) からダウンロードできます。Mac 版は署名と公証を済ませており、Windows のインストーラーはまだ署名されていません。プレーヤーは、まだ多くの実機のスマートフォンでは試していません。他の人のプロジェクトを開く前に [SECURITY.md](SECURITY.md) をお読みください。

### 参加する

Issue と pull request を歓迎します。英語または中国語でお願いします。[CONTRIBUTING.md](CONTRIBUTING.md) に、クローンから変更までの手順があります。[good first issue](https://github.com/Pominis/pominis/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) は、全体を知らなくても取り組めます。選択肢のある物語の語り方をご存じなら、[アシスタントに教えるページ](plugins/story/skills/story)はただのテキストです。ぜひ改善してください。

### ライセンス

Studio は [GNU AGPL バージョン 3](LICENSE) です。使用、変更、販売ができます。変更した版を配布する場合や、ネットワーク経由で他の人に使わせる場合は、そのソースを同じライセンスで公開してください。ストーリーキット、プレーヤー、エージェント用スキルは [Apache License 2.0](story-kit/LICENSE) で、どんな製品にも組み込めます。詳しくは [LICENSING.md](LICENSING.md)（英語）。ほかのプロジェクトの部分はそれぞれのライセンスのまま、フォーマットの文章と例の物語は [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) です。Studio で作ったものはあなたのもので、商用利用もできます。ただし、無料の Pominis アカウントのクレジットで生成したものは非商用に限ります。「Pominis」の名前とマークは[ライセンスに含まれません](TRADEMARK.md)。

[OpenFilm](https://github.com/openfilm/openfilm)、[OpenFMV](https://github.com/Sheldon23357/OpenFMV)、[OpenDirector](https://github.com/ThinkFlowLab/OpenDirector)、[React](https://react.dev)、[Mediabunny](https://mediabunny.dev)、[FFmpeg](https://ffmpeg.org) などを使用しています。すべての名前とライセンスは [NOTICE.md](pominis/NOTICE.md) にあります。

上の画像の映像は *Charge*（© Blender Foundation、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）によるもので、改変しています。
