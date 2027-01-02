/**
 * What this version of ours brings, said once after an update and under Settings, General, About: written anew for every version (`BRAND.version`), only
 * what somebody notices, a few words and one line each, `new`, `improved` or `fixed`, in the five languages (`icon`: a name of OpenFilm's lib/marks.ts). OpenFilm's own notes are in packages/openfilm/CHANGELOG.md.
 */
export const NEWS = {
  version: '0.2.0',
  date: '2027-01-01',
  notes: {
    en: [
      {
        kind: 'new',
        icon: 'blocks',
        title: 'Tools',
        text: 'Skills, connectors, plugins and voices have one place in the sidebar, and you can publish your own.',
      },
      {
        kind: 'new',
        icon: 'captions',
        title: 'Subtitles on the picture',
        text: 'In Cut, double-click a subtitle on the picture to edit it, and highlight its keywords.',
      },
      {
        kind: 'new',
        icon: 'message',
        title: 'Sound effects and voice input',
        text: 'Describe a sound and it is made. Speak instead of typing: voice input is free.',
      },
      {
        kind: 'improved',

        title: 'Faster with many cuts',
        text: 'Long films edit and export faster, and dissolves keep moving.',
      },
    ],
    'zh-CN': [
      { kind: 'new', icon: 'blocks', title: '工具', text: '技能、连接器、插件和音色统一收入侧栏，也可以发布自己的插件和技能。' },
      { kind: 'new', icon: 'captions', title: '在画面上编辑字幕', text: '在「剪辑」中双击画面上的字幕即可修改，并可突出显示关键词。' },
      { kind: 'new', icon: 'message', title: '音效与语音输入', text: '输入描述即可生成音效。也可以用语音代替打字，语音输入免费。' },
      { kind: 'improved', title: '多镜头影片更快', text: '多镜头影片的剪辑和导出速度提升，叠化转场期间画面保持运动。' },
    ],
    ja: [
      {
        kind: 'new',
        icon: 'blocks',
        title: 'ツール',
        text: 'スキル、コネクター、プラグイン、音声をサイドバーの 1 か所にまとめました。自作のものも公開できます。',
      },
      {
        kind: 'new',
        icon: 'captions',
        title: '映像の上で字幕を編集',
        text: '「編集」で映像上の字幕をダブルクリックして直せます。キーワードの強調もできます。',
      },
      {
        kind: 'new',
        icon: 'message',
        title: '効果音と音声入力',
        text: '言葉で説明すると効果音を作れます。入力の代わりに話すこともでき、音声入力は無料です。',
      },
      {
        kind: 'improved',

        title: 'カットの多い映像が速く',
        text: '長い映像の編集と書き出しが速くなり、ディゾルブ中も映像が動き続けます。',
      },
    ],
    ko: [
      {
        kind: 'new',
        icon: 'blocks',
        title: '도구',
        text: '스킬, 커넥터, 플러그인, 음성을 사이드바 한곳에 모았고, 직접 만든 것도 게시할 수 있습니다.',
      },
      {
        kind: 'new',
        icon: 'captions',
        title: '화면에서 자막 편집',
        text: '편집에서 화면의 자막을 더블 클릭해 수정하고 키워드를 강조할 수 있습니다.',
      },
      {
        kind: 'new',
        icon: 'message',
        title: '효과음과 음성 입력',
        text: '설명을 쓰면 효과음을 만들어 줍니다. 타이핑 대신 말해도 되며 음성 입력은 무료입니다.',
      },
      {
        kind: 'improved',

        title: '컷이 많아도 빠르게',
        text: '긴 영상의 편집과 내보내기가 빨라졌고, 디졸브 중에도 화면이 계속 움직입니다.',
      },
    ],
    es: [
      {
        kind: 'new',
        icon: 'blocks',
        title: 'Herramientas',
        text: 'Habilidades, conectores, plugins y voces están juntos en la barra lateral, y puedes publicar los tuyos.',
      },
      {
        kind: 'new',
        icon: 'captions',
        title: 'Subtítulos sobre la imagen',
        text: 'En Edición, haz doble clic en un subtítulo de la imagen para editarlo y resalta sus palabras clave.',
      },
      {
        kind: 'new',
        icon: 'message',
        title: 'Efectos de sonido y voz',
        text: 'Describe un sonido y se crea. Habla en lugar de escribir: la entrada por voz es gratis.',
      },
      {
        kind: 'improved',

        title: 'Más rápido con muchos cortes',
        text: 'Las películas largas se editan y exportan más rápido, y los fundidos no se detienen.',
      },
    ],
  },
};
