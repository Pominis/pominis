/** What the window for exporting says online, where a film is drawn in the maker's own tab and comes to them as a download (../web/tab). */
import { by } from './tongue.ts';

export const drawnHere = () =>
  by({
    zh: '在浏览器中渲染，完成后自动下载。请保持此页面打开。',
    en: 'Rendered in your browser and downloaded when it is ready. Keep this page open meanwhile.',
    ja: 'ブラウザーで書き出し、できあがると自動でダウンロードされます。終わるまでこのページを開いておいてください。',
    ko: '브라우저에서 렌더링하고, 끝나면 자동으로 내려받습니다. 그동안 이 페이지를 열어 두세요.',
    es: 'Se procesa en tu navegador y se descarga al terminar. Mientras tanto, deja abierta esta página.',
  });
export const toDownloads = () =>
  by({ zh: '下载到电脑', en: 'To your downloads', ja: 'ダウンロードに保存', ko: '다운로드 폴더로', es: 'A tus descargas' });
