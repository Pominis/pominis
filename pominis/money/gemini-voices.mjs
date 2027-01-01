/** The voices of Gemini's speech models, the same at Google and at OpenRouter; each speaks every language. Google's word for each, and whether a woman or a man is heard. */
export const GEMINI = Object.fromEntries(
  'Zephyr f bright,Puck m upbeat,Charon m informative,Kore f firm,Fenrir m excitable,Leda f youthful,Orus m firm,Aoede f breezy,Callirrhoe f easy-going,Autonoe f bright,Enceladus m breathy,Iapetus m clear,Umbriel m easy-going,Algieba m smooth,Despina f smooth,Erinome f clear,Algenib m gravelly,Rasalgethi m informative,Laomedeia f upbeat,Achernar f soft,Alnilam m firm,Schedar m even,Gacrux f mature,Pulcherrima f forward,Achird m friendly,Zubenelgenubi m casual,Vindemiatrix f gentle,Sadachbia m lively,Sadaltager m knowledgeable,Sulafat f warm'
    .split(',')
    .map((one) => {
      const [name, gender, word] = one.split(' ');
      return [name, { gender, word }];
    }),
);
/** ElevenLabs' own voices, as OpenRouter names them; each speaks every language, too, and has an age of its own. */
export const ELEVEN = Object.fromEntries(
  'george m middle warm storyteller,sarah f young reassuring confident,adam m middle firm dominant,alice f middle clear engaging,bella f middle bright warm professional,bill m old wise balanced,brian m middle deep resonant comforting,callum m middle husky trickster,charlie m young deep energetic confident,chris m middle casual charming,daniel m middle steady formal broadcaster,eric m middle smooth trustworthy,harry m young fierce rough,jessica f young playful bright,laura f young quirky enthusiastic,liam m young energetic,lily f middle velvety actress,matilda f middle calm knowledgeable,river f middle relaxed neutral,roger m middle casual resonant,will m young relaxed optimistic'
    .split(',')
    .map((one) => {
      const [name, gender, age, ...words] = one.split(' ');
      return [name, { gender, age, word: words.join(' ') }];
    }),
);
export const VOICES = { ...GEMINI, ...ELEVEN };
/** Whether a model of this name speaks with this voice. */
export const speaks = (model, voice) => /(^|\/)elevenlabs\//.test(model) === Object.hasOwn(ELEVEN, voice);
/** Of these voices those that a model speaks with: at one service each maker's voices are spoken by its own model. Voices we do not know stay. */
export const heardFrom = (voices, model) => voices.filter(({ id }) => !Object.hasOwn(VOICES, id) || !model || speaks(model, id));
/**
 * The same as the canvas lists voices (OpenFilm's `libraryVoices`): its library has none of these, and a card "Voice" had nobody to speak. The first pick
 * of each maker is the one that speaks where nobody has chosen: Kore, and ElevenLabs' Sarah.
 */
export const CARDS = Object.entries(VOICES).map(([id, { gender, age, word }]) => ({
  provider: 'openrouter',
  id,
  name: id[0].toUpperCase() + id.slice(1),
  description: null,
  gender,
  age: age ?? null,
  language: null,
  accent: null,
  tags: [word],
  sample: null,
  ...(['Kore', 'sarah'].includes(id) ? { featured: true } : {}),
}));
