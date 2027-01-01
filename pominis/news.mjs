/**
 * What this version of ours brings, said once after an update and under Settings, General, About: written anew for every version (`BRAND.version`), only
 * what somebody notices, one line each, `new`, `improved` or `fixed`, in the five languages. OpenFilm's own notes are in packages/openfilm/CHANGELOG.md.
 */
export const NEWS = {
  version: '0.1.1',
  date: '2027-01-01',
  notes: {
    en: [
      {
        kind: 'new',
        text: 'A story you remix brings its prompts: see the words, the model and the reference images of each picture, and draw it again.',
      },
      { kind: 'improved', text: 'Assets shows the whole prompt of a picture, ready to copy.' },
    ],
    'zh-CN': [
      { kind: 'new', text: '改编别人的作品时，能看到每张画面的提示词、模型和参考图，并可以重画。' },
      { kind: 'improved', text: '「资产」中显示完整的提示词，可以直接复制。' },
    ],
    ja: [
      { kind: 'new', text: '公開された作品を改変すると、画像ごとのプロンプト、モデル、参考画像を確認し、描き直せます。' },
      { kind: 'improved', text: '「アセット」で画像のプロンプト全文を表示し、コピーできます。' },
    ],
    ko: [
      { kind: 'new', text: '공개된 작품을 리믹스하면 이미지마다 프롬프트, 모델, 참고 이미지를 확인하고 다시 그릴 수 있습니다.' },
      { kind: 'improved', text: '에셋에서 이미지의 프롬프트 전체를 보고 복사할 수 있습니다.' },
    ],
    es: [
      {
        kind: 'new',
        text: 'Al versionar una historia abierta ves el prompt, el modelo y las imágenes de referencia de cada imagen, y puedes volver a crearla.',
      },
      { kind: 'improved', text: 'Recursos muestra el prompt completo de cada imagen, listo para copiar.' },
    ],
  },
};
