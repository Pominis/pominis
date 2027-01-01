/**
 * What this version of ours brings, said once after an update and under Settings, General, About: written anew for every version (`BRAND.version`), only
 * what somebody notices, one line each, `new`, `improved` or `fixed`, in the five languages. OpenFilm's own notes are in packages/openfilm/CHANGELOG.md.
 */
export const NEWS = {
  version: '0.1.2',
  date: '2027-01-01',
  notes: {
    en: [
      { kind: 'new', text: 'Pominis Studio is open source. The way to the code is under Settings, General.' },
      { kind: 'fixed', text: 'The space bar pauses and goes on in Play.' },
      { kind: 'fixed', text: 'The first answer of a choice can be typed at once.' },
    ],
    'zh-CN': [
      { kind: 'new', text: 'Pominis Studio 已开源，可在「设置」的「通用」中查看源代码。' },
      { kind: 'fixed', text: '在「试玩」中按空格键可以暂停和继续。' },
      { kind: 'fixed', text: '添加选择后，可以直接输入第一个选项。' },
    ],
    ja: [
      { kind: 'new', text: 'Pominis Studio はオープンソースになりました。コードへのリンクは「設定」の「一般」にあります。' },
      { kind: 'fixed', text: '「プレイ」でスペースキーを押すと、一時停止と再開ができます。' },
      { kind: 'fixed', text: '選択肢を追加すると、最初の答えをすぐに入力できます。' },
    ],
    ko: [
      { kind: 'new', text: 'Pominis Studio가 오픈 소스가 되었습니다. 코드 링크는 설정의 일반에 있습니다.' },
      { kind: 'fixed', text: '플레이에서 스페이스바로 일시 정지하고 다시 이어 볼 수 있습니다.' },
      { kind: 'fixed', text: '선택지를 추가하면 첫 번째 답을 바로 입력할 수 있습니다.' },
    ],
    es: [
      { kind: 'new', text: 'Pominis Studio es de código abierto. El enlace al código está en Ajustes, General.' },
      { kind: 'fixed', text: 'La barra espaciadora pausa y reanuda en Jugar.' },
      { kind: 'fixed', text: 'La primera respuesta de una elección se puede escribir al momento.' },
    ],
  },
};
