/**
 * What this version of ours brings, said once after an update and under Settings, General, About: written anew for every version (`BRAND.version`), only
 * what somebody notices, one line each, `new`, `improved` or `fixed`, in the five languages. OpenFilm's own notes are in packages/openfilm/CHANGELOG.md.
 */
export const NEWS = {
  version: '0.1.0',
  date: '2026-12-24',
  notes: {
    en: [
      { kind: 'new', text: 'The first version: write one sentence, and an AI plans a story with choices and several endings.' },
      {
        kind: 'new',
        text: 'Pictures, voices and music are made scene by scene, with the price before each step, or all at once if you hand it over.',
      },
      { kind: 'new', text: 'Play it while it is made, cut every scene on a timeline, and make shots that move.' },
      { kind: 'new', text: 'Share it as one file that plays in any browser, or as a film.' },
    ],
    'zh-CN': [
      { kind: 'new', text: '第一个版本：写一句话，AI 会想出一个有选择、有多个结局的故事。' },
      { kind: 'new', text: '画面、配音和音乐一场一场地做，每一步先说价格；也可以交给它一次做完。' },
      { kind: 'new', text: '边做边试玩，每一场都能在时间线上剪辑，也能把画面拍成视频。' },
      { kind: 'new', text: '分享时是一个文件，在任何浏览器里都能玩，也可以导出成片。' },
    ],
    ja: [
      { kind: 'new', text: '最初のバージョンです。一文を書くと、AI が選択と複数のエンディングのあるストーリーを考えます。' },
      { kind: 'new', text: '画像、声、音楽をシーンごとに作ります。料金は毎回先に出ます。まとめて任せることもできます。' },
      { kind: 'new', text: '作りながらプレイでき、どのシーンもタイムラインで編集でき、動く映像にもできます。' },
      { kind: 'new', text: 'どのブラウザーでも遊べる 1 つのファイルとして、または動画として共有できます。' },
    ],
    ko: [
      { kind: 'new', text: '첫 버전입니다. 한 문장을 쓰면 AI가 선택과 여러 엔딩이 있는 스토리를 구상합니다.' },
      { kind: 'new', text: '이미지, 목소리, 음악을 장면별로 만들고, 단계마다 요금을 먼저 보여 줍니다. 한 번에 맡길 수도 있습니다.' },
      { kind: 'new', text: '만드는 동안 플레이하고, 모든 장면을 타임라인에서 편집하고, 움직이는 영상으로 만들 수 있습니다.' },
      { kind: 'new', text: '어떤 브라우저에서나 플레이되는 파일 하나로, 또는 영상으로 공유합니다.' },
    ],
    es: [
      { kind: 'new', text: 'La primera versión: escribe una frase y la IA planea una historia con decisiones y varios finales.' },
      {
        kind: 'new',
        text: 'Imágenes, voces y música se hacen escena por escena, con el precio antes de cada paso, o todo de una vez si se lo encargas.',
      },
      { kind: 'new', text: 'Juégala mientras se hace, monta cada escena en una línea de tiempo y haz planos en movimiento.' },
      { kind: 'new', text: 'Compártela como un solo archivo que se juega en cualquier navegador, o como película.' },
    ],
  },
};
