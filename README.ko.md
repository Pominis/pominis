<p align="center"><a href="https://pominis.com"><img src="pominis/page/mark.svg" width="76" alt="Pominis" /></a></p>
<h1 align="center">Pominis</h1>
<p align="center"><strong>인터랙티브 시리즈를 만드는 오픈 소스 AI 스튜디오</strong></p>

<p align="center">
  <a href="https://github.com/Pominis/pominis/actions/workflows/check.yml"><img src="https://github.com/Pominis/pominis/actions/workflows/check.yml/badge.svg" alt="검사" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="라이선스: AGPL 3.0" /></a>
  <a href="https://www.npmjs.com/package/pominis-story"><img src="https://img.shields.io/npm/v/pominis-story?label=pominis-story" alt="npm" /></a>
  <a href="https://discord.com/invite/9BpmqB2hEa"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white" alt="Discord" /></a>
</p>

<p align="center">
  <a href="https://pominis.com"><b>pominis.com</b></a> ·
  <a href="https://pominis.com/w/wi9ckwni7m"><b>작품 플레이하기</b></a> ·
  <a href="https://pominis.github.io/pominis/">브라우저에서 형식 써 보기</a> ·
  <a href="#문서">문서</a> ·
  <a href="https://github.com/Pominis/pominis/discussions">토론</a> ·
  <a href="https://discord.com/invite/9BpmqB2hEa">Discord</a> ·
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center"><a href="https://pominis.com/w/w65ixz1mxo"><img src="pominis/pictures/make.webp" width="880" alt="클립을 Studio로 가져오면 보드의 장면이 된다. 한 번의 요청으로 선택지와 결말이 추가되고, 다음 요청으로 가장 좋은 장면들이 타임라인에서 15초로 편집되며 제목이 붙는다. 이어서 제목이 배터리의 초록색으로 바뀐다. 재생하면 화면에 질문이 나타나고, 답을 고르면 영상이 그 길을 따라 결말로 간다." /></a></p>

### 소개

한 문장을 쓰면 플레이할 수 있는 시리즈가 됩니다. AI가 함께 쓰고, 그리고, 목소리를 입히고, 촬영합니다. 이야기가 어디로 갈지는 보는 사람이 정합니다.

