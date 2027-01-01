/** What a story says of itself when it leaves (offline.mjs has it in Chinese and English): its page before it plays, and the read-me in its folder. */
const IFRAME = (address) =>
  `<iframe src="${address}" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>`;

export const MORE = {
  ja: {
    episode: '第{number}話',
    unpack: '表示されませんか？ 先に ZIP をすべて展開し、展開したフォルダの index.html を開いてください。',
    by: '作：{name}',
    ai: { generated: 'AI による制作', assisted: 'AI を一部使用' },
    from: '『{title}』をもとに改変',
    first: '、原作 {name}',
    home: 'ウェブで見る：{url}',
    change: `自分のエンディングを書けます
作者は、ほかの人がこのストーリーを変え、それを人に渡すことを認めています。原作者の名前は残ります。
Pominis Studio の最初のページにこの ZIP を落とすと、続きを書けます。`,
    ask: `変えたいとき
作者は改変を認めていません。先に作者に尋ねてください。`,
    again: `変えたいとき
Pominis Studio の最初のページにこの ZIP を落とすと、また編集できます。`,
    readme: `『{series}』{rest}{by}

見かた
1. 先に ZIP をすべて展開します。ZIP の中から直接開いても再生できません。
2. index.html をダブルクリックします。Chrome、Edge、Safari、Firefox のどれでも見られ、インターネットは不要です。
フォルダの中身は一緒にしておいてください。フォルダの名前は変えられますが、index.html だけを取り出さないでください。

見た場所と見つけたエンディングは、使ったブラウザにだけ記録されます。別のブラウザで開いたり、フォルダを移したりすると、
最初からになることがあります。

ウェブに置く
フォルダをそのままどこかのウェブスペースに置き、そのアドレスを開くと見られます。データベースもほかのプログラムも不要です。
スマートフォンやタブレットではこのフォルダを直接開けませんが、ウェブに置けば見られます。
自分のページの中に入れるには、次の 1 行を加えます（アドレスは自分のものに）：
${IFRAME('https://あなたのアドレス/このフォルダ/')}

{change}

フォルダの中身
index.html   これを開きます
CREDITS.md   使われている音や画像の作者とライセンス（使われていなければありません）
player       ウェブプレーヤーと、そこに含まれるオープンソースソフトウェアのライセンス（LICENSES.txt）
episode      このエピソード：ストーリー（manifest.json、公開形式 interactive-story 第 1 版）、動画、画像、音楽、字幕
フォントはお使いのコンピュータのものです。同梱していません。
`,
  },
  ko: {
    episode: '{number}화',
    unpack: '아무것도 안 보이나요? 먼저 ZIP을 모두 풀고, 푼 폴더의 index.html을 여세요.',
    by: '{name} 지음',
    ai: { generated: 'AI로 제작', assisted: 'AI의 도움을 받음' },
    from: '《{title}》을(를) 바탕으로 함',
    first: ', 원작 {name}',
    home: '웹에서 보기: {url}',
    change: `나만의 엔딩을 쓸 수 있습니다
작가는 다른 사람이 이 스토리를 바꾸고 그것을 전하는 것을 허락했습니다. 원작자의 이름은 그대로 남습니다.
Pominis Studio 첫 페이지에 이 ZIP을 놓으면 이어서 쓸 수 있습니다.`,
    ask: `바꾸고 싶다면
작가가 변경을 허락하지 않았습니다. 먼저 작가에게 물어보세요.`,
    again: `바꾸고 싶다면
Pominis Studio 첫 페이지에 이 ZIP을 놓으면 다시 편집할 수 있습니다.`,
    readme: `《{series}》 {rest}{by}

보는 방법
1. 먼저 ZIP을 모두 푸세요. ZIP 안에서 바로 열면 재생되지 않습니다.
2. index.html을 더블 클릭하세요. Chrome, Edge, Safari, Firefox에서 열리며 인터넷이 필요 없습니다.
폴더 안의 파일은 함께 두세요. 폴더 이름은 바꿔도 되지만 index.html만 따로 빼내지 마세요.

본 곳과 찾은 엔딩은 사용한 브라우저에만 기억됩니다. 다른 브라우저에서 열거나 폴더를 옮기면 처음부터 시작할 수 있습니다.

웹에 올리기
폴더를 그대로 아무 웹 공간에나 올리고 그 주소를 열면 됩니다. 데이터베이스도 다른 프로그램도 필요 없습니다.
휴대폰과 태블릿은 이 폴더를 바로 열 수 없지만, 웹에 올리면 볼 수 있습니다.
내 페이지 안에 넣으려면 다음 한 줄을 추가하세요(주소는 자신의 것으로):
${IFRAME('https://내주소/이폴더/')}

{change}

폴더에 들어 있는 것
index.html   이것을 여세요
CREDITS.md   쓰인 소리와 그림의 작가와 라이선스(없으면 이 파일도 없습니다)
player       웹 플레이어와 그 안의 오픈 소스 소프트웨어 라이선스(LICENSES.txt)
episode      이 에피소드: 스토리(manifest.json, 공개 형식 interactive-story 1판), 동영상, 그림, 음악, 자막
글꼴은 사용하는 컴퓨터의 것이며 들어 있지 않습니다.
`,
  },
  es: {
    episode: 'Episodio {number}',
    unpack: '¿No se ve nada? Descomprime antes todo el ZIP y abre index.html en la carpeta descomprimida.',
    by: 'De {name}',
    ai: { generated: 'Hecho con IA', assisted: 'Con ayuda de IA' },
    from: 'A partir de «{title}»',
    first: ', de {name}',
    home: 'En la web: {url}',
    change: `Puedes escribir tu propio final
El autor permite que otros cambien esta historia y compartan el resultado; su nombre se queda en ella.
Suelta este ZIP en la primera página de Pominis Studio para seguir escribiendo.`,
    ask: `Para cambiarla
El autor no ha dado permiso para cambios. Pregúntale antes.`,
    again: `Para cambiarla
Suelta este ZIP en la primera página de Pominis Studio y podrás editarla otra vez.`,
    readme: `{series} {rest}{by}

Cómo verla
1. Descomprime antes todo el ZIP. Desde dentro del ZIP no funciona.
2. Haz doble clic en index.html. Se abre en tu navegador: Chrome, Edge, Safari o Firefox, sin internet.
Deja juntos los archivos de la carpeta. Puedes cambiarle el nombre, pero no saques index.html de ella.

Lo que has visto y los finales que has encontrado se recuerdan solo en el navegador que usas. En otro navegador, o si mueves
la carpeta, puede que empieces desde el principio.

En la web
Sube la carpeta entera, tal cual, a cualquier espacio web y abre su dirección. No necesita base de datos ni otro programa.
Los móviles y las tabletas no pueden abrir la carpeta directamente; cuando está en la web, sí.
Para mostrarla dentro de una página tuya, añade esta línea (con tu dirección):
${IFRAME('https://tu.sitio/esta-carpeta/')}

{change}

Qué hay en la carpeta
index.html   abre este
CREDITS.md   de quién son los sonidos y las imágenes, y sus licencias (no está cuando no hay ninguno)
player       el reproductor web y las licencias del software de código abierto que contiene (LICENSES.txt)
episode      este episodio: la historia (manifest.json, versión 1 del formato público interactive-story), vídeos,
             imágenes, música y subtítulos
Las fuentes son las de tu ordenador; no se incluye ninguna.
`,
  },
};
