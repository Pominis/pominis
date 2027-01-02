/** Ours to the eye (part of rules.mjs): what comes with the program names no maker, links that lead to OpenFilm's pages, and Settings, About. Its name in every text and string: ../app/names.mjs. */
import { BRAND } from '../brand.mjs';
const UI = 'packages/openfilm/studio/ui/src/';
const LIBRARY = `${UI}components/library/`;
const OURS_LIBRARY = '../../../../../../../pominis/page/maker.ts';

export const EYE = [
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    first: "import { About as OurAbout } from '../../../../../../../pominis/page/About.tsx';",
  },
  {
    file: `${UI}components/settings/SettingsModal.tsx`,
    from: '{studioHost?.update?.onState ? <AppAboutGroup /> : <AboutGroup />}',
    to: '<OurAbout theirs={studioHost?.update?.onState ? <AppAboutGroup /> : null} />',
  },
  // plugins, connectors, packs and things of the library that come with the program
  { file: `${UI}lib/library.ts`, first: "import { builtIn } from '../../../../../../pominis/page/maker.ts';" },
  {
    file: `${UI}lib/library.ts`,
    from: "(by.toLowerCase() === 'openfilm' ? 'OpenFilm' : by)",
    to: "(by.toLowerCase() === 'openfilm' ? builtIn() : by)",
  },
  { file: `${LIBRARY}CommunityHome.tsx`, from: "{official ? 'F' :", to: '{official ? builtIn()[0] :' }, // no letter of ours beside what they have made
  ...['CommunityHome.tsx', 'CommunityAssets.tsx', 'PluginsPane.tsx'].map((file) => ({
    file: LIBRARY + file,
    first: `import { builtIn } from '${OURS_LIBRARY}';`,
  })),
  {
    file: `${UI}components/library-page/MediaCommunity.tsx`,
    from: "makerName(source.by ?? 'OpenFilm')",
    to: "makerName(source.by ?? 'openfilm')",
  },
  { file: `${LIBRARY}CommunityAssets.tsx`, from: "makerName(pack.by) : 'OpenFilm'", to: 'makerName(pack.by) : builtIn()' },
  { file: `${LIBRARY}PluginsPane.tsx`, from: "makerOf(k) })} /> : 'OpenFilm',", to: 'makerOf(k) })} /> : builtIn(),' },
  { file: `${LIBRARY}PluginsPane.tsx`, from: "note: 'OpenFilm', onOpen:", to: 'note: builtIn(), onOpen:' },
  {
    file: `${UI}components/library-page/SubjectFoot.tsx`,
    first: "import { builtIn } from '../../../../../../../pominis/page/maker.ts';",
  },
  { file: `${UI}components/library-page/SubjectFoot.tsx`, from: "by === OPENFILM ? 'OpenFilm' :", to: 'by === OPENFILM ? builtIn() :' },
  // whose a connector is: theirs are in the program, as all of these
  {
    file: `${UI}components/chat-home/tools/ToolSide.tsx`,
    first: "import { builtIn } from '../../../../../../../../pominis/page/maker.ts';",
  },
  {
    file: `${UI}components/chat-home/tools/ToolSide.tsx`,
    from: "who === 'openfilm' ? 'OpenFilm' :",
    to: "who === 'openfilm' ? builtIn() :",
  },
  // a command an assistant runs stands in the chat as it is called here, also where it was typed with its whole path; which of its commands it is, is said of our program as of theirs
  { file: 'apps/desktop/chat/src/lib/local-agent-run.ts', first: "import { asTyped } from '../../../../../pominis/page/steps.ts';" },
  {
    file: 'apps/desktop/chat/src/lib/local-agent-run.ts',
    from: 'const [program, action] = command.split(/\\s+/, 2);',
    to: 'const [program, action] = asTyped(command).split(/\\s+/, 2);',
  },
  {
    file: 'apps/desktop/chat/src/lib/local-agent-run.ts',
    from: "detail: clipDetail(name === 'openfilm' && action",
    to: `detail: clipDetail(name === '${BRAND.command}' && action`,
  },
  // a step in the Browser that failed says which, and why: known by the command, under its name here, too
  {
    file: 'apps/desktop/chat/src/lib/browser-step.ts',
    from: '/^openfilm(?:\\.cmd)?$/i',
    to: `/^(?:openfilm|${BRAND.command})(?:\\.cmd)?$/i`,
  },
  {
    file: 'apps/desktop/chat/src/lib/browser-step.ts',
    from: '/command not found: openfilm|openfilm: ',
    to: `/command not found: (?:openfilm|${BRAND.command})|(?:openfilm|${BRAND.command}): `,
  },
  // which version this is and what it brings: ours (../news.mjs, ../brand.mjs); OpenFilm's own number stands in the licences
  { file: `${UI}components/WhatsNew.tsx`, from: "} from '@/lib/whats-new';", to: "} from '../../../../../../pominis/page/news.ts';" },
  {
    file: `${UI}components/WhatsNew.tsx`,
    from: 'const current = v.version;',
    to: `const current = v && ${JSON.stringify(BRAND.version)};`,
  },
  // a home in which OpenFilm's number was kept before ours was counted: its 0.5.8 is no newer version of ours
  {
    file: `${UI}components/WhatsNew.tsx`,
    from: 'if (compareVersions(prefs.seenVersion, current) >= 0) return;',
    to: 'if (prefs.seenVersion === current) return;',
  },
  // an app that has no address to look at says nothing of updates
  ...(BRAND.app.updates
    ? []
    : [
        {
          file: `${UI}components/settings/SettingsModal.tsx`,
          from: "s.status === 'off' ? t('settings.about.appOff')",
          to: "s.status === 'off' ? null",
        },
      ]),
  // the card about the project's repository asks GitHub for its stars and faces as the first page opens: nothing is asked there by itself. The way to the repository stands in the menu
  { file: `${UI}components/chat-home/ChatHome.tsx`, from: '        <OpenSource dressed={look} />\n', to: '' },
  // how one adds a service, and every version's notes: pages of ours, or none
  {
    file: `${UI}components/WhatsNew.tsx`,
    from: '<a href={CHANGELOG} target',
    to: BRAND.repository ? '<a href={CHANGELOG} target' : '<a hidden href={CHANGELOG} target',
  },
];