- **연출은 직접.** 아이디어, 대본, 가지고 있는 클립, 완성된 영상 중 무엇으로든 시작할 수 있습니다. 바꿀 점을 어시스턴트에게 말하고, 보드에서 옮기고, 타임라인에서 숏 단위로 편집하세요.
- **흐트러지지 않습니다.** 인물은 모든 숏에서 같은 얼굴과 같은 목소리입니다. 다음 화는 보는 사람이 지난 화에서 무엇을 골랐는지 압니다.
- **막히는 곳이 없습니다.** 검사기가 보는 사람이 있을 수 있는 모든 상태를 따라가며, 모든 길이 결말에 닿는지 증명합니다.
- **작품은 만든 사람의 것.** 완성된 이야기는 [공개 형식](story-kit/FORMAT.md)의 파일 하나입니다. 오프라인에서도, 어떤 웹 페이지에서도, [pominis.com](https://pominis.com)에서도 재생됩니다. pominis.com에서는 화마다 가격을 정할 수 있습니다.
- **어떻게 만들었는지 볼 수 있습니다.** 공개된 작품에서는 모든 장면, 선택, 편집과 AI가 그린 이미지의 프롬프트, 모델, 참고 이미지를 볼 수 있습니다. [작품 안을 들여다보기](https://pominis.com/w/wodlimlr21/project). 많은 작품은 나만의 버전으로 만들 수도 있습니다.

### 제품

| | 용도 |
|---|---|
| [데스크톱 앱](https://pominis.com/download) | 내 컴퓨터에서 작업합니다. 파일은 그 자리에 두고, 오프라인에서도 쓸 수 있습니다. macOS(Apple 실리콘)와 Windows |
| [온라인 Studio](https://studio.pominis.com) | 설치 없이 바로 시작합니다 |
| [pominis.com](https://pominis.com) | 다른 사람의 작품을 보고, 내 작품을 무료로 또는 원하는 가격에 공개합니다 |
| [스토리 키트](story-kit) | 이야기를 내 페이지에 올리거나, 직접 플레이어나 도구를 만듭니다: `npx pominis-story` |

### 설치

**앱으로** (macOS(Apple 실리콘)와 Windows, 가장 쉬운 방법): [pominis.com/download](https://pominis.com/download)

**브라우저에서 Studio 사용**(설치 불필요): [studio.pominis.com](https://studio.pominis.com)

**소스에서**: Mac 또는 Linux. [Node.js](https://nodejs.org) 22.18 이상, [pnpm](https://pnpm.io), [ffmpeg](https://ffmpeg.org)이 필요합니다(Mac에서는 `brew install node pnpm ffmpeg`).

```sh
git clone --depth 1 https://github.com/Pominis/pominis.git && cd pominis
npm link        # pominis 명령을 쓸 수 있게 합니다
pominis demo    # 체험: 키, 계정, 비용이 필요 없습니다
pominis start   # 실제 작업용 Studio
```

`npm link`에는 npm 전역 폴더에 대한 쓰기 권한이 필요합니다. 권한이 없으면 `node pominis/cli.mjs demo`와 `node pominis/cli.mjs start`를 사용하세요. 처음 실행할 때 약 450 MB의 패키지를 내려받으며, 몇 분이 걸리고 6 GB의 여유 공간이 필요합니다(실제 사용량은 약 2 GB). Windows에서는 WSL을 사용하세요(아직 테스트하지 않았습니다).

**쓰고 있는 코딩 에이전트**: Node.js만 있으면 어떤 시스템에서든, Studio 없이 쓸 수 있습니다. Claude Code, Codex, Cursor 등을 지원합니다.

```sh
npx skills add Pominis/pominis
```

### 모델과 키

어시스턴트로는 로그인되어 있는 Claude Code나 Codex 등, API 키, 또는 내 컴퓨터의 모델을 쓸 수 있습니다. 이미지, 목소리, 음악, 영상은 설정에서 연결한 서비스가 만듭니다. [OpenRouter](https://openrouter.ai) 키 하나로 모두 쓸 수 있습니다. Pominis에 로그인해 계정의 크레딧을 써도 됩니다. 가격은 확정하기 전에 표시됩니다.

Claude Code나 Codex 등 사용 중인 에이전트가 프로젝트 작업 중에 권한을 요청하면 Studio는 이를 표시하지 않고 승인합니다. 먼저 [SECURITY.md](SECURITY.md)를 읽어 주세요.

Studio는 사용 데이터를 수집하지 않습니다. 첫 화면은 공개 커뮤니티의 작품을 불러오고, 내려받은 앱은 새 버전이 있는지도 확인합니다.

### 커뮤니티

[pominis.com](https://pominis.com)은 시리즈를 즐기고, 만드는 법을 배우고, 공개하는 곳입니다.

- **완성된 작품에서 배우기.** 모든 장면, 선택지, 컷과 샷의 프롬프트가 담긴 프로젝트 전체를 열어 볼 수 있습니다: [ZEPHYR](https://pominis.com/w/wxvjeg7rd2/project), [Flowers](https://pominis.com/w/wdm0nmgu5e/project), [KOK BORU](https://pominis.com/w/wodlimlr21/project). “Remix in Studio”를 누르면 자신만의 버전을 만들 수 있습니다.
- **내 작품 공개하기.** 무료로, 또는 직접 정한 가격으로 공개합니다. 판매와 후원 금액에서 결제 수수료를 뺀 80%를 받습니다.
- **Studio 확장하기.** [플러그인](pominis/PLUGINS.md)으로 편집기나 서비스를 추가하고, 스킬로 어시스턴트에게 새로운 작업 방식을 가르칠 수 있습니다.
- **이야기 나누기:** [Discussions](https://github.com/Pominis/pominis/discussions)와 [Discord](https://discord.com/invite/9BpmqB2hEa).

### 문서

| | |
|---|---|
| [가이드](https://pominis.com/guide) | Studio에서 첫 시리즈를 만드는 방법(영어) |
| [스토리 키트](story-kit/README.md) | 직접 쓰고, 검사하고, 묶고, 내 페이지에 올리기 |
| [형식](story-kit/FORMAT.md) | 모든 항목과 규칙, [JSON Schema](story-kit/story.schema.json) 포함 |
| [레퍼런스](story-kit/REFERENCE.md) | 명령, 플레이어 페이지, 타입이 있는 함수, 검사기의 모든 메시지 |
| [플러그인](pominis/PLUGINS.md) | Studio 안의 내 탭에서 이야기를 읽고 바꾸기 |
| [코드 구조](pominis/README.md) | 폴더, 빌드, 테스트 |

이 문서들은 영어로 되어 있습니다.

### 현재 상태

버전 0.1. Mac과 Windows용 앱은 [pominis.com/download](https://pominis.com/download)에서 받을 수 있습니다. Mac용은 서명과 공증을 마쳤고, Windows 설치 파일은 아직 서명되지 않았습니다. 플레이어는 아직 여러 실제 휴대폰에서 시험하지 않았습니다. 다른 사람의 프로젝트를 열기 전에 [SECURITY.md](SECURITY.md)를 읽어 주세요.

### 참여하기

이슈와 풀 리퀘스트를 환영합니다. 영어나 중국어로 남겨 주세요. [CONTRIBUTING.md](CONTRIBUTING.md)에 클론부터 변경까지의 과정이 있습니다. [good first issue](https://github.com/Pominis/pominis/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)는 전체를 몰라도 할 수 있습니다. 선택이 있는 이야기를 쓸 줄 안다면, [어시스턴트를 가르치는 페이지](plugins/story/skills/story)는 일반 텍스트이니 더 좋게 고쳐 주세요.

### 라이선스

Studio는 [GNU AGPL 버전 3](LICENSE)을 따릅니다. 사용, 수정, 판매할 수 있으며, 수정한 버전을 배포하거나 네트워크로 다른 사람이 쓰게 하면 그 소스를 같은 라이선스로 공개해야 합니다. 스토리 키트, 플레이어, 에이전트 스킬은 [Apache License 2.0](story-kit/LICENSE)이므로 어떤 제품에도 넣을 수 있습니다. 자세한 내용은 [LICENSING.md](LICENSING.md)(영어)에 있습니다. 다른 프로젝트의 부분은 각자의 라이선스를 따르고, 형식 설명과 예제 이야기는 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)입니다. Studio로 만든 것은 만든 사람의 것이며 상업적으로도 이용할 수 있습니다. 단, 무료 Pominis 계정의 크레딧으로 생성한 것은 비상업적으로만 이용할 수 있습니다. “Pominis”라는 이름과 표시는 [라이선스에 포함되지 않습니다](TRADEMARK.md).

[OpenFilm](https://github.com/openfilm/openfilm), [OpenFMV](https://github.com/Sheldon23357/OpenFMV), [OpenDirector](https://github.com/ThinkFlowLab/OpenDirector), [React](https://react.dev), [Mediabunny](https://mediabunny.dev), [FFmpeg](https://ffmpeg.org) 등을 사용합니다. 모든 이름과 라이선스는 [NOTICE.md](pominis/NOTICE.md)에 있습니다.

위 그림의 영상은 *Charge*(© Blender Foundation, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))에서 가져와 각색한 것입니다.
