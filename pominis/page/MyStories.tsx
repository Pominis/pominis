/**
 * One's own stories, where OpenFilm has its creator studio: those that stand in the community, and those of this computer, each with the way to publish
 * it (the story's own "Share": plugins/story/src/share.tsx). To change or take down one that is published, and to read its numbers, one goes to its page on our website: there
 * is one place for that, and not two.
 */
import * as React from 'react';
import { Clapperboard, ExternalLink, Share2, Upload } from 'lucide-react';
import { PLUGIN_ICON, SKILL_ICON } from '../../packages/openfilm/studio/ui/src/components/feature-kinds.tsx';
import { workFilterForFocus, workFocus } from '../../packages/openfilm/studio/ui/src/components/library/my-works.ts';
import { useLanguage } from '../../packages/openfilm/studio/ui/src/i18n/index.ts';
import { askPublishKind } from '../../packages/openfilm/studio/ui/src/lib/community-share.ts';
import { studioHost } from '../../packages/openfilm/studio/ui/src/lib/host.ts';
import { closePlugins, openExample, showPluginsLine } from '../../packages/openfilm/studio/ui/src/lib/plugins-window.ts';
import { openNext } from './doors.ts';
import { online } from './online.ts';
import { inBrowser, sitePage } from './home/Films.tsx';
import { DesktopMark } from './DesktopMark.tsx';
import { socialWords } from '../../packages/openfilm/studio/ui/src/i18n/social.ts';
import { by, told } from './tongue.ts';
import { langOf } from './works.ts';

type There = {
  id: string;
  title: string;
  cover: string;
  state: 'draft' | 'public' | 'link' | 'down';
  likes: number;
  comments: number;
  played: number;
  held: unknown;
};
type Said = { signedIn: boolean; name: string; there: There[]; here: { id: string; title: string; there: string | null }[] };
const WORDS = {
  zh: {
    title: '我的作品',
    there: '在 Pominis 上',
    none: '暂无已发布的故事。',
    here: '此电脑上的故事',
    nothing: '暂无故事。故事完成后可在此发布。',
    publish: '发布',
    again: '检查修改',
    manage: '管理',
    signIn: '登录 Pominis 后可发布互动剧集，并查看已发布的作品。',
    go: '登录',
    state: { draft: '草稿', public: '所有人可见', link: '获得链接的人可见', down: '已下架' },
    held: '已被平台下架，原因见「管理」',
    numbers: (one: There) => `${one.played} 次播放 · ${one.likes} 个赞 · ${one.comments} 条评论`,
  },
  en: {
    title: 'Your work',
    there: 'On Pominis',
    none: 'Nothing published yet.',
    here: 'On this computer',
    nothing: 'No stories yet. Finished stories can be published here.',
    publish: 'Publish',
    again: 'Check for changes',
    manage: 'Manage',
    signIn: 'Sign in to Pominis to publish interactive series and to see the ones you have published.',
    go: 'Sign in',
    state: { draft: 'Draft', public: 'For everyone', link: 'For people with the link', down: 'Taken down' },
    held: 'Taken down by Pominis. See “Manage” for the reason',
    numbers: (one: There) => `${one.played} plays · ${one.likes} likes · ${one.comments} comments`,
  },
};

/** A finished video goes to other platforms from OpenFilm's own page for it, which opens theirs in windows of the app. */
export const canDistribute = () => !inBrowser() && Boolean(studioHost?.social);

/** The story's project, with its "Share" open. */
export function share(project: string): void {
  sessionStorage.setItem('pominis.share', project);
  openNext(project, 'story');
  closePlugins();
  studioHost?.tabs?.open(project);
}

/** What "Publish" offers in the community's window: one's stories, and a plugin or a skill on OpenFilm's page for it. */
export const publishStory = (t: (key: string) => string, mark: object) => [
  { id: 'story', label: t('communityHome.publishShort'), icon: <Clapperboard {...mark} />, onPick: () => showPluginsLine('publish') },
  {
    id: 'plugin',
    label: t('publishGuide.publish_plugin'),
    icon: <PLUGIN_ICON {...mark} />,
    onPick: () => askPublishKind('code', 'plugin'),
  },
  { id: 'skill', label: t('publishGuide.publish_skill'), icon: <SKILL_ICON {...mark} />, onPick: () => askPublishKind('code', 'skill') },
];
export const toolsTitle = () =>
  by({
    zh: '插件和技能',
    en: 'Plugins and skills',
    ja: 'プラグインとスキル',
    ko: '플러그인과 스킬',
    es: 'Plugins y habilidades',
  });
