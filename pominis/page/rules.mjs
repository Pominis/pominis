/**
 * What the page shows differently from OpenFilm's, said as rules and applied while the page is built, so their files stay as they
 * are: our name and mark, our first words, and their community, account and website only once there is one of ours (../brand.mjs). Each
 * rule names the file and the text it stands for, and the build stops when one of them is not found any more (after an update of theirs).
 * So the text is as short as it can be and still be the only one, and hangs on names, not on what stands beside them. What only has to be
 * known in a file (an import, `first`) stands before its first line and hangs on nothing.
 */
import { BRAND } from '../brand.mjs';
import { inWords } from '../app/names.mjs';
import { KIND_NAMES, KINDS } from '../community/genres.mjs';
import { EYE } from './eye.mjs';
import { whereItStands } from './online-words.mjs';
import { TONE } from './tone.mjs';
import { WINDOW } from './window.mjs';
const UI = 'packages/openfilm/studio/ui/src/';
const CHAT = 'apps/desktop/chat/src/';
/** Rules that hold as long as there is no such address of ours. */
const without = (address, ...rules) => (address ? [] : rules);
const MENU = `${UI}components/AppMenu.tsx`;
const ACCOUNT = `${UI}components/settings/AccountGroup.tsx`;
const WINDOW_AT = `${UI}lib/plugins-window.ts`;

const PAGE = '../../../../../../../pominis/page/';
/**
 * With a community of ours: OpenFilm's own window of it, with the works of our website in it. A film there is a story one plays, so its page has our player
 * (Stage.tsx) and, beside Remix, "Write your own ending"; a story whose maker keeps it to themselves is a film without its project. One's own stories stand where the
 * creator studio was (MyStories.tsx), and from there one comes to what one has published of plugins and skills, which is OpenFilm's own page. Posts and collections
 * have no place as long as there is nothing in them.
 */
const COMMUNITY = [
  // in the order of the work: a story, a plugin, a skill; what else OpenFilm takes (packs, subjects, articles) has no place here yet
  { file: `${UI}components/CommunityFrame.tsx`, first: "import { publishStory } from '../../../../../../pominis/page/MyStories.tsx';" },
  {
    file: `${UI}components/CommunityFrame.tsx`,
    from: "  const filmShare = usePart('community.film');",
    to: "  const filmShare = usePart('community.film');\n  if (studio !== null) return publishStory(t, mark);",
  },
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    first: `import { MyStories, canDistribute, ofTools, storiesTitle, toolsTitle } from '${PAGE}MyStories.tsx';`,
  },
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    from: "  if (line === 'publish') {",
    to: "  if (((['publish'] as PluginsLine[]).includes(line) && !ofTools(sub)) || (line === 'studio' && !(sub?.startsWith('social:') && canDistribute()))) return <PluginsPage title={storiesTitle(lang)}><MyStories /></PluginsPage>;\n  if (line === 'publish') {",
  },
  // of OpenFilm's page of one's works the plugins and skills alone, without the places beside it (collections, followers, a guide to what is not published here)
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    from: '<CreatorStudio section="works" profile={me.profile} title={packText(\'mine\')} noHead={workFilterForFocus(sub) === undefined}>{body}</CreatorStudio>',
    to: '<PluginsPage title={toolsTitle()} noHead={workFilterForFocus(sub) === undefined}>{body}</PluginsPage>',
  },
  { file: `${UI}components/library/MyWorks.tsx`, from: '{SECTIONS.map(k => (', to: '{SECTIONS.filter(() => false as boolean).map(k => (' },
  // its page of videos for other platforms is reached from there, and its own first page is that one
  {
    file: `${UI}components/library/CreatorStudio.tsx`,
    from: "showPluginsLine('studio', id === 'overview' ? null : 'social:' + id)",
    to: "showPluginsLine('studio', 'social:' + id)",
  },
  {
    file: `${UI}components/PluginsWindow.tsx`,
    from: "...(line === 'publish' ? [{ label: packText('mine')",
    to: "...((false as boolean) ? [{ label: packText('mine')",
  },
  { file: `${UI}i18n/en.ts`, from: 'title: "Creator Studio"', to: 'title: "Your work"' },
  { file: `${UI}i18n/zh-CN.ts`, from: 'title: "创作者中心"', to: 'title: "我的作品"' },
  { file: `${UI}i18n/ja.ts`, from: 'title: "クリエイタースタジオ"', to: 'title: "自分の作品"' },
  { file: `${UI}i18n/ko.ts`, from: 'title: "크리에이터 스튜디오"', to: 'title: "내 작품"' },
  { file: `${UI}i18n/es.ts`, from: 'title: "Estudio de creador"', to: 'title: "Tus obras"' },
  // who made plugins and packs is told where these are; the makers here are those of stories, and the website's name over an old one is nobody
  { file: `${UI}components/library/PluginsPane.tsx`, first: `import { nobody } from '${PAGE}works.ts';` },
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    from: '      if (!owner) return;\n',
    to: "      if (!owner || nobody(owner) || kind !== 'films') return;\n",
  },
  {
    file: `${UI}components/library/FilmPage.tsx`,
    from: 'className={styles.who} onClick',
    to: 'className={styles.who} disabled={nobody(name)} onClick',
  },
  {
    file: `${UI}components/library/FilmPage.tsx`,
    from: ': <FollowButton name={name} say={say} />}',
    to: ': nobody(name) ? null : <FollowButton name={name} say={say} />}',
  },
  {
    file: `${UI}components/library/FilmPage.tsx`,
    from: 'followers === null ? `@${name}` :',
    to: "nobody(name) ? '' : followers === null ? `@${name}` :",
  },
  // the address of somebody's page is the website's, where it is copied and where it is read
  { file: `${UI}components/library/CommunityHome.tsx`, first: "import { workUrl } from '@/lib/work-links';" },
  {
    file: `${UI}components/library/CommunityHome.tsx`,
    from: 'const link = `https://openfilm.dev/@${name}`;',
    to: 'const link = workUrl(`user:${name}`);',
  },
  {
    file: `${UI}components/library/CommunityHome.tsx`,
    from: 'text: `openfilm.dev/@${name}` },',
    to: "text: workUrl(`user:${name}`).replace(/^https?:\\/\\//, '') },",
  },
  // whoever has no picture: the first sign of the name one reads, on a colour made of it, as on the website
  { file: `${UI}components/library/CommunityHome.tsx`, first: `import { faceColour } from '${PAGE}works.ts';` },
  {
    file: `${UI}components/library/CommunityHome.tsx`,
    from: '  const shown = makerName(name);\n  const hue = hueOf(name);',
    to: '  const shown = usePublicMaker(name)?.displayName || makerName(name);',
  },
  {
    file: `${UI}components/library/CommunityHome.tsx`,
    from: '{ background: `oklch(0.62 0.13 ${hue})`, color:',
    to: '{ background: faceColour(shown), color:',
  },
  ...(BRAND.community
    ? [
        { file: `${UI}components/Notifications.tsx`, first: `import { faceColour } from '${PAGE.replace('../', '')}works.ts';` },
        {
          file: `${UI}components/Notifications.tsx`,
          from: 'style={{ background: `oklch(0.62 0.13 ${hue})` }}',
          to: 'style={{ background: faceColour(actor.displayName || actor.name) }}',
        },
      ]
    : []),
  { file: `${UI}components/library/CommunityHome.tsx`, from: 'shown.slice(0, 1).toUpperCase()', to: '[...shown][0]?.toUpperCase()' },
  // beside the title of a story how long it is and how many endings it has, where a film has its kind and its length
  { file: `${UI}components/library/FilmCard.tsx`, first: `import { factsOf } from '${PAGE}Stage.tsx';` },
  {
    file: `${UI}components/library/FilmCard.tsx`,
    from: '  const kind = useFilmKind()(film);\n',
    to: '  const theirs = useFilmKind()(film);\n  const kind = factsOf(film, language) || theirs;\n',
  },
  // under the hand a card plays the film's few silent seconds, as on the website: here, and among those below the first page; a heart nobody has pressed yet has no 0 beside it
  { file: `${UI}components/library/FilmCard.tsx`, first: `import { clipOf } from '${PAGE}works.ts';` },
  {
    file: `${UI}components/library/FilmCard.tsx`,
    from: '  const poster = film.picture ?? film.poster;\n',
    to: '  const poster = film.picture ?? film.poster;\n  const clip = clipOf(film) ?? film.video;\n',
  },
  { file: `${UI}components/library/FilmCard.tsx`, from: 'if (!pointed || !film.video)', to: 'if (!pointed || !clip)' },
  { file: `${UI}components/library/FilmCard.tsx`, from: '[pointed, film.video, ', to: '[pointed, clip, ' },
  { file: `${UI}components/library/FilmCard.tsx`, from: '{playing && film.video ? (', to: '{playing && clip ? (' },
  { file: `${UI}components/library/FilmCard.tsx`, from: '<video src={film.video} ', to: '<video src={clip} ' },
  { file: `${UI}components/chat-home/Inspiration.tsx`, first: `import { clipOf } from '${PAGE}works.ts';` },
  // a visitor is told that an account is needed, and not that something has failed (away.ts)
  { file: `${UI}i18n/index.ts`, first: "import { reason } from '../../../../../../pominis/page/away.ts';" },
  {
    file: `${UI}i18n/index.ts`,
    from: 'export function lookup(path: string, language: Language = current()): string {\n',
    to: 'export function lookup(path: string, language: Language = current()): string {\n  const visitor = reason(path);\n  if (visitor) return visitor;\n',
  },
  { file: `${UI}i18n/library-files.ts`, first: "import { orSignIn } from '../../../../../../pominis/page/away.ts';" },
  {
    file: `${UI}i18n/library-files.ts`,
    from: '(lang: Language, key: keyof typeof words): string => words[key][index[lang]]!;',
    to: "(lang: Language, key: keyof typeof words): string => (key === 'failed' ? orSignIn(words.failed[index[lang]]!) : words[key][index[lang]]!);",
  },
  // whoever types a word looks among all films: the words offered under the field are of all of them, whatever kind is open
  {
    file: `${UI}components/library/FilmsPage.tsx`,
    from: '    .filter((f) => isPicked(f, pick))\n    .filter((f) => choice.source',
    to: '    .filter((f) => q || isPicked(f, pick))\n    .filter((f) => choice.source',
  },
  // which encoder wrote a film, and why not another one, is said where there was a choice: the browser has one, and "the renderer changed the encoder" was no change (../web/tab/films.mjs)
  {
    file: 'plugins/cut/src/components/export/ExportTray.tsx',
    from: '{(job.encoder || job.composition || job.encoderReason) && (',
    to: "{job.encoder !== 'h264_webcodecs' && (job.encoder || job.composition || job.encoderReason) && (",
  },
  // "Activities" stands among the kinds of films when the community has one; without, the word (orange since 1.0.0) led to an empty page
  { file: `${UI}components/chat-home/Inspiration.tsx`, first: "import { useActivities } from '@/lib/activities';" },
  {
    file: `${UI}components/chat-home/Inspiration.tsx`,
    from: "    { id: 'activities', label: t('activity.title') },\n",
    to: "    ...(useActivities()?.length ? [{ id: 'activities', label: t('activity.title') }] : []),\n",
  },
  {
    file: `${UI}components/chat-home/Inspiration.tsx`,
    from: 'const selected = pick.group ? videos',
    to: 'const selected = pick.group && !words ? videos',
  },
  {
    file: `${UI}components/chat-home/Inspiration.tsx`,
    from: 'const preview = film.playback?.preview || film.video;',
    to: 'const preview = clipOf(film) || film.playback?.preview || film.video;',
  },
  {
    file: `${UI}components/chat-home/Inspiration.tsx`,
    from: '{compactCount(social.counts[entry]?.likes ?? 0, language)}',
    to: '{social.counts[entry]?.likes ? compactCount(social.counts[entry]!.likes, language) : null}',
  },
  {
    file: `${UI}components/library/FilmBillboard.tsx`,
    first: `import { factsOf } from '${PAGE}Stage.tsx'; import { bareOf } from '${PAGE}works.ts';`,
  },
  { file: `${UI}components/library/FilmBillboard.tsx`, from: '{[kind, length,', to: '{[factsOf(film, language) || kind, length,' },
  // where the title stands in words over the picture or beside it, the picture is the one without it
  {
    file: `${UI}components/library/FilmBillboard.tsx`,
    from: '<CardPicture src={(f.picture ?? f.poster)!} direct={f.pictureAt}',
    to: '<CardPicture src={bareOf(f)}',
  },
  {
    file: `${UI}components/library/FilmPage.tsx`,
    from: 'null, length, spoken ?',
    to: 'null, factsOf(film, language) || length, spoken && !factsOf(film, language) ?',
  },
  // the page of a story
  { file: `${UI}components/library/ExamplePage.tsx`, first: `import { asShown, landed } from '${PAGE}works.ts';` },
  {
    file: `${UI}components/library/ExamplePage.tsx`,
    from: 'const film = films?.find((e) => e.id === id) ?? null;',
    to: 'const film = asShown(films?.find((e) => e.id === id) ?? null);',
  },
  {
    file: `${UI}components/library/ExamplePage.tsx`,
    from: 'closePlugins(); openProject(made); }}',
    to: 'closePlugins(); landed(made); openProject(made); }}',
  },
  { file: `${UI}components/library/FilmsPage.tsx`, first: `import { asShown } from '${PAGE}works.ts';` },
  {
    file: `${UI}components/library/FilmsPage.tsx`,
    from: 'const films = useFilms(examples);',
    to: 'const films = useFilms(examples)?.map(asShown) ?? null;',
  },
  {
    file: `${UI}components/library/FilmPage.tsx`,
    first: `import { OwnEnding, StoryStage, StoryTalk, factsOf, ownEnding } from '${PAGE}Stage.tsx'; import { nobody } from '${PAGE}works.ts';`,
  },
  {
    file: `${UI}components/library/FilmPage.tsx`,
    from: '<FilmPlayer ref={player}',
    to: '<StoryStage film={film} own={film.videoOnly ? undefined : () => ownEnding(remix)} ref={player}',
  },
  {
    file: `${UI}components/library/FilmPage.tsx`,
    from: '{entry ? likeButton() : null}\n',
    to: '{entry ? likeButton() : null}\n                <OwnEnding film={film} className={styles.pill} onRemix={remix} />\n',
  },
  { file: `${UI}components/library/FilmPage.tsx`, from: "null, 'CC BY 4.0',", to: 'null,' },
  {
    file: `${UI}components/library/FilmPage.tsx`,
    from: '<CommentsSection entry={entry} op={owner} side={beside} />',
    to: '<StoryTalk film={film}><CommentsSection entry={entry} op={owner} side={beside} /></StoryTalk>',
  },
  // a film's folder is something an assistant can read, a story of the community is not: no button that shows it to the AI
  { file: `${UI}components/library/FilmPage.tsx`, from: 'const canAsk = !film.videoOnly &&', to: 'const canAsk = (false as boolean) &&' },
  // the kinds of stories, in the words of the website: each stands for itself, where OpenFilm has groups of kinds; a second row with that one kind again is none, on the home and on the page of all
  {
    file: `${UI}lib/film-kinds.ts`,
    from: 'export const FILM_KIND_GROUPS: readonly { group: string; kinds: readonly string[] }[] = [',
    to: `export const FILM_KIND_GROUPS: readonly { group: string; kinds: readonly string[] }[] = ${JSON.stringify(
      KINDS,
    )}.map((kind) => ({ group: kind, kinds: [kind] }));\nexport const THEIRS: typeof FILM_KIND_GROUPS = [`,
  },
  {
    file: `${UI}components/library/FilmKinds.tsx`,
    from: 'if (!pick.group) return null;',
    to: 'if (!pick.group || (kindsAmong(films, pick.group).join() === pick.group && !stylesAmong(films, pick).length)) return null;',
  },
  ...[
    ['en', 'Music', 'Life'],
    ['zh-CN', '音乐', '生活'],
    ['ja', '音楽', '暮らし'],
    ['ko', '음악', '일상'],
    ['es', 'Música', 'Vida'],
  ].flatMap(([language, music, life]) => {
    const words = KIND_NAMES[language.slice(0, 2)];
    const file = `${UI}i18n/${language}.ts`;
    const said = KINDS.flatMap((kind, n) => (kind === 'life' ? [] : [`${kind}: ${JSON.stringify(words[n])}, `])).join('');
    return [
      { file, from: `cat: { music: "${music}"`, to: `cat: { ${said}music: "${music}"` },
      { file, from: `, life: "${life}"`, to: `, life: "${words[KINDS.indexOf('life')]}"` },
    ];
  }),
  // a story's own page is changed on the website, where its numbers stand, too
  { file: `${UI}components/library/FilmPage.tsx`, from: "showPluginsLine('publish', entry)", to: "showPluginsLine('publish')" },
];

