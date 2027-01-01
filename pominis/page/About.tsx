/**
 * About, at the foot of Settings, General: which Studio this is, and whose software is in it. In the app its first row is OpenFilm's own, with the
 * version and what an update does (`theirs`); a browser version has the name and the version alone, it is made newer from its sources.
 */
import * as React from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, X } from 'lucide-react';
import { useLanguage } from '../../packages/openfilm/studio/ui/src/i18n/index.ts';
import { SettingsButton, SettingsGroup, SettingsItem } from '../../packages/openfilm/studio/ui/src/components/settings/ui.tsx';
import { studioHost } from '../../packages/openfilm/studio/ui/src/lib/host.ts';
import { BRAND } from '../brand.mjs';

const WORDS = {
  en: {
    about: 'About',
    title: 'Open-source licences',
    how: 'Third-party software in this Studio, and its licences.',
    open: 'Show',
    close: 'Close',
    beside: 'Its licence lies beside it in the app’s folder, in',
    failed: 'The list could not be read.',
  },
  'zh-CN': {
    about: '关于',
    title: '开源许可',
    how: 'Studio 使用的第三方软件及其许可。',
    open: '查看',
    close: '关闭',
    beside: '许可文件位于应用文件夹的',
    failed: '无法读取此清单。',
  },
  ja: {
    about: '情報',
    title: 'オープンソースライセンス',
    how: 'この Studio に使われている他の方々のソフトウェアと、その条件です。',
    open: '表示',
    close: '閉じる',
    beside: 'ライセンスはアプリのフォルダ内の次の場所にあります：',
    failed: '一覧を読み込めませんでした。',
  },
  ko: {
    about: '정보',
    title: '오픈 소스 라이선스',
    how: '이 Studio에 쓰인 다른 분들의 소프트웨어와 그 조건입니다.',
    open: '보기',
    close: '닫기',
    beside: '라이선스는 앱 폴더의 다음 위치에 함께 있습니다:',
    failed: '목록을 읽지 못했습니다.',
  },
  es: {
    about: 'Acerca de',
    title: 'Licencias de código abierto',
    how: 'El software de otros con el que está hecho este Studio, y sus condiciones.',
    open: 'Ver',
    close: 'Cerrar',
    beside: 'Su licencia está junto a él en la carpeta de la app, en',
    failed: 'No se pudo leer la lista.',
  },
} as const;
interface One {
  name: string;
  version?: string;
  licence: string;
  url: string;
  text?: number;
  where?: string;
}
type Licences = { list: One[]; texts: string[] };

export function About({ theirs }: { theirs: React.ReactNode }) {
  const say = WORDS[useLanguage()];
  const [open, setOpen] = React.useState(false);
  const [app, setApp] = React.useState(false); // a browser version has no updates to tell of
  React.useEffect(() => (theirs ? studioHost?.update?.onState?.((state) => setApp(Boolean(state))) : undefined), [theirs]);
  const licences = (
    <SettingsItem
      title={say.title}
      description={say.how}
      control={
        <SettingsButton data-testid="licences-open" onClick={() => setOpen(true)}>
          {say.open}
        </SettingsButton>
      }
    />
  );
  return (
    <>
      {theirs && app ? (
        <>
          {theirs}
          <SettingsGroup>{licences}</SettingsGroup>
        </>
      ) : (
        <SettingsGroup title={say.about}>
          <SettingsItem title={`${BRAND.name} ${BRAND.version}`} />
          {licences}
        </SettingsGroup>
      )}
      {open ? <Licences say={say} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function Licences({ say, onClose }: { say: (typeof WORDS)[keyof typeof WORDS]; onClose: () => void }) {
  const [all, setAll] = React.useState<Licences | null>(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    void fetch(`/assets/licences.json?${BRAND.version}`)
      .then((answer) => answer.json())
      .then(setAll, () => setFailed(true));
  }, []);
  React.useEffect(() => {
    /* Escape closes this alone: Settings, under it, leaves a key already handled (as their WhatsNew.tsx) */
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[10100] flex items-center justify-center bg-[var(--dialog-shade)] p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="licences-title"
        data-testid="licences"
        onClick={(event) => event.stopPropagation()}
        className="flex h-[min(760px,88vh)] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl border border-[var(--dialog-line)] bg-[var(--dialog-bg)] shadow-[var(--dialog-shadow)]"
      >
        <div className="flex items-center gap-3 px-6 pb-3 pt-6">
          <h2 id="licences-title" className="min-w-0 flex-1 text-[20px] font-semibold text-[var(--text)]">
            {say.title}
          </h2>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label={say.close}
            className="-mr-2 rounded-lg p-1.5 text-[var(--text-faint)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          {failed ? <p className="text-[14px] text-[var(--text-muted)]">{say.failed}</p> : null}
          {all?.list.map((one) => (
            <details key={`${one.name} ${one.version ?? ''}`} className="group border-b border-[var(--border)] last:border-0">
              <summary className="flex cursor-pointer list-none items-center gap-2 py-2.5 text-[14px] text-[var(--text)]">
                <ChevronRight size={14} aria-hidden className="shrink-0 text-[var(--text-faint)] transition group-open:rotate-90" />
                <span className="min-w-0 flex-1 truncate">
                  {one.name} <span className="text-[var(--text-faint)]">{one.version}</span>
                </span>
                <span className="shrink-0 text-[12.5px] text-[var(--text-muted)]">{one.licence}</span>
              </summary>
              <div className="pb-4 pl-[22px]">
                <a
                  href={one.url}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-[12.5px] text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--text)]"
                >
                  {one.url}
                </a>
                <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                  {one.text === undefined ? `${say.beside} ${one.where}` : all.texts[one.text]}
                </pre>
              </div>
            </details>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