/** Of one's own works the plugins and skills: their list, or one of them (OpenFilm's my-works.ts). */
export const ofTools = (focus?: string | null) => Boolean(focus && (/^skill:/.test(focus) || workFilterForFocus(focus) === 'tools'));

export type Mine = typeof WORDS.zh;
export const storiesTitle = (language: string) => told('mine', WORDS, language).title;

export function MyStories(): React.JSX.Element {
  const language = useLanguage();
  const w = told('mine', WORDS, language);
  const [said, set] = React.useState<Said | null>(null);
  React.useEffect(() => {
    let gone = false;
    const read = () =>
      void fetch(`/api/pominis/stories?lang=${langOf(language)}`)
        .then((res) => (res.ok ? (res.json() as Promise<Said>) : null))
        .then(
          (one) => {
            if (!gone && one) set(one);
          },
          () => {},
        );
    read();
    window.addEventListener('focus', read); // back from the website, or signed in
    return () => {
      gone = true;
      window.removeEventListener('focus', read);
    };
  }, [language]);
  const row = (key: string, picture: React.ReactNode, title: string, small: string, rest: React.ReactNode, open?: () => void) => (
    <li key={key} data-testid={`my-story-${key}`}>
      <button type="button" className="pof-mine-open" disabled={!open} onClick={open}>
        {picture}
        <span>
          <b>{title}</b>
          <small>{small}</small>
        </span>
      </button>
      {rest}
    </li>
  );
  const pages = sitePage();
  const tools = () => showPluginsLine('publish', workFocus('tools'));
  return (
    <div className="pof-mine" data-testid="my-stories">
      {said && !said.signedIn ? (
        <p className="pof-mine-in">
          {w.signIn}
          <button type="button" onClick={() => void fetch('/api/providers/openfilm/sign-in', { method: 'POST' })}>
            {w.go}
          </button>
        </p>
      ) : null}
      {said?.signedIn ? (
        <section>
          <h2>{w.there}</h2>
          {said.there.length ? (
            <ul>
              {said.there.map((one) =>
                row(
                  one.id,
                  <img src={one.cover} alt="" loading="lazy" />,
                  one.title,
                  one.held ? w.held : one.state === 'draft' ? w.state.draft : `${w.state[one.state]} · ${w.numbers(one)}`,
                  <a href={`${pages}/w/me`} target="_blank" rel="noreferrer">
                    <ExternalLink size={14} aria-hidden />
                    {w.manage}
                  </a>,
                  one.state === 'public' && !one.held ? () => openExample(`${said.name}.${one.id}`) : undefined,
                ),
              )}
            </ul>
          ) : (
            <p>{w.none}</p>
          )}
        </section>
      ) : null}
      {said ? (
        <section>
          <h2>
            {online()
              ? by({ zh: '我的项目', en: 'Your projects', ja: 'マイプロジェクト', ko: '내 프로젝트', es: 'Tus proyectos' })
              : w.here}
          </h2>
          {said.here.length ? (
            <ul>
              {said.here.map((one) =>
                row(
                  one.id,
                  <img
                    src={`/api/pominis/cover/${encodeURIComponent(one.id)}`}
                    alt=""
                    loading="lazy"
                    onError={(event) => {
                      event.currentTarget.style.visibility = 'hidden';
                    }}
                  />,
                  one.title,
                  '',
                  <button type="button" data-testid="my-story-publish" onClick={() => share(one.id)}>
                    <Upload size={14} aria-hidden />
                    {one.there ? w.again : w.publish}
                  </button>,
                  () => share(one.id),
                ),
              )}
            </ul>
          ) : (
            <p>{w.nothing}</p>
          )}
        </section>
      ) : null}
      {said?.signedIn ? (
        <section>
          <ul>
            <li data-testid="my-tools">
              <button type="button" className="pof-mine-open" onClick={tools}>
                <span>
                  <b>{toolsTitle()}</b>
                </span>
              </button>
              <button type="button" onClick={tools}>
                {w.manage}
              </button>
            </li>
          </ul>
        </section>
      ) : null}
      {said ? (
        <section>
          <ul>
            <li>
              <span className="pof-mine-open">
                <span>
                  <b>{socialWords(language)('distribute')}</b>
                </span>
              </span>
              {canDistribute() ? (
                <button type="button" data-testid="my-story-elsewhere" onClick={() => showPluginsLine('studio', 'social:overview')}>
                  <Share2 size={14} aria-hidden />
                  {socialWords(language)('choose')}
                </button>
              ) : (
                <DesktopMark />
              )}
            </li>
          </ul>
        </section>
      ) : null}
    </div>
  );
}