export const RULES = [
  // a film goes to our website, not into their community
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    from: "const communityFilm = usePart('community.film');",
    to: "const communityFilm = null as ReturnType<typeof usePart<'community.film'>> | null;",
  },
  // links under the menu and in the settings: ours (links.ts stands in place of their list); one without an address has no button
  {
    file: MENU,
    from: 'const link = (label: string, href: string, icon: React.ReactNode) => (',
    to: 'const link = (label: string, href: string, icon: React.ReactNode) => !href ? null : (',
  },
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: "const LINKS = [\n  { label: 'settings.links.github', href: 'https://github.com/openfilm/openfilm' },\n  { label: 'settings.links.site', href: 'https://openfilm.dev' },\n",
    to: `const LINKS: { label: string; href: string }[] = [\n${[
      ['github', BRAND.repository],
      ['site', BRAND.site],
    ]
      .map(([what, href]) => (href ? `  { label: 'settings.links.${what}', href: '${href}' },\n` : ''))
      .join('')}`,
  },
  ...without(BRAND.discord, {
    file: MENU,
    from: '<button ref={communityTrigger} type="button" role="menuitem"',
    to: '<button hidden ref={communityTrigger} type="button" role="none"',
  }),
  // an account: signing in, topping up
  ...without(
    BRAND.service,
    { file: WINDOW_AT, from: 'if (next.open && !keepsakeScope() &&', to: 'if (next.open && (false as boolean) &&' },
    { file: MENU, from: 'const signIn = !scope && <button', to: 'const signIn = (false as boolean) && <button' },
    // it waits for an account their list of services has; here the list has none, and the line would read "Reading account…" for ever
    { file: MENU, from: '    {login.own\n', to: '    {login.own || !(false as boolean)\n' },
    {
      file: `${UI}components/settings/SettingsModal.tsx`,
      from: "const ownNav = (): OwnSection[] => ['account', 'general',",
      to: "const ownNav = (): OwnSection[] => ['general',",
    },
  ),
  // the account's credits stand in the menu, below who one is, with the way to more (Credits.tsx)
  ...(BRAND.service
    ? [
        { file: MENU, first: "import { Credits } from '../../../../../../pominis/page/Credits.tsx';" },
        {
          file: MENU,
          from: '        <button type="button" role="menuitem" tabIndex={-1} className={styles.panelButton} data-account-row="studio"',
          to: '        <Credits className={styles.panelButton} onPick={onPick} />\n        <button type="button" role="menuitem" tabIndex={-1} className={styles.panelButton} data-account-row="studio"',
        },
        // their page of the account: who one is, and the way to ours on the website, where the credits, the plan and the account are. What their app draws over it reads OpenFilm's own bills
        {
          file: ACCOUNT,
          first: `import { faceColour } from '${PAGE}works.ts'; import { sitePage } from '${PAGE}home/Films.tsx'; import { online } from '${PAGE}online.ts'; import { by } from '${PAGE}tongue.ts';`,
        },
        // online nothing is made or kept without an account: "completely free, no sign-in required", with the ways to one's own assistants, is the page of one's own computer
        {
          file: ACCOUNT,
          from: "{(state === 'local' || state === 'signing-in') && (",
          to: "{online() && (state === 'local' || state === 'signing-in') ? <SettingsItem mark={<User size={18} strokeWidth={1.75} aria-hidden />} title={by({ zh: '登录后即可创作并保存作品。', en: 'Sign in to make and save your work.', ja: 'ログインすると、作品を作って保存できます。', ko: '로그인하면 작품을 만들고 저장할 수 있습니다.', es: 'Inicia sesión para crear y guardar tus obras.' })} description={problem} control={cancel ?? <SettingsButton variant=\"primary\" disabled={busy} onClick={() => void hook.signIn('openfilm')}>{t('settings.account.signIn')}</SettingsButton>} /> : (state === 'local' || state === 'signing-in') && (",
        },
        { file: ACCOUNT, from: 'studioHost?.settings?.accountView && own.accountId;', to: '(false as boolean) && own.accountId;' },
        { file: ACCOUNT, from: 'href="https://openfilm.dev/account#usage"', to: "href={sitePage('/w/account/credits')}" },
        {
          file: ACCOUNT,
          from: `websiteOnly')} control={\n        <SettingsLinkButton href="https://openfilm.dev/account#account">`,
          to: "websiteOnly')} control={\n        <SettingsLinkButton href={sitePage('/w/account')}>",
        },
        {
          file: ACCOUNT,
          from: `revokeUnconfirmed')}</p>\n      <SettingsLinkButton href="https://openfilm.dev/account#account">`,
          to: "revokeUnconfirmed')}</p>\n      <SettingsLinkButton href={sitePage('/w/account')}>",
        },
        { file: `${UI}components/settings/AgentsSection.tsx`, first: `import { sitePage } from '${PAGE}home/Films.tsx';` },
        {
          file: `${UI}components/settings/AgentsSection.tsx`,
          from: 'href={`https://${PROVIDER_SITES.openfilm}/account`}',
          to: "href={sitePage('/w/account')}",
        },
        {
          file: `${UI}lib/providers.ts`,
          from: "= { openfilm: 'openfilm.dev' };",
          to: `= { openfilm: '${BRAND.site.replace(/^https?:\/\//, '')}' };`,
        },
        // whoever has no picture: the first sign of the name on its colour, here and in the menu, as on the website
        {
          file: ACCOUNT,
          from: '<span aria-hidden className={`grid size-[104px] place-items-center rounded-full text-[38px] tracking-[-0.02em] text-white ${styles.letters}`}>{lettersOf(name)}</span>',
          to: '<span aria-hidden style={{ background: faceColour(name) }} className="grid size-[104px] place-items-center rounded-full text-[52px] leading-none text-white">{[...name][0]?.toUpperCase()}</span>',
        },
        {
          file: ACCOUNT,
          from: '<span style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }} className="flex shrink-0 items-center justify-center rounded-full bg-[var(--primary)] font-semibold uppercase text-[var(--on-primary)]">',
          to: '<span style={{ width: size, height: size, fontSize: Math.round(size * 0.5), background: faceColour(name) }} className="flex shrink-0 items-center justify-center rounded-full font-medium uppercase leading-none text-white">',
        },
      ]
    : []),
  // a community: notices, sharing films and packs there, the works of others. Their window shows what this Studio has: plugins, skills, the library, the table of models
  ...without(
    BRAND.community,
    {
      file: `${UI}shell/top-bar.tsx`,
      from: '<AppMenu sidebar onSettings={frame.setSettingsOpen} /><NotificationsButton key={scope} />',
      to: '<AppMenu sidebar onSettings={frame.setSettingsOpen} />',
    },
    {
      file: `${UI}components/CommunityFrame.tsx`,
      from: "publish && service !== 'unavailable' ?",
      to: "(false as boolean) && publish && service !== 'unavailable' ?",
    },
    {
      file: `${UI}components/library/StoreBar.tsx`,
      from: "publish={publish && !('items' in publish",
      to: "publish={(false as boolean) && publish && !('items' in publish",
    },
  ),
  ...(BRAND.community ? COMMUNITY : []),
  // what there is to add, and what one has of it, are OpenFilm's Tools (Library, `COMMUNITY` in each): they ask for an account before they are shown, and its community's they are. Here it is a list of ours
  // (../plugins.json) and the free library, for everybody; and where there is no account at all, nothing asks for one
  {
    file: `${UI}lib/sign-in-gate.ts`,
    from: '  if (signedInNow()) return true;\n',
    to: `  if (signedInNow()${BRAND.service ? " || reason === 'community'" : ' || !(false as boolean)'}) return true;\n`,
  },
  {
    file: WINDOW_AT,
    from: "if (!publicPage(next) && !requireAccount('community', ",
    to: "if (!publicPage(next) && !requireAccount('publish', ",
  }, // what is one's own there, still
  { file: WINDOW_AT, from: "return line === 'examples' ||", to: "return line === 'sources' || line === 'examples' ||" },
  // it is out, and not handed in (`AT_ONCE`, below)
  { file: `${UI}i18n/en.ts`, from: 'sent: "“{name}” is submitted"', to: 'sent: "“{name}” is published"' },
  { file: `${UI}i18n/zh-CN.ts`, from: 'sent: "「{name}」已提交"', to: 'sent: "「{name}」已发布"' },
  { file: `${UI}i18n/ja.ts`, from: 'sent: "「{name}」を提出しました"', to: 'sent: "「{name}」を公開しました"' },
  { file: `${UI}i18n/ko.ts`, from: 'sent: "‘{name}’을(를) 제출했습니다"', to: 'sent: "‘{name}’을(를) 게시했습니다"' },
  { file: `${UI}i18n/es.ts`, from: 'sent: "«{name}» se ha enviado"', to: 'sent: "«{name}» se ha publicado"' },
  // what is said about a plugin or a skill has no place at our service yet: no tab for it on their pages
  {
    file: `${UI}components/chat-home/tools/ToolPage.tsx`,
    from: "...(about.source === 'official' && !connector ? ['comments' as const] : []),",
    to: "...((false as boolean) && about.source === 'official' && !connector ? ['comments' as const] : []),",
  },
  {
    file: `${UI}components/SkillPage.tsx`,
    from: "...(entry ? [{ id: 'comments' as const",
    to: "...((false as boolean) && entry ? [{ id: 'comments' as const",
  },
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    from: "tabs={entry ? <WorkTabs tabs={[{ id: 'about' as const",
    to: "tabs={(false as boolean) && entry ? <WorkTabs tabs={[{ id: 'about' as const",
  },
  // where there is no community, none takes one of somebody's: no way to publish in the corner of those pages
  ...without(BRAND.community, {
    file: `${UI}lib/library-kinds.ts`,
    from: "kind is PublishToolKind => kind === 'skill' || kind === 'connector' || kind === 'plugin';",
    to: "kind is PublishToolKind => (false as boolean) && (kind === 'skill' || kind === 'connector' || kind === 'plugin');",
  }),
  // nor does anything take a pack, a subject or material, beside the packs and in the menus (ContextMenu, below)
  {
    file: `${UI}components/library-page/MediaCommunity.tsx`,
    from: 'const guide = !pack && (!id || replacements) && (',
    to: 'const guide = (false as boolean) && !pack && (!id || replacements) && (',
  },
  // the ways to begin a project: the films of their community are none here; an example is a story of ours (sample.ts), and beside the folder of somebody's project stand an empty board, a script, finished clips and a story file (FirstPage.tsx).
  {
    file: `${UI}components/ProjectStarts.tsx`,
    first:
      "import { openSample } from '../../../../../../pominis/page/sample.ts'; import { ways } from '../../../../../../pominis/page/FirstPage.tsx';",
  },
  { file: `${UI}components/ProjectStarts.tsx`, from: "openPlugins({ line: 'examples' })", to: 'void openSample()' },
  {
    file: `${UI}components/ProjectStarts.tsx`,
    from: "    { id: 'folder', label:",
    to: "    ...ways(icon),\n    { id: 'folder', label:",
  },
  {
    file: `${UI}components/ProjectStarts.tsx`,
    from: "t('desktopNavigation.startBlank'), onNew, true)",
    to: "t('desktopNavigation.startBlank'), ways(mark)[0].onSelect, true)",
  },
  // a story's card on the shelf shows its first picture (../web/story-name.mjs); a film's shows what it did
  {
    file: `${UI}lib/projects-page.ts`,
    from: '  return `${at}?v=${',
    to: '  return `/api/pominis/cover/${encodeURIComponent(project.id)}?v=${',
  },
  // one's own library has one name: theirs is "Library" in the menu, "My library" in the list and "Mine" while it is empty
  { file: `${UI}i18n/en.ts`, from: 'emptyTitle: "Nothing in Mine yet"', to: 'emptyTitle: "Nothing in your library yet"' },
  {
    file: `${UI}i18n/en.ts`,
    from: 'emptyBody: "What is in Mine is there in every project:',
    to: 'emptyBody: "What is in your library is there in every project:',
  },
  { file: `${UI}i18n/en.ts`, from: 'choose Save to Mine. Keep it in order', to: 'choose Save to Library. Keep it in order' },
  // what somebody says into the microphone is heard with the credits of their account, or by a model on their own computer
  ...[
    [
      'en',
      "Heard by OpenFilm\\'s own model, or by one installed on this computer",
      'Uses credits; a model installed on this computer uses none',
    ],
    [
      'zh-CN',
      '按下输入框里的麦克风，说话代替打字。用 OpenFilm 提供的模型，也可以换成装在这台电脑上的模型',
      '使用输入框中的麦克风输入文字，按时长消耗积分；使用本机安装的模型不消耗积分',
    ],
    [
      'ja',
      'OpenFilm のモデルか、このコンピューターに入れたモデルが聞き取ります',
      'クレジットを使います。このコンピューターに入れたモデルでは使いません',
    ],
    ['ko', 'OpenFilm의 모델이나 이 컴퓨터에 설치한 모델이 듣습니다', '크레딧을 사용합니다. 이 컴퓨터에 설치한 모델은 사용하지 않습니다'],
    [
      'es',
      'Te escucha el modelo de OpenFilm o uno instalado en este ordenador',
      'Usa créditos; un modelo instalado en este ordenador no los usa',
    ],
  ].map(([language, from, to]) => ({ file: `${UI}i18n/${language}.ts`, from, to })),
  // a page that is open while the Studio is started again: what to do stands in our words, without an address to be typed
  {
    file: `${UI}App.tsx`,
    from: '<p className="mt-3 rounded-lg bg-[var(--bg-field)] px-3 py-2 font-mono',
    to: '<p hidden className="mt-3 rounded-lg bg-[var(--bg-field)] px-3 py-2 font-mono',
  },
  // a film is called what the window says it will be called, not by the folder of its time line ("way-e1 1080p.mp4")
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    from: 'const fileName = typedName || timelineName;',
    to: "const fileName = typedName || timelineName || (toDrafts || dest === 'media' ? '' : props.title);",
  },
  // the account's credits are ours: said in our words, with the way to more of them; other services keep theirs
  {
    file: `${CHAT}components/BalanceNotice.tsx`,
    first: "import { dry, moreCredits } from '../../../../../pominis/page/purse.ts';",
  },
  {
    file: `${CHAT}components/BalanceNotice.tsx`,
    from: '  const t = useT();\n',
    to: `  const t = useT();
  if (balance.provider === '${BRAND.maker}') {
    const say = dry();
    return (
      <Notice tone="warn" title={say.title} onClose={onClose}
        actions={say.asked() ? null : <CardButton weight="primary" onClick={() => moreCredits()}>{say.buy}</CardButton>}>
        {say.kept}
      </Notice>
    );
  }
`,
  },
  { file: `${UI}components/SpendAsks.tsx`, first: "import { dry, moreCredits } from '../../../../../../pominis/page/purse.ts';" },
  // the story's own card says it already, with what is left and what going on takes: then this one stands back (look.css)
  { file: `${CHAT}components/SpendAskCard.tsx`, first: "import { dry } from '../../../../../pominis/page/purse.ts';" },
  {
    file: `${CHAT}components/SpendAskCard.tsx`,
    from: '<CardButton weight="primary" disabled={Boolean(changes)}',
    to: '<CardButton weight="primary" data-credits={ask.allowLabel === dry().buy || undefined} disabled={Boolean(changes)}',
  },
  {
    file: `${UI}components/SpendAsks.tsx`,
    from: 'if (allow) void api.openBilling(one.providerId).catch(() => {});',
    to: `if (allow && one.provider === '${BRAND.maker}') moreCredits();\n      else if (allow) void api.openBilling(one.providerId).catch(() => {});`,
  },
  {
    file: `${UI}components/SpendAsks.tsx`,
    from: "  if (ask.kind === 'balance') {\n",
    to: `  if (ask.kind === 'balance' && ask.provider === '${BRAND.maker}') return { id: ask.id, title: dry().title, body: dry().kept, allowLabel: dry().buy, denyLabel: t('asks.close') };\n  if (ask.kind === 'balance') {\n`,
  },
  // online nobody "starts the Studio again": it is ours to look after, and what was made lies there
  { file: `${UI}App.tsx`, first: "import { away as pominisAway } from '../../../../../pominis/page/online.ts';" },
  {
    file: `${UI}App.tsx`,
    from: "<span>{t(gone ? (studioHost ? 'connection.goneApp'",
    to: "<span>{gone && pominisAway() ? pominisAway() : t(gone ? (studioHost ? 'connection.goneApp'",
  },
  // their menus: no line that gives plugins, skills, subjects or material to a community, which takes none (`COMMUNITY`), and on the board "Undo" knows what was done on the plot, too (StoryPage.tsx)
  { file: `${UI}components/ContextMenu.tsx`, first: "import { asHere } from '../../../../../../pominis/page/desktop.ts';" },
  {
    file: `${UI}components/ContextMenu.tsx`,
    from: 'tidySeparators(given)',
    to: 'tidySeparators(((window as { pominisMenu?: ((all: readonly ContextMenuEntry[]) => ContextMenuEntry[]) | null }).pominisMenu ?? ((all: readonly ContextMenuEntry[]) => all))(given.map(asHere).filter((one) => !/^(share|publish|share-pack)$/.test(one.id))))',
  },
  // OpenFilm's way to other platforms with a finished video is the app's: it opens their pages and reads the numbers there. In a browser "Your work" says so (MyStories.tsx); without a community there is no such page
  ...without(
    BRAND.community,
    { file: `${UI}components/SearchPalette.tsx`, first: "import { canDistribute } from '../../../../../../pominis/page/MyStories.tsx';" },
    {
      file: `${UI}components/SearchPalette.tsx`,
      from: "    { key: 'studio', kind: 'actions', icon: <LayoutDashboard size={16} />, label: t('studio.title'), run: () => close(() => openPlugins({ line: 'studio' })) },\n",
      to: "    ...(canDistribute() ? [{ key: 'studio', kind: 'actions' as const, icon: <LayoutDashboard size={16} />, label: t('studio.title'), run: () => close(() => openPlugins({ line: 'studio' })) }] : []),\n",
    },
    {
      file: `${UI}components/SearchPalette.tsx`,
      from: "...(studioHost?.social ? [{ key: 'social'",
      to: "...(canDistribute() ? [{ key: 'social'",
    },
  ),
  {
    file: 'plugins/cut/src/components/export/ExportTray.tsx',
    first: "import { inDesktop } from '../../../../../pominis/page/desktop.ts';",
  },
  {
    file: 'plugins/cut/src/components/export/ExportTray.tsx',
    from: "id: 'social', icon: <Share2 size={15} />, label: t('plugin.cut.exportTray.social'),",
    to: "id: 'social', icon: <Share2 size={15} />, label: t('plugin.cut.exportTray.social'), ...('openfilmWeb' in window ? { disabled: true, note: inDesktop() } : {}),",
  },
  // ⌘K names what can be done by its name alone, not by the command an assistant uses
  { file: `${UI}components/SearchPalette.tsx`, from: 'note: `openfilm ${a.plugin} ${a.name}`,', to: '' },
  // nor is a conversation that has a draft and no name yet found by the name it has not got: "New chat" and Enter would lead to somebody's old draft
  {
    file: `${UI}components/SearchPalette.tsx`,
    from: 'match: [title, nameOf(id)]',
    to: 'match: [session.title, nameOf(id)]',
  },
  // beside the home OpenFilm's tools have their place, as in the bar
  {
    file: `${UI}components/SearchPalette.tsx`,
    first:
      "import { TOOL_KINDS } from '@/lib/library-kinds'; import { ToolsIcon } from './ToolsIcon'; import { toTools } from '../../../../../../pominis/page/Assets.tsx';",
  },
  {
    file: `${UI}components/SearchPalette.tsx`,
    from: "{ key: 'page-home', kind: 'actions', icon: <SquarePen size={16} strokeWidth={1.7} />, label: t('desktopNavigation.create'), alias: t('desktopNavigation.home'), run: () => close(() => onPage('home')) },",
    to: "{ key: 'page-home', kind: 'actions', icon: <SquarePen size={16} strokeWidth={1.7} />, label: t('desktopNavigation.home'), alias: t('desktopNavigation.create'), run: () => close(() => onPage('home')) }, { key: 'page-tools', kind: 'actions', icon: <ToolsIcon />, label: t('desktopNavigation.libToolsHead'), alias: TOOL_KINDS.map((kind) => t(`libraryKinds.${kind}`)).join(' '), run: () => close(toTools) },",
  },
  // the free library is read when somebody opens it, not with every project that names a thing of it (../web/quiet.mjs)
  { file: `${UI}lib/library.ts`, first: "import { opened } from '../../../../../../pominis/page/library.ts';" },
  {
    file: `${UI}lib/library.ts`,
    from: '  React.useEffect(() => {\n    void readIndex();',
    to: '  React.useEffect(() => {\n    if (refresh === null) void readIndex(); else void opened(() => { readAt = 0; }).then(() => readIndex());',
  },
  {
    file: `${UI}shell/library.tsx`,
    from: 'const libraryIndex = useLibraryIndex();',
    to: 'const libraryIndex = useLibraryIndex(null as never);',
  },
  ...['Timeline.tsx', 'ProjectView.tsx'].map((file) => ({
    file: `plugins/cut/src/components/${file}`,
    from: 'const libraryIndex = useLibraryIndex();',
    to: 'const libraryIndex = useLibraryIndex(null as never);',
  })),
  ...[`${UI}components/film-library/sent.ts`, 'plugins/film/src/library/use-film-hand.ts'].map((file) => ({
    file,
    from: 'const index = useLibraryIndex();',
    to: 'const index = useLibraryIndex(null as never);',
  })),
  // of the plugins' page only the places that show its things
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    from: "  const library = useLibraryIndex();\n  /* the community's packs",
    to: "  const library = useLibraryIndex((searching || /^(assets$|packs$|kind:|author:)/.test(line) ? false : null) as never);\n  /* the community's packs",
  },
  // OpenFilm's first page reads it for the few templates somebody has put there
  {
    file: `${UI}components/chat-home/things.tsx`,
    from: 'index = useLibraryIndex(), waiting',
    to: 'index = useLibraryIndex(null as never), waiting',
  },
  {
    file: `${UI}components/chat-home/Shown.tsx`,
    from: '  useLibraryIndex();\n  if (!scene.template)',
    to: '  useLibraryIndex(null as never);\n  if (!scene.template)',
  },
  // what the assistant does with a story is said in words (steps.ts), and a conversation is named by them
  {
    file: `${CHAT}lib/local-agent-run.ts`,
    first: "import { isStoryStep, onlyLooks, storyStep, typedIn } from '../../../../../pominis/page/steps.ts';",
  },
  {
    file: `${CHAT}lib/local-agent-run.ts`,
    from: '  const files = touchedFiles(extra, input);\n',
    to: '  const files = touchedFiles(extra, input);\n  const ours = storyStep(kind, files, typedIn(name, input), input); if (ours !== undefined) return ours;\n',
  },
  {
    file: `${CHAT}lib/local-agent-run.ts`,
    from: '    const progress = toolProgress(update);\n',
    to: '    if (item && activity && activity.act !== item.act && isStoryStep(activity.act)) { patch.act = activity.act; patch.detail = undefined; }\n    const progress = toolProgress(update);\n',
  },
  // it looks whether there is a story yet, and there is none: "Failed" was the first thing somebody read who had just begun
  {
    file: `${CHAT}lib/local-agent-run.ts`,
    from: '      patch.outcome = status;\n',
    to: "      patch.outcome = status === 'failed' && onlyLooks(item?.act ?? activity?.act) ? 'completed' : status;\n",
  },
  { file: `${CHAT}lib/agent-activity-runs.ts`, first: "import { doneAgain } from '../../../../../pominis/page/steps.ts';" },
  {
    file: `${CHAT}lib/agent-activity-runs.ts`,
    from: '    const last = runs[runs.length - 1];\n    const work = isWork(item);',
    to: '    if (doneAgain(item, items)) continue;\n    const last = runs[runs.length - 1];\n    const work = isWork(item);',
  },
  { file: `${CHAT}i18n/index.ts`, first: "import { stepWords } from '../../../../../pominis/page/steps.ts';" },
  {
    file: `${CHAT}i18n/index.ts`,
    from: 'function say(locale: UiLocale, path: string): string {',
    to: 'function say(locale: UiLocale, path: string): string {\n  const ours = stepWords(path, locale); if (ours) return ours;',
  },
  {
    file: `${CHAT}App.tsx`,
    first:
      "import { titled } from '../../../../pominis/page/steps.ts'; import { tellWorking, useSay } from '../../../../pominis/page/say.ts';",
  },
  {
    file: `${CHAT}App.tsx`,
    from: "(instruction || message?.chatQuotes?.[0]?.quotedText || '').replace(/\\[\\d+: ([^\\]]*)\\](?:\\([^()]*\\))?/g, '$1')",
    to: "titled(instruction || message?.chatQuotes?.[0]?.quotedText || '')",
  },
  ...['components/DesktopNavigation.tsx', 'components/SearchPalette.tsx'].flatMap((file) => [
    { file: UI + file, first: "import { renamed } from '../../../../../../pominis/page/steps.ts';" },
    {
      file: UI + file,
      from: "const title = session.title || t('desktopNavigation.newChat');",
      to: "const title = renamed(session.title ?? '') || t('desktopNavigation.newChat');",
    },
  ]),
  {
    file: `${CHAT}components/FileChangesList.tsx`,
    first: "import { Changed, changedWords } from '../../../../../pominis/page/Changed.tsx';",
  },
  {
    file: `${CHAT}components/FileChangesList.tsx`,
    from: '  const title = t(changes.length === 1 ?',
    to: '  const words = changedWords(changes);\n  const title = words ? <Changed words={words} changes={changes} /> : t(changes.length === 1 ?',
  },
  {
    file: `${CHAT}components/FileChangesList.tsx`,
    from: '      <div className="py-1.5">\n        {shown.map(',
    to: '      <div className="py-1.5" hidden={words !== null}>\n        {shown.map(',
  },
  // a press on the story page may say a sentence in the chat, and the page knows when an assistant works (say.ts)
  {
    file: `${CHAT}App.tsx`,
    from: '  const firstPlaced = ',
    to: '  useSay({ project: project.id, last: asset, first: ordered.length === 1 && sessions.every((one) => one.id === sessionId || !one.turns), ready: chatRestored, busy: running.size > 0, draft: latestDraft, setText: (text) => composerRef.current?.setText(text), send: () => submitFollowUp(), stop: () => { for (const one of runningLocalTurns(projectKey)) stopTurn(one.id); } });\n  React.useEffect(() => tellWorking(project.id, running.size > 0), [project.id, running]);\n  const firstPlaced = ',
  },
  // the window with no project open: the list at the left is there from the first start, until somebody closes it; in a project it is as they have it
  { file: `${UI}lib/hover-open.ts`, first: `import { openAtFirst } from '../../../../../../pominis/page/home/side.ts';` },
  /* what is pressed at the home is not what is wanted in a project */ {
    file: `${UI}lib/hover-open.ts`,
    from: "DOCKED_KEY = 'openfilm.project-sidebar.docked'",
    to: "DOCKED_KEY = `openfilm.project-sidebar.docked${typeof location !== 'undefined' && location.pathname.startsWith('/projects/') ? '.project' : ''}`",
  },
  {
    file: `${UI}lib/hover-open.ts`,
    from: 'const dockedGet = () => (dockedNow ??= readDocked());',
    to: 'const unsaid = (() => { try { return localStorage.getItem(DOCKED_KEY) === null; } catch { return false; } })();\nconst dockedGet = () => dockedNow ?? (unsaid ? openAtFirst() : (dockedNow = readDocked()));',
  },
  // what is picked in the library for something new comes to our box (home/handed.ts): a file is known by its place there
  { file: `${UI}components/library-page/begin.ts`, from: 'list.push({ key: path,', to: 'list.push({ key: file.path,' },
  { file: `${UI}components/library-page/begin.ts`, from: 'return path ? { key: path,', to: 'return path ? { key: saved,' },
  // three pictures a row on the shelf, as everywhere on the website, until somebody chooses another size
  {
    file: `${UI}components/ProjectsLibrary.tsx`,
    from: 'function readProjectsPageView(): ResourceView {',
    to: "function readProjectsPageView(): ResourceView {\n  try { if (!localStorage.getItem(PROJECTS_PAGE_VIEW_KEY)) return 'large'; } catch { /* theirs, then */ }",
  },
  // and each as wide as a film is: theirs are square now
  { file: `${UI}components/ProjectsView.module.css`, from: '.card .cover { aspect-ratio: 1;', to: '.card .cover { aspect-ratio: 16 / 9;' },
  // its page of projects, and the finished story that lies on it from the first start (sample.ts). Online no project is a folder on somebody's computer
  {
    file: `${UI}components/ProjectsView.tsx`,
    first:
      "import { withNext } from '../../../../../../pominis/page/doors.ts'; import { online } from '../../../../../../pominis/page/online.ts'; import { exampleSaid, pressed } from '../../../../../../pominis/page/sample.ts';",
  },
  {
    file: `${UI}components/ProjectsView.tsx`,
    from: "folderCount(currentFolder.id) : t('desktopNavigation.projectsNote')}",
    to: "folderCount(currentFolder.id) : online() ? undefined : t('desktopNavigation.projectsNote')}",
  },
  {
    file: `${UI}components/ProjectsView.tsx`,
    from: 'return projectMenuItems(t, project.missing ?',
    to: 'return withNext(project as { id: string; story?: boolean }, projectMenuItems)(t, project.missing ?',
  }, // a story goes on in another episode (doors.ts)
  {
    file: `${UI}components/ProjectsView.tsx`,
    from: 'onClick={(event) => choose(entry, event)}',
    to: 'onClick={(event) => (pressed(project, event) ? onOpen(project!) : choose(entry, event))}',
  },
  {
    file: `${UI}components/ProjectsView.tsx`,
    from: "      ? t('projects.agentRunning')\n      : '';",
    to: "      ? t('projects.agentRunning')\n      : (project as { example?: boolean } | null)?.example ? exampleSaid() : '';",
  },
  // one key for everything stands first where an AI is connected (OneKey.tsx)
  { file: `${UI}components/settings/SettingsModal.tsx`, first: "import { OneKey } from '../../../../../../../pominis/page/OneKey.tsx';" },
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: "{showing === 'agents' && <AgentsSection />}",
    to: "{showing === 'agents' && <><OneKey zh={language === 'zh-CN'} onDone={onClose} /><AgentsSection /></>}",
  },
  // who writes is chosen on one's own computer, where there are several (Claude Code, Codex, a key of one's own); online Pominis writes, out of the credits
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: "...(studioHost?.agents ? ['agents' as const] : [])",
    to: "...(studioHost?.agents && !online() ? ['agents' as const] : [])",
  },
  // online: what belongs to one's own computer has no place in the settings and the library (online.ts; ../web/shut.mjs says all of it, and what one does without)
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    first:
      "import { guest, online } from '../../../../../../../pominis/page/online.ts'; import { DesktopMark } from '../../../../../../../pominis/page/DesktopMark.tsx'; import { modelsWord } from '../../../../../../../pominis/page/desktop.ts';",
  },
  // a film's picture as its card has it, which the Studio keeps and gives out itself: the other address is the community's, and online only the server reaches it
  { file: `${UI}lib/project-sources.ts`, from: 'export type Example = {\n', to: 'export type Example = {\n  picture?: string;\n' },
  ...[
    ['...(e.poster ? { picture: picture(e.poster) }', '...(e.picture ?? e.poster ? { picture: picture((e.picture ?? e.poster)!) }'],
    [
      '{example.poster ? <img src={example.poster} alt=""',
      '{example.picture ?? example.poster ? <img src={(example.picture ?? example.poster)!} alt=""',
    ],
    ['picture: e.poster ? <img src={e.poster} alt=""', 'picture: e.picture ?? e.poster ? <img src={(e.picture ?? e.poster)!} alt=""'],
  ].map(([from, to]) => ({ file: `${UI}components/library/PluginsPane.tsx`, from, to })),
  // the first folder and the first board of one's files are laid once somebody has an account: a visitor who only looked in was asked to sign in for them
  { file: `${UI}components/library-page/LibraryPage.tsx`, first: "import { guest } from '../../../../../../../pominis/page/online.ts';" },
  {
    file: `${UI}components/library-page/LibraryPage.tsx`,
    from: "{spot.kind === 'files' && <InitialPlaces",
    to: "{spot.kind === 'files' && !guest() && <InitialPlaces",
  },
  // a visitor has nothing there: the room shown would be that of everybody's example
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: '        <StorageEntry onOpen={onStorage} />\n',
    to: '        {guest() ? null : <StorageEntry onOpen={onStorage} />}\n',
  },
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: '      <DiagnosticsGroup />\n',
    to: "      {online() ? <SettingsGroup title={t('settings.report.group')}><SettingsItem title={t('settings.report.title')} control={<DesktopMark />} /></SettingsGroup> : <DiagnosticsGroup />}\n",
  }, // it reports on the machine the Studio runs on, which is ours
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: 'control={prefs ? <SettingsSwitch checked={prefs.logs}',
    to: 'control={online() ? <DesktopMark /> : prefs ? <SettingsSwitch checked={prefs.logs}',
  }, // and the log says what each answer costs
  // an agent that is not the Studio's own works in it on one's own computer: the command it is given is of a program there
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: "{showing === 'outside' && <OutsideSection />}",
    to: "{showing === 'outside' && (online() ? <SettingsPage note={t('settings.outside.note')}><SettingsGroup title={t('settings.outside.connect')}>{['shell', 'mcp'].map((way) => <SettingsItem key={way} title={t(`settings.outside.${way}`)} control={<DesktopMark />} />)}</SettingsGroup></SettingsPage> : <OutsideSection />)}",
  },
  {
    file: `${UI}components/settings/OutsideSection.tsx`,
    from: 'mcpServers: { openfilm: it.mcp }',
    to: `mcpServers: { ${BRAND.command}: it.mcp }`,
  },
  // the models one has on one's own computer, asked for from a menu
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: "opening === 'local' ? { model: null } : null",
    to: "opening === 'local' && !online() ? { model: null } : null",
  },
  // online the page of services is a page of models: ours, what each kind of media is made with, and what only one's own computer can do, with the reason beside it; no key, no service of one's own (ours.ts)
  {
    file: `${UI}lib/providers.ts`,
    first:
      "import { ours } from '../../../../../../pominis/page/ours.ts'; import { online } from '../../../../../../pominis/page/online.ts';",
  },
  // online signing out is this browser's, which the page asks for in one way (../web/ipc.js): taken out of the Studio itself, the account would be gone for whoever sits at another one
  {
    file: `${UI}lib/providers.ts`,
    from: "    if (id !== 'openfilm') return change(id,",
    to: "    if (id === 'openfilm' && online()) return change(id, '/openfilm/key', { method: 'DELETE' });\n    if (id !== 'openfilm') return change(id,",
  },
  { file: `${UI}lib/providers.ts`, from: '  return body as T;\n', to: '  return ours(body) as T;\n' },
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: 'const nameOf = (id: SettingsSection) => t(`settings.sections.${id}`);',
    to: "const nameOf = (id: SettingsSection) => (id === 'models' && online() ? modelsWord() : t(`settings.sections.${id}`));",
  },
  {
    file: `${UI}components/settings/ModelsSection.tsx`,
    first: `import { online } from '${PAGE}online.ts'; import { DesktopMark } from '${PAGE}DesktopMark.tsx'; import { modelsWord } from '${PAGE}desktop.ts';`,
  },
  {
    file: `${UI}components/settings/ModelsSection.tsx`,
    from: "title={t('settings.sections.models')}>",
    to: "title={online() ? modelsWord() : t('settings.sections.models')}>",
  },
  {
    file: `${UI}components/settings/ModelsSection.tsx`,
    from: "<ServicesBar hook={hook} onOpen={open} local={[localEntry(t, local), comfyEntry(t, state.providers.find((p) => p.id === 'comfyui'))]} />",
    to: "{online() ? null : <ServicesBar hook={hook} onOpen={open} local={[localEntry(t, local), comfyEntry(t, state.providers.find((p) => p.id === 'comfyui'))]} />}",
  },
  // what somebody says into the microphone is heard with the account; online a model on one's own computer is none of ours
  {
    file: `${UI}components/settings/ModelsSection.tsx`,
    from: "const own = ['openfilm', 'local'].map(",
    to: "const own = (online() ? ['openfilm'] : ['openfilm', 'local']).map(",
  },
  {
    file: `${UI}components/settings/ModelsSection.tsx`,
    from: '            <LibraryRow hook={hook} />\n',
    to: '            {online() ? SERVICE_VERBS.filter((verb) => !offered(state, verb)).map((verb) => <OnlyAtHome key={verb} verb={verb} />) : null}\n            <LibraryRow hook={hook} />\n',
  },
  {
    file: `${UI}components/settings/ModelsSection.tsx`,
    from: '/** One kind of media and what it is made with: the model tag, which sets the kind',
    to: '/** A kind of media nothing of ours makes yet. */\nfunction OnlyAtHome({ verb }: { verb: ProviderVerb }) {\n  const t = useT();\n  const Icon = KIND_ICON[verb];\n  return <SettingsItem mark={Icon ? <Icon size={17} strokeWidth={1.75} /> : undefined} title={t(`settings.providers.verbs.${verb}`)} description={t(`settings.models.about.${verb}`)} control={<DesktopMark />} />;\n}\n\n/** One kind of media and what it is made with: the model tag, which sets the kind',
  },
  {
    file: `${UI}components/settings/ModelsSection.tsx`,
    from: '      <CustomServices hook={hook} adding={0} />',
    to: "      {online() ? <SettingsGroup title={t('settings.providers.own.title')}><SettingsItem title={t('settings.providers.own.note')} control={<DesktopMark />} /></SettingsGroup> : <CustomServices hook={hook} adding={0} />}",
  },
  // nor is it told on which disk of ours a file lies
  { file: `${UI}components/library-page/InfoFile.tsx`, first: `import { online } from '${PAGE}online.ts';` },
  {
    file: `${UI}components/library-page/InfoFile.tsx`,
    from: "      <Fact name={filePanel ? words('location') : words('keptOn')} says>\n",
    to: "      {online() ? null : <Fact name={filePanel ? words('location') : words('keptOn')} says>\n",
  },
  {
    file: `${UI}components/library-page/InfoFile.tsx`,
    from: '        </button>\n      </Fact>\n    </dl>\n',
    to: '        </button>\n      </Fact>}\n    </dl>\n',
  },
  // a folder of one's own computer cannot be linked from a page
  {
    file: `${UI}components/library-page/Files.tsx`,
    first: `import { online } from '${PAGE}online.ts'; import { inDesktop } from '${PAGE}desktop.ts';`,
  },
  {
    file: `${UI}components/library-page/Files.tsx`,
    from: "<p>{folder ? t('libraryPage.folderEmptyNote') : words('importHint')}</p>",
    to: "{online() && !folder ? null : <p>{folder ? t('libraryPage.folderEmptyNote') : words('importHint')}</p>}",
  },
  {
    file: `${UI}components/library-page/Files.tsx`,
    from: '<button type="button" onClick={() => void chooseFiles(true, landing)}><FolderOpen size={20} strokeWidth={1.6} />{words(\'linkFolder\')}</button>',
    to: '<button type="button" disabled={online()} title={online() ? inDesktop() : undefined} onClick={() => void chooseFiles(true, landing)}><FolderOpen size={20} strokeWidth={1.6} />{words(\'linkFolder\')}</button>',
  },
  // a plugin or a skill that needs a program of one's own computer says so where its button would be (DesktopMark.tsx)
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    first: `import { DesktopMark } from '${PAGE}DesktopMark.tsx'; import { onDesktop } from '${PAGE}desktop.ts';`,
  },
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    from: 'const pluginAction = (p: Plugin, title: string) => (p.soon',
    to: 'const pluginAction = (p: Plugin, title: string) => (onDesktop(`openfilm/${p.id}`) ? <DesktopMark /> : p.soon',
  },
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    from: '    const next = skillNext(k);\n',
    to: '    if (onDesktop(k.uid)) return <DesktopMark />;\n    const next = skillNext(k);\n',
  },
  // the same in the window of tools over the home: the button says so and leads to that program, and nobody is told to press "Install"
  {
    file: `${UI}components/chat-home/tools/do.tsx`,
    first: `import { inDesktop, onDesktop } from '../../../../../../../../pominis/page/desktop.ts'; import { sitePage } from '../../../../../../../../pominis/page/home/Films.tsx';`,
  },
  {
    file: `${UI}components/chat-home/tools/do.tsx`,
    from: "    if (thing.kind !== 'voice' && !tools.mine(thing)) return {",
    to: "    if ([skillOf(thing)?.uid, thing.kind === 'connector' ? `openfilm/${thing.plugin.id}` : null].some((id) => id && onDesktop(id))) return { words: inDesktop(), what: 'install', run: () => { window.open(sitePage('/download'), '_blank', 'noreferrer'); } };\n    if (thing.kind !== 'voice' && !tools.mine(thing)) return {",
  },
  {
    file: `${UI}components/chat-home/tools/ToolPage.tsx`,
    first: `import { inDesktop } from '../../../../../../../../pominis/page/desktop.ts';`,
  },
  {
    file: `${UI}components/chat-home/tools/ToolPage.tsx`,
    from: '  const how = !service ? [] : local',
    to: '  const away = act.words === inDesktop();\n  const how = !service || away ? [] : local',
  },
  {
    file: `${UI}components/chat-home/tools/ToolPage.tsx`,
    from: "connector ? ['login', t(`homeTools.login_${login}`)]",
    to: "connector ? ['login', away ? '' : t(`homeTools.login_${login}`)]",
  },
  // the same on the library's page of the services one is connected to
  {
    file: `${UI}components/library-page/Connectors.tsx`,
    first: `import { DesktopMark } from '${PAGE}DesktopMark.tsx'; import { onDesktop } from '${PAGE}desktop.ts';`,
  },
  {
    file: `${UI}components/library-page/Connectors.tsx`,
    from: '  if (waits) return <Waits state={state} cancel={cancel} />;\n',
    to: '  if (onDesktop(service.skill?.uid ?? `openfilm/${service.id}`)) return <DesktopMark />;\n  if (waits) return <Waits state={state} cancel={cancel} />;\n',
  },
  {
    file: `${UI}components/library/PluginsPane.tsx`,
    from: 'const main = plugin.soon ? <SoonMark />',
    to: 'const main = onDesktop(`openfilm/${plugin.id}`) ? <DesktopMark /> : plugin.soon ? <SoonMark />',
  },
  {
    file: `${UI}components/SkillPage.tsx`,
    first:
      "import { DesktopMark } from '../../../../../../pominis/page/DesktopMark.tsx'; import { onDesktop } from '../../../../../../pominis/page/desktop.ts';",
  },
  {
    file: `${UI}components/SkillPage.tsx`,
    from: 'const main = skill.core ? null',
    to: 'const main = onDesktop(skill.uid) ? <DesktopMark /> : skill.core ? null',
  },
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    first:
      "import { online } from '../../../../../pominis/page/online.ts'; import { drawnHere, toDownloads } from '../../../../../pominis/page/exports.ts'; import { desktopWord, inDesktop } from '../../../../../pominis/page/desktop.ts';",
  },
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    from: "{x('engineDesktop')}</p>",
    to: "{online() ? drawnHere() : x('engineDesktop')}</p>",
  },
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    from: ') : folderDraft != null ? (',
    to: ') : online() ? <span data-export-to="" className="flex h-[26px] min-w-0 items-center gap-1.5 px-1 text-[13px] text-[var(--text-muted)]">{toDownloads()}</span> : folderDraft != null ? (',
  },
  // online a film is drawn in the maker's tab, as an MP4 or a GIF: what needs the whole of ffmpeg says where it is made (a sequence of PNGs, a piece with a transparent background, and a project for an editing program, which has such pieces in it)
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    from: "case 'png': return true;",
    to: "case 'png': return can.prores;",
  },
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    from: '                    const on = dest === id;\n',
    to: "                    const on = dest === id;\n                    const elsewhere = online() && (id === 'nle' || (id === 'alpha' && Boolean(can) && !can!.prores && !can!.hevcAlpha && !can!.vp9));\n",
  },
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    from: '                        aria-pressed={on}\n                        title={tApp(`plugin.cut.exportCenter.destDesc.${id}`)}',
    to: '                        aria-pressed={on} disabled={elsewhere}\n                        title={elsewhere ? inDesktop() : tApp(`plugin.cut.exportCenter.destDesc.${id}`)}',
  },
  {
    file: 'plugins/cut/src/components/export/ExportCenter.tsx',
    from: '<span className="min-w-0 flex-1 truncate">{x(`dest.${id}`)}</span>',
    to: '<span className="min-w-0 flex-1 truncate">{x(`dest.${id}`)}</span>{elsewhere ? <span className="shrink-0 text-[11px] text-[var(--text-faint)]">{desktopWord()}</span> : null}',
  },
  // the story itself is the project's main time line and has no film of its own: an editor's project of "all" of them could not be made
  {
    file: 'plugins/cut/src/components/TimelineTabs.tsx',
    from: 'const allKey = list && list.length > 1 ? JSON.stringify(list.map((x) => [x.id, timelineLabel(t, x)]))',
    to: 'const allKey = list && list.length > 1 ? JSON.stringify(list.filter((x) => !(x.main && (window as { pominisStory?: { project: string | null } }).pominisStory?.project)).map((x) => [x.id, timelineLabel(t, x)]))',
  },
  // OpenFilm's awards (`OURS`, below) are counted out of what is done in the editor and sent with one's account: nothing is counted
  { file: 'plugins/film/src/lib/keepsake-live.ts', from: 'const scope = access?.scope();', to: 'const scope = null as string | null;' },
  ...WINDOW,
  ...EYE,
];
/** Does a rule find its place in a file, and the file as the rule makes it. */
export const holds = (text, rule) => rule.first !== undefined || text.includes(rule.from);
export const ruled = (text, rule) => (rule.first !== undefined ? `${rule.first} ${text}` : text.replace(rule.from, () => rule.to));
/** Files of ours in place of theirs: the mark wherever it is drawn, and where links lead. */
export const OURS = {
  [`${UI}components/BrandLogo.tsx`]: 'mark.tsx',
  [`${CHAT}components/BrandLogo.tsx`]: 'mark.tsx',
  [`${UI}lib/product-links.ts`]: 'links.ts',
  /* OpenFilm's awards for what somebody has made are given by its service, to its accounts: no sign of them here, and nothing about the work is counted for them (rules above) */
  [`${UI}components/KeepsakeNotice.tsx`]: 'noAwards.tsx',
  [`${UI}components/library/CreatorBadges.tsx`]: 'noAwards.tsx',
  ...(BRAND.community ? { [`${UI}lib/work-links.ts`]: 'workLinks.ts' } : {}),
};
/** The words of their window, which is no community as long as there is none of ours. */
const PLUGINS = { en: 'Plugins', 'zh-CN': '插件', ja: 'プラグイン', ko: '플러그인', es: 'Plugins' };
const STORY = {
  // one's own files: online there is no disk of one's own to connect, and on one's own computer the button beside it says so
  ...Object.fromEntries(
    ['libraryNote', 'libEmptyNote', 'libEmptyFilesNote'].map((key) => [
      key,
      {
        en: 'What you import here can be used in every project.',
        'zh-CN': '导入的文件可用于所有项目。',
        ja: '読み込んだファイルは、すべてのプロジェクトで使えます。',
        ko: '가져온 파일은 모든 프로젝트에서 사용할 수 있습니다.',
        es: 'Lo que importes aquí se puede usar en todos los proyectos.',
      },
    ]),
  ),
  // a page that was open while the Studio stopped or was started again; and a chat nobody has written in, where theirs speaks of a film alone
  goneApp: {
    en: 'The Studio has stopped. Start it again the way you started it, then open the address it gives you.',
    'zh-CN': 'Studio 已停止。请以原方式重新启动，并打开新的地址。',
    ja: 'Studio が止まりました。前と同じように起動し、表示されたアドレスを開いてください。',
    ko: 'Studio가 멈췄습니다. 처음 시작했던 방법으로 다시 시작한 뒤, 알려 주는 주소를 여세요.',
    es: 'El Studio se ha detenido. Inícialo otra vez como lo hiciste y abre la dirección que te dé.',
  },
  lockedTitle: {
    en: 'The Studio was started again',
    'zh-CN': 'Studio 已重新启动',
    ja: 'Studio がもう一度起動されました',
    ko: 'Studio가 다시 시작됐습니다',
    es: 'El Studio se ha vuelto a iniciar',
  },
  lockedBody: {
    en: 'Your stories are safe. Open the new address shown in the window the Studio was started in. If it was used already, press Enter there for another one.',
    'zh-CN': '你的故事均已保留。请打开新的地址，它显示在启动 Studio 的窗口中。如该地址已使用，在该窗口按回车键可获取新地址。',
    ja: 'ストーリーは残っています。戻るには新しいアドレスを開いてください。Studio を起動したウィンドウに出ています。もう使ったアドレスなら、そこで Enter を押すと新しいものが出ます。',
    ko: '스토리는 그대로 있습니다. 돌아가려면 새 주소를 여세요. Studio를 시작한 창에 있습니다. 이미 쓴 주소라면 거기서 Enter를 누르면 새 주소가 나옵니다.',
    es: 'Tus historias siguen ahí. Para volver a entrar, abre la nueva dirección: está en la ventana donde se inició el Studio. ¿Ya la usaste? Pulsa Intro allí y saldrá otra.',
  },
  composerPlaceholderBlank: {
    'en-US': 'Describe your idea. @ for assets, / for tools',
    'zh-CN': '输入你的想法，@ 引用素材，/ 选择工具',
    ja: 'アイデアを入力。@ でアセット、/ でツール',
    ko: '아이디어를 입력하세요. @로 에셋, /로 도구',
    es: 'Describe tu idea. @ para recursos, / para herramientas',
  },
  'starter subtitle': {
    'en-US': 'The AI makes it. Or start on the board yourself.',
    'zh-CN': '由 AI 制作，也可在画布上自行创作。',
    ja: 'AI が制作します。ボードで自分で始めることもできます。',
    ko: 'AI가 만들어 줍니다. 보드에서 직접 시작해도 됩니다.',
    es: 'La IA lo crea. O empieza tú en el tablero.',
  },
};
/** Their words for a film of the community: what is shown and published here is called by one name, as on the website and over the box of the first page (ways.ts). */
const SERIES = {
  en: 'Interactive series',
  'zh-CN': '互动剧集',
  ja: 'インタラクティブシリーズ',
  ko: '인터랙티브 시리즈',
  es: 'Series interactivas',
};
const PUBLISH = {
  en: 'Publish an interactive series',
  'zh-CN': '发布互动剧集',
  ja: 'インタラクティブシリーズを公開',
  ko: '인터랙티브 시리즈 공개',
  es: 'Publicar una serie interactiva',
};
const SEARCH = {
  en: 'Search series',
  'zh-CN': '搜索互动剧集',
  ja: 'インタラクティブシリーズを検索',
  ko: '인터랙티브 시리즈 검색',
  es: 'Buscar series',
};
const NONE = {
  en: 'No interactive series yet',
  'zh-CN': '暂无互动剧集',
  ja: 'インタラクティブシリーズはまだありません',
  ko: '아직 인터랙티브 시리즈가 없습니다',
  es: 'Aún no hay series interactivas',
};
const STORIES = {
  'film videoOnly': {
    en: 'Not open to changes',
    'zh-CN': '未开放改编',
    ja: '改変は受け付けていません',
    ko: '변경 불가',
    es: 'No admite cambios',
  },
  searchIdeas: SEARCH,
  moreVideos: {
    en: 'See more interactive series',
    'zh-CN': '查看更多互动剧集',
    ja: 'インタラクティブシリーズをもっと見る',
    ko: '인터랙티브 시리즈 더 보기',
    es: 'Ver más series interactivas',
  },
  noVideos: NONE,
  examples: SERIES,
  'communityHome films': SERIES,
  searchFilms: SEARCH,
  filmPublish: PUBLISH,
  publish_film: PUBLISH,
  makeWorksNote: {
    en: 'Once published, your interactive series appears on your page.',
    'zh-CN': '互动剧集发布后将显示在你的主页。',
    ja: '公開したインタラクティブシリーズは、あなたのページに並びます。',
    ko: '공개한 인터랙티브 시리즈는 내 페이지에 표시됩니다.',
    es: 'Cuando la publiques, tu serie interactiva aparecerá en tu página.',
  },
  watch: { en: 'Play', 'zh-CN': '观看', ja: '見る', ko: '보기', es: 'Ver' },
  pageNote: {
    en: 'Interactive series to play, and to make your own.',
    'zh-CN': '观看他人的互动剧集，或进行改编。',
    ja: 'みんなのインタラクティブシリーズを見て、自分のものに作り変えられます。',
    ko: '다른 사람의 인터랙티브 시리즈를 보고, 내 것으로 바꿔 볼 수도 있습니다.',
    es: 'Series interactivas para vivirlas y para hacerlas tuyas.',
  },
  remix: { en: 'Remix', 'zh-CN': '改编', ja: 'リミックス', ko: '리믹스', es: 'Remezclar' },
  remixHow: {
    en: 'Opens as a project of your own, with its people, voices and scenes. The original stays as it is, and its maker is named.',
    'zh-CN': '作为你的项目打开，包含人物、声音和所有场景。原作品不变，并注明原作者。',
    ja: '人物、声、シーンごと、自分のプロジェクトとして開きます。元のストーリーはそのままで、作者も明記されます。',
    ko: '인물, 목소리, 장면까지 내 프로젝트로 열립니다. 원래 스토리는 그대로이고 원작자도 표시됩니다.',
    es: 'Se abre como proyecto tuyo, con sus personajes, voces y escenas. La original queda como está y se nombra a quien la creó.',
  },
  remixes: { en: '{n} remixes', 'zh-CN': '{n} 次改编', ja: 'リミックス {n} 件', ko: '리믹스 {n}개', es: '{n} remezclas' },
  allFilms: {
    en: 'See all interactive series',
    'zh-CN': '查看全部互动剧集',
    ja: 'すべてのインタラクティブシリーズを見る',
    ko: '모든 인터랙티브 시리즈 보기',
    es: 'Ver todas las series interactivas',
  },
  /* it may be there for people with the link only */ review_approved: {
    en: '{title} is published',
    'zh-CN': '{title} 已发布',
    ja: '{title} を公開しました',
    ko: '{title}을(를) 공개했습니다',
    es: '{title} está publicada',
  },
  noneHere: {
    en: 'No interactive series of this kind yet.',
    'zh-CN': '此分类暂无互动剧集。',
    ja: 'このジャンルのインタラクティブシリーズはまだありません。',
    ko: '이 장르의 인터랙티브 시리즈는 아직 없습니다.',
    es: 'Aún no hay series interactivas de este género.',
  },
  heroFilm: {
    en: 'Featured interactive series',
    'zh-CN': '精选互动剧集',
    ja: '注目のインタラクティブシリーズ',
    ko: '추천 인터랙티브 시리즈',
    es: 'Serie interactiva destacada',
  },
  filmsNone: NONE,
  creatorsNote: {
    en: 'The people who make the interactive series here',
    'zh-CN': '互动剧集的创作者',
    ja: 'ここのインタラクティブシリーズを作っている人たち',
    ko: '여기 인터랙티브 시리즈를 만드는 사람들',
    es: 'Quienes hacen las series interactivas de aquí',
  },
  creatorKind_films: SERIES,
  profileEmptyOwn: {
    en: 'You have not published an interactive series yet.',
    'zh-CN': '暂无已发布的互动剧集。',
    ja: 'まだインタラクティブシリーズを公開していません。',
    ko: '아직 공개한 인터랙티브 시리즈가 없습니다.',
    es: 'Aún no has publicado ninguna serie interactiva.',
  },
  communityBanner: {
    en: 'Interactive series to play, and to make your own',
    'zh-CN': '观看他人的互动剧集，或进行改编',
    ja: '見て楽しみ、自分のものにできるインタラクティブシリーズ',
    ko: '보고 즐기고, 내 것으로 만드는 인터랙티브 시리즈',
    es: 'Series interactivas para vivirlas y hacerlas tuyas',
  },
};
/** What is published is looked at by a program and is out at once: nobody reads it first (our service, community/plugins.ts), so no sentence of theirs may say that somebody does. */
const AT_ONCE = {
  en: 'An automatic check runs first. Once it passes, everyone can install it.',
  'zh-CN': '发布后自动检查，通过后立即上线，所有人均可安装。',
  ja: '公開すると自動チェックが行われ、通過するとすぐに誰でもインストールできます。',
  ko: '게시하면 자동 검사를 거치며, 통과하면 바로 누구나 설치할 수 있습니다.',
  es: 'Primero pasa una comprobación automática. Después, cualquiera puede instalarlo.',
};
const AT_ONCE_AGAIN = {
  en: 'An automatic check runs first. Once it passes, people who have it see the update.',
  'zh-CN': '新版本自动检查通过后立即上线，已安装的用户会看到更新。',
  ja: '自動チェックを通過すると新しいバージョンが公開され、利用中の人に更新が表示されます。',
  ko: '자동 검사를 통과하면 새 버전이 바로 공개되고, 설치한 사람에게 업데이트가 표시됩니다.',
  es: 'Primero pasa una comprobación automática. Después, quienes lo tienen ven la actualización.',
};
const CHECKING = { en: 'Checking', 'zh-CN': '检查中', ja: 'チェック中', ko: '검사 중', es: 'En comprobación' };
const TOOLS = {
  reviewFirst: AT_ONCE,
  reviewAgain: AT_ONCE_AGAIN,
  sentFirst: {
    en: 'Everyone can find and install it now.',
    'zh-CN': '现在所有人都可以找到并安装。',
    ja: '誰でも見つけてインストールできます。',
    ko: '이제 누구나 찾아서 설치할 수 있습니다.',
    es: 'Ya lo puede encontrar e instalar cualquiera.',
  },
  sentAgain: {
    en: 'The new version is out. People who have it see the update.',
    'zh-CN': '新版本已上线，已安装的用户会看到更新。',
    ja: '新しいバージョンを公開しました。利用中の人に更新が表示されます。',
    ko: '새 버전이 공개되었습니다. 설치한 사람에게 업데이트가 표시됩니다.',
    es: 'La nueva versión ya está disponible. Quienes lo tienen ven la actualización.',
  },
  'codePublish reviewText': AT_ONCE,
  'codePublish reviewTextUpdate': AT_ONCE_AGAIN,
  'codePublish scriptsNote': {
    en: 'It holds scripts. Whoever installs it is told so.',
    'zh-CN': '包含脚本，安装时会向用户说明。',
    ja: 'スクリプトが含まれています。インストールする人に表示されます。',
    ko: '스크립트가 들어 있으며, 설치하는 사람에게 표시됩니다.',
    es: 'Contiene scripts. Se avisa a quien lo instala.',
  },
  'publishGuide skill_review': AT_ONCE,
  'publishGuide plugin_review': AT_ONCE,
  'publishGuide skill_limits': {
    en: 'At most 300 files, 20 MB in all and 10 MB each. No compiled programs, no keys.',
    'zh-CN': '最多 300 个文件，合计不超过 20 MB，单个不超过 10 MB。不能包含编译后的程序和密钥。',
    ja: '最大 300 ファイル、合計 20 MB、1 ファイル 10 MB まで。コンパイル済みのプログラムとキーは入れられません。',
    ko: '파일 최대 300개, 합계 20MB, 파일당 10MB. 컴파일된 프로그램과 키는 넣을 수 없습니다.',
    es: 'Como máximo 300 archivos, 20 MB en total y 10 MB cada uno. Sin programas compilados ni claves.',
  },
  'publishGuide plugin_limits': {
    en: 'At most 300 files, 20 MB in all and 10 MB each. No compiled programs, no keys.',
    'zh-CN': '最多 300 个文件，合计不超过 20 MB，单个不超过 10 MB。不能包含编译后的程序和密钥。',
    ja: '最大 300 ファイル、合計 20 MB、1 ファイル 10 MB まで。コンパイル済みのプログラムとキーは入れられません。',
    ko: '파일 최대 300개, 합계 20MB, 파일당 10MB. 컴파일된 프로그램과 키는 넣을 수 없습니다.',
    es: 'Como máximo 300 archivos, 20 MB en total y 10 MB cada uno. Sin programas compilados ni claves.',
  },
  'publishProgress step_hand': { en: 'Check', 'zh-CN': '检查', ja: 'チェック', ko: '검사', es: 'Comprobar' },
  'publishProgress goHand': { en: 'Checking…', 'zh-CN': '检查中…', ja: 'チェック中…', ko: '검사 중…', es: 'Comprobando…' },
  made_reviewing: CHECKING,
  made_next_reviewing: {
    en: 'Checking the new version',
    'zh-CN': '新版本检查中',
    ja: '新しいバージョンをチェック中',
    ko: '새 버전 검사 중',
    es: 'Comprobando la nueva versión',
  },
  'works reviewing': CHECKING,
  codeShareMissing_title: {
    en: 'An English title and summary (title.en and summary.en in openfilm.json; for a plugin in plugin.json)',
    'zh-CN': '英文标题和简介（title.en 和 summary.en，技能写在 openfilm.json，插件写在 plugin.json）',
    ja: '英語のタイトルと概要（title.en と summary.en。スキルは openfilm.json、プラグインは plugin.json）',
    ko: '영어 제목과 요약(title.en, summary.en. 스킬은 openfilm.json, 플러그인은 plugin.json)',
    es: 'Un título y un resumen en inglés (title.en y summary.en en openfilm.json; en un plugin, en plugin.json)',
  },
  codeShareHigh: {
    en: 'The checks here found {n} serious thing(s). Look at them before you publish.',
    'zh-CN': '检查发现 {n} 个严重问题，发布前请核对。',
    ja: 'チェックで重大な問題が {n} 件見つかりました。公開前に確認してください。',
    ko: '검사에서 심각한 문제 {n}건을 찾았습니다. 게시하기 전에 확인하세요.',
    es: 'La comprobación ha encontrado {n} problema(s) grave(s). Revísalos antes de publicar.',
  },
  codeShareDone: {
    en: 'Published. Everyone can install it now.',
    'zh-CN': '已发布，所有人均可安装。',
    ja: '公開しました。誰でもインストールできます。',
    ko: '게시했습니다. 이제 누구나 설치할 수 있습니다.',
    es: 'Publicado. Ya lo puede instalar cualquiera.',
  },
  shareError_in_progress: {
    en: 'It is being checked right now. Try again in a minute.',
    'zh-CN': '正在检查中，请稍后再试。',
    ja: '現在チェック中です。しばらくしてからもう一度お試しください。',
    ko: '지금 검사 중입니다. 잠시 후 다시 시도하세요.',
    es: 'Se está comprobando ahora mismo. Inténtalo dentro de un minuto.',
  },
};
const WORDS = BRAND.community
  ? { ...STORY, ...STORIES, ...TOOLS }
  : {
      ...STORY,
      pluginsWindow: PLUGINS,
      communityName: { 'en-US': 'Plugins', 'zh-CN': '插件', ja: 'プラグイン', ko: '플러그인', es: 'Plugins' },
      communityNote: {
        'en-US': 'Editors, connections, skills and material',
        'zh-CN': '编辑器、连接、技能和素材',
        ja: 'エディター、接続、スキル、素材',
        ko: '편집기, 연결, 스킬, 소재',
        es: 'Editores, conexiones, habilidades y material',
      },
      communitySearch: { en: 'Search plugins', 'zh-CN': '搜索插件', ja: 'プラグインを検索', ko: '플러그인 검색', es: 'Buscar plugins' },
      getMore: { en: 'Find more', 'zh-CN': '查找更多', ja: 'もっと探す', ko: '더 찾기', es: 'Buscar más' },
      newTabMore: { en: 'More editors', 'zh-CN': '更多编辑器', ja: 'ほかのエディター', ko: '다른 편집기', es: 'Más editores' },
      newTabCommunity: {
        en: 'Search the plugins for “{query}”',
        'zh-CN': '在插件中搜索“{query}”',
        ja: 'プラグインで「{query}」を検索',
        ko: '플러그인에서 “{query}” 검색',
        es: 'Buscar «{query}» en los plugins',
      },
      surfaceNotAllowed: {
        en: 'This editor runs code of its own on your computer. Allow it on its page under Plugins.',
        'zh-CN': '此编辑器将在你的电脑上运行自己的代码。请在「插件」中该编辑器的页面上允许。',
        ja: 'このエディターはお使いのコンピュータで独自のコードを実行します。「プラグイン」のそのページで許可してください。',
        ko: '이 편집기는 컴퓨터에서 자체 코드를 실행합니다. “플러그인”의 해당 페이지에서 허용하세요.',
        es: 'Este editor ejecuta su propio código en tu ordenador. Permítelo en su página, en Plugins.',
      },
      emptyCategory: {
        en: 'Nothing here yet.',
        'zh-CN': '暂无内容。',
        ja: 'まだ何もありません。',
        ko: '아직 아무것도 없습니다.',
        es: 'Aún no hay nada aquí.',
      },
      discoverNever: {
        en: 'The list of plugins could not be read. Try again.',
        'zh-CN': '无法读取插件列表，请重试。',
        ja: 'プラグインの一覧を読み込めませんでした。もう一度お試しください。',
        ko: '플러그인 목록을 읽지 못했습니다. 다시 시도하세요.',
        es: 'No se pudo leer la lista de plugins. Inténtalo de nuevo.',
      },
      sourcesTitle: { en: 'Other lists', 'zh-CN': '其他列表', ja: 'ほかの一覧', ko: '다른 목록', es: 'Otras listas' },
      sourcesLine: {
        en: 'Read plugin lists kept by others.',
        'zh-CN': '读取他人维护的插件列表。',
        ja: 'ほかの人が管理するプラグインの一覧も読み込みます。',
        ko: '다른 사람이 관리하는 플러그인 목록도 읽습니다.',
        es: 'Lee también listas de plugins que mantienen otros.',
      },
      note_sources: {
        en: 'These lists are searched for plugins, too. Their contents are not reviewed.',
        'zh-CN': '同时在这些列表中查找插件。其内容未经审核。',
        ja: 'これらの一覧からもプラグインを探します。中身は誰も確認していません。',
        ko: '이 목록에서도 플러그인을 찾습니다. 내용은 아무도 확인하지 않았습니다.',
        es: 'También se buscan plugins en estas listas. Nadie revisa lo que contienen.',
      },
    };
