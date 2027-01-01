/** Who has made what comes with the program: nobody is named there, neither OpenFilm nor we. Whose it is stands under Settings, About, Open-source licences. */
import { currentLanguage } from '../../packages/openfilm/studio/ui/src/i18n/index.ts';
const WORDS = { en: 'Built in', 'zh-CN': '内置', ja: '標準搭載', ko: '기본 제공', es: 'Incluido' };
export const builtIn = () => WORDS[currentLanguage()];