/** The words above that have found no place yet: at the end of a build none may be left (vite.config.ts). */
export const unsaid = new Set(Object.entries(WORDS).flatMap(([key, words]) => Object.keys(words).map((language) => `${key} ${language}`)));
/** The page's texts: the name in all of them. */
export const TEXTS =
  /(?:studio\/ui\/src\/i18n\/(?:zh-CN|en|ja|ko|es|words)|chat\/src\/i18n\/locales\/(?:zh-CN|en-US|ja|ko|es|words))\.ts$|^plugins\/(?:avatar|canvas|cut|film|screening|sound)\/i18n\/[\w-]+\.json$/;
/** Its code: the same in every string and text of it (../app/names.mjs, `inCode`). */
export const CODE =
  /^(?:packages\/openfilm\/studio\/ui\/src|apps\/desktop\/(?:chat\/src|shell)|plugins\/(?:avatar|canvas|cut|film|screening|sound)\/src)\/.*\.tsx?$/;
export const NAME = BRAND.name;
/** These stand more than once in their texts, and the first is the one that is meant. */
const SEVERAL = { allFilms: 2, communityNote: 2, examples: 4, noneHere: 2, pageNote: 2 };
export const named = (text, file = '') => {
  const language = /([\w-]+)\.\w+$/.exec(file)?.[1];
  let out = text;
  for (const [key, words] of Object.entries(WORDS)) {
    if (!words[language]) continue;
    const often = key.includes(' ') || !/i18n/.test(file) ? 0 : [...text.matchAll(new RegExp(`\\b${key}: ["'\`]`, 'g'))].length;
    if (often > (SEVERAL[key] ?? 1))
      throw new Error(`pominis/page/rules.mjs, WORDS: ${key} stands ${often} times in ${file}: name its parent`);
    out = out.replace(new RegExp(`(\\b${key.replace(' ', ': \\{(?:\\s*|[^\\n]*?\\b)')}: )(["'])(?:\\\\.|(?!\\2).)*\\2`), (_, name) => {
      unsaid.delete(`${key} ${language}`);
      return `${name}${JSON.stringify(words[language])}`;
    });
  }
  /* their Chinese as it is written in a product, not as it is spoken (tone.mjs): whole texts only */
  if (language === 'zh-CN')
    out = out.replace(/(["'])((?:\\.|(?!\1).)*)\1/g, (all, _, inside) => {
      const said = TONE.get(inside.replace(/\\(["'\\])/g, '$1').replace(/\\n/g, '\n'));
      return said === undefined ? all : JSON.stringify(said);
    });
  if (/studio\/ui\/src\/i18n\//.test(file)) out = trashed(out, language);
  return inWords(out);
};
/** Online there is no Trash of the person's computer that a file could be taken back from: what is said before something is deleted has to be true there, too. */
const TRASHED = {
  en: [
    [/its messages and logs move to \$\{SYSTEM_TRASH\}\./g, 'its messages and logs are deleted. This cannot be undone.'],
    [/Move “\{name\}” to \$\{SYSTEM_TRASH\}\?/g, 'Delete “{name}”?'],
    [/You can put it back from \$\{SYSTEM_TRASH\}\./g, 'This cannot be undone.'],
    [/moves this one to \$\{SYSTEM_TRASH\}\./g, 'deletes this one.'],
    [/The old one is in \$\{SYSTEM_TRASH\}\./g, 'The old one is deleted.'],
    [/Moving this one puts that one in \$\{SYSTEM_TRASH\}\./g, 'Moving this one replaces it.'],
    [/as \$\{SYSTEM_TRASH\} would not take them, and count/g, 'as they could not be deleted, and count'],
    [/The local voice entry moves to \$\{SYSTEM_TRASH\}\./g, 'The voice is removed from this list.'],
    [/(?:It moves|They move) to \$\{SYSTEM_TRASH\}, where you can take (?:it|them) back\./g, 'This cannot be undone.'],
    [/It moves to \$\{SYSTEM_TRASH\}, with everything on it\./g, 'This cannot be undone.'],
    [/Canvas moved to \$\{SYSTEM_TRASH\}/g, 'Canvas deleted'],
    [/files no version has move to \$\{SYSTEM_TRASH\}\./g, 'files no version has are deleted.'],
    [/All of its covers go to \$\{SYSTEM_TRASH\}\./g, 'All of its covers are deleted.'],
    [/All its covers go to \$\{SYSTEM_TRASH\}/g, 'Deletes all its covers'],
    [/Move to \$\{SYSTEM_TRASH\}/g, 'Delete'],
    [/“\{name\}” is in \$\{SYSTEM_TRASH\}/g, '“{name}” deleted'],
    [/“\{name\}” and the \{n\} files in it are in \$\{SYSTEM_TRASH\}/g, '“{name}” and the {n} files in it deleted'],
    [/\{n\} moved to \$\{SYSTEM_TRASH\}/g, '{n} deleted'],
    [/Could not be moved to \$\{SYSTEM_TRASH\}/g, 'Could not be deleted'],
  ],
  'zh-CN': [
    [/消息和日志会移到\$\{SYSTEM_TRASH\}。/g, '消息和日志将被删除，无法恢复。'],
    [/把「\{name\}」移到\$\{SYSTEM_TRASH\}？/g, '删除「{name}」？'],
    [/需要时可以从\$\{SYSTEM_TRASH\}放回来。/g, '删除后无法恢复。'],
    [/旧版移到\$\{SYSTEM_TRASH\}。/g, '旧版将被删除。'],
    [/旧版在\$\{SYSTEM_TRASH\}里。/g, '旧版已删除。'],
    [/移过去后，原来那个会移到\$\{SYSTEM_TRASH\}。/g, '移入后将替换原有技能。'],
    [/\$\{SYSTEM_TRASH\}无法接收的 \{n\} 个文件仍留在文件夹中/g, '{n} 个无法删除的文件仍留在文件夹中'],
    [/本地音色记录会移到\$\{SYSTEM_TRASH\}。/g, '音色将从列表中移除。'],
    [/它们?会被移到\$\{SYSTEM_TRASH\}，你可以从那里找回。/g, '删除后无法恢复。'],
    [/它和上面的内容会移到\$\{SYSTEM_TRASH\}。/g, '画布及其内容删除后无法恢复。'],
    [/画布已移到\$\{SYSTEM_TRASH\}/g, '画布已删除'],
    [/哪个版本里都没有的文件会移到\$\{SYSTEM_TRASH\}。/g, '未包含在任何版本中的文件将被删除。'],
    [/它的所有封面都会移到\$\{SYSTEM_TRASH\}，/g, '全部封面将被删除，'],
    [/所有封面移到\$\{SYSTEM_TRASH\}/g, '删除全部封面'],
    [/(?<=: `)移到\$\{SYSTEM_TRASH\}(?=`)/g, '删除'],
    [/「\{name\}」移到\$\{SYSTEM_TRASH\}了/g, '已删除「{name}」'],
    [/「\{name\}」和里面的 \{n\} 个文件移到\$\{SYSTEM_TRASH\}了/g, '已删除「{name}」及其中 {n} 个文件'],
    [/\{n\} 个移到\$\{SYSTEM_TRASH\}了，\{failed\} 个没移过去/g, '已删除 {n} 项，{failed} 项删除失败'],
    [/\{n\} 个移到\$\{SYSTEM_TRASH\}了(?=`)/g, '已删除 {n} 项'],
    [/没能移到\$\{SYSTEM_TRASH\}/g, '删除失败'],
  ],
  ja: [
    [/メッセージとログは\$\{SYSTEM_TRASH\}に移動します。/g, 'メッセージとログは削除され、元に戻せません。'],
    [/「\{name\}」を\$\{SYSTEM_TRASH\}に移動しますか？/g, '「{name}」を削除しますか？'],
    [/(?<=使わなくなります。)\$\{SYSTEM_TRASH\}から戻せます。/g, '削除すると元に戻せません。'],
    [/この版は\$\{SYSTEM_TRASH\}に移します。/g, 'この版は削除します。'],
    [/旧版は\$\{SYSTEM_TRASH\}にあります。/g, '旧版は削除しました。'],
    [/元のスキルは\$\{SYSTEM_TRASH\}に移ります。/g, '元のスキルと置き換わります。'],
    [/\$\{SYSTEM_TRASH\}に入れられなかった \{n\} 個のファイル/g, '削除できなかった {n} 個のファイル'],
    [/(?<=: `)\$\{SYSTEM_TRASH\}に移動(?=`)/g, '削除'],
    [/\$\{SYSTEM_TRASH\}に移動します。\$\{SYSTEM_TRASH\}から元に戻せます。/g, '削除すると元に戻せません。'],
    [/内容ごと\$\{SYSTEM_TRASH\}に移ります。/g, '内容ごと削除され、元に戻せません。'],
    [/キャンバスを\$\{SYSTEM_TRASH\}に移しました/g, 'キャンバスを削除しました'],
    [/どのバージョンにもないファイルは\$\{SYSTEM_TRASH\}に移動します。/g, 'どのバージョンにもないファイルは削除されます。'],
    [/すべてのカバーが\$\{SYSTEM_TRASH\}に移ります。/g, 'すべてのカバーが削除されます。'],
    [/すべてのカバーを\$\{SYSTEM_TRASH\}へ/g, 'すべてのカバーを削除'],
    [/\$\{SYSTEM_TRASH\}に入れる/g, '削除'],
    [/「\{name\}」を\$\{SYSTEM_TRASH\}に入れました/g, '「{name}」を削除しました'],
    [/「\{name\}」と中の\{n\}個のファイルを\$\{SYSTEM_TRASH\}に入れました/g, '「{name}」と中の{n}個のファイルを削除しました'],
    [
      /\{n\}件を\$\{SYSTEM_TRASH\}に入れました。\{failed\}件は入れられませんでした/g,
      '{n}件を削除しました。{failed}件は削除できませんでした',
    ],
    [/\{n\}件を\$\{SYSTEM_TRASH\}に入れました(?=`)/g, '{n}件を削除しました'],
    [/\$\{SYSTEM_TRASH\}に入れられませんでした/g, '削除できませんでした'],
  ],
  es: [
    [/sus mensajes y registros se mueven a \$\{SYSTEM_TRASH\}\./g, 'sus mensajes y registros se borran. No se puede deshacer.'],
    [/¿Mover «\{name\}» a \$\{SYSTEM_TRASH\}\?/g, '¿Eliminar «{name}»?'],
    [/Puedes recuperarla de \$\{SYSTEM_TRASH\}\./g, 'No se puede deshacer.'],
    [/esta pasa a \$\{SYSTEM_TRASH\}\./g, 'esta se elimina.'],
    [/La anterior está en \$\{SYSTEM_TRASH\}\./g, 'La anterior se ha eliminado.'],
    [/Al mover esta, aquella irá a \$\{SYSTEM_TRASH\}\./g, 'Al mover esta, la sustituye.'],
    [/porque \$\{SYSTEM_TRASH\} no los aceptó/g, 'porque no se pudieron borrar'],
    [/Se mueven? a \$\{SYSTEM_TRASH\}, desde donde puedes recuperarl[oa]s?\./g, 'No se puede deshacer.'],
    [/Irá a \$\{SYSTEM_TRASH\} con todo lo que contiene\./g, 'Se borra con todo lo que contiene y no se puede deshacer.'],
    [/Lienzo movido a \$\{SYSTEM_TRASH\}/g, 'Lienzo eliminado'],
    [
      /los archivos que no están en ninguna versión se mueven a \$\{SYSTEM_TRASH\}\./g,
      'los archivos que no están en ninguna versión se borran.',
    ],
    [/Todas sus portadas van a \$\{SYSTEM_TRASH\}\./g, 'Se borran todas sus portadas.'],
    [/Todas sus portadas van a \$\{SYSTEM_TRASH\}(?=`)/g, 'Borrar todas sus portadas'],
    [/Mover a \$\{SYSTEM_TRASH\}/g, 'Eliminar'],
    [/«\{name\}» está en \$\{SYSTEM_TRASH\}/g, 'Se ha eliminado «{name}»'],
    [/«\{name\}» y sus \{n\} archivos están en \$\{SYSTEM_TRASH\}/g, 'Se han eliminado «{name}» y sus {n} archivos'],
    [/\{n\} movidos a \$\{SYSTEM_TRASH\}; \{failed\} no se han podido mover/g, '{n} eliminados; {failed} no se han podido eliminar'],
    [/\{n\} movidos a \$\{SYSTEM_TRASH\}(?=`)/g, '{n} eliminados'],
    [/No se ha podido mover a \$\{SYSTEM_TRASH\}/g, 'No se ha podido eliminar'],
  ],
};
/** The same in Korean, whose file says "the system's Trash" or "the Trash" in plain texts. OpenFilm's own bin for projects has the second name, too, and is there online: only these. */
const TRASHED_KO = [
  ['메시지와 로그는 휴지통으로 이동합니다.', '메시지와 로그는 삭제되며 되돌릴 수 없습니다.'],
  ['을(를) 시스템 휴지통으로 옮길까요?', '을(를) 삭제할까요?'],
  ['시스템 휴지통에서 되돌릴 수 있습니다.', '삭제하면 되돌릴 수 없습니다.'],
  ['이 버전은 시스템 휴지통으로 옮깁니다.', '이 버전은 삭제합니다.'],
  ['이전 버전은 시스템 휴지통에 있습니다.', '이전 버전은 삭제했습니다.'],
  ['기존 스킬은 시스템 휴지통으로 이동합니다.', '기존 스킬을 대체합니다.'],
  ['시스템 휴지통으로 옮겨지며, 시스템 휴지통에서 되살릴 수 있습니다.', '삭제하면 되돌릴 수 없습니다.'],
  ['내용과 함께 시스템 휴지통으로 옮겨집니다.', '내용과 함께 삭제되며 되돌릴 수 없습니다.'],
  ['캔버스를 시스템 휴지통으로 옮겼습니다', '캔버스를 삭제했습니다'],
  ['어느 버전에도 없는 파일은 시스템 휴지통으로 옮겨집니다.', '어느 버전에도 없는 파일은 삭제됩니다.'],
  ['모든 커버가 시스템 휴지통으로 이동합니다.', '모든 커버가 삭제됩니다.'],
  ['모든 커버를 시스템 휴지통으로', '모든 커버 삭제'],
  ['휴지통에 넣기', '삭제'],
  ['{name}’과(와) 안의 파일 {n}개를 휴지통에 넣었습니다', '{name}’과(와) 안의 파일 {n}개를 삭제했습니다'],
  ['{name}’을(를) 휴지통에 넣었습니다', '{name}’을(를) 삭제했습니다'],
  ['{n}개를 휴지통에 넣었고, {failed}개는 넣지 못했습니다', '{n}개를 삭제했고, {failed}개는 삭제하지 못했습니다'],
  ['{n}개를 휴지통에 넣었습니다', '{n}개를 삭제했습니다'],
  ['휴지통에 넣지 못했습니다', '삭제하지 못했습니다'],
];
/** Said only where the files lie on the person's own computer: moving the folder of the assets, a folder that was connected. */
const AT_HOME = new Set(['savedRecycled', 'moveLeft', 'savedChangeNote', 'leaveNote']);
const trashed = (text, language) => {
  let { out, found } = whereItStands(text, language);
  if (language === 'ko')
    out = out.replace(/: (['"`])((?:(?!\1|\$\{).)*휴지통(?:(?!\1|\$\{).)*)\1/g, (all, quote, inside) => {
      const [was, online] = TRASHED_KO.find(([one]) => inside.includes(one)) ?? [];
      if (!was) return all;
      found += 1;
      return `: (ONLINE ? ${JSON.stringify(inside.replace(was, online))} : ${quote}${inside}${quote})`;
    });
  for (const [was, online] of TRASHED[language] ?? [])
    out = out.replace(was, (all) => {
      found += 1;
      return `\${ONLINE ? ${JSON.stringify(online)} : \`${all}\`}`;
    });
  // a sentence of theirs that is new, or says it in other words, stops the build: else it would promise online what is not there
  const left = [
    ...out.replace(/\$\{ONLINE \? "(?:\\.|[^"\\])*" : `(?:[^`$]|\$\{\w+\}|\$)*`\}/g, '').matchAll(/(\w+): `[^`]*\$\{SYSTEM_TRASH\}/g),
  ]
    .map(([, key]) => key)
    .filter((key) => !AT_HOME.has(key));
  if (left.length) throw new Error(`pominis/page/rules.mjs, TRASHED: ${language} speaks of the computer's Trash in ${left.join(', ')}`);
  return found ? `const ONLINE = Boolean((globalThis as { openfilmWeb?: { online?: boolean } }).openfilmWeb?.online);\n${out}` : text;
};
/** Their website in the code of the page: ours. Nothing on the screen leads there while there is none. */
export const SITE = /^packages\/openfilm\/studio\/ui\/src\/(lib|components)\/.*\.tsx?$/;
export const placed = (text) =>
  text.replaceAll('https://openfilm.dev', BRAND.site).replaceAll('https://github.com/openfilm/openfilm', BRAND.repository);
