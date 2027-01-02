/** What the window has that OpenFilm's has not: three fixed tabs, the story's name, our kinds on the board, what is chosen named in the chat. Everything else is theirs. Rules as in rules.mjs. */
import { BRAND } from '../brand.mjs';
const UI = 'packages/openfilm/studio/ui/src/';
const CHAT = 'apps/desktop/chat/src/';
const SHELL = 'apps/desktop/shell/';
const CANVAS = 'plugins/canvas/src/components/CanvasView.tsx';
const OURS_UI = '../../../../../../pominis/page/';
const OURS_CHAT = '../../../../pominis/page/';

export const WINDOW = [
  // the assistant stands at the right, on every tab; its … menu still puts it at the left
  { file: `${UI}lib/workspaces.ts`, from: "chatSide: 'left' as PanelSide,", to: "chatSide: 'right' as PanelSide," },
  { file: `${SHELL}bridge.ts`, from: "side: 'left' as 'left' | 'right'", to: "side: 'right' as 'left' | 'right'" },
  // our colours over their tokens
  { file: `${SHELL}main.tsx`, from: "import './shell.css';", to: "import './shell.css'; import '../../../pominis/page/look.css';" },
  { file: `${SHELL}shell.css`, from: "@source '../chat/src';", to: "@source '../chat/src'; @source '../../../pominis/page';" }, // and their classes, where a page of ours uses them
  // the four tabs, and where they lead
  {
    file: `${UI}shell/top-bar.tsx`,
    from: "import { DesktopWorkbenchTabs } from '@/components/DesktopWorkbenchTabs';",
    to: `import { DesktopWorkbenchTabs as Others } from '@/components/DesktopWorkbenchTabs'; import { Name, tabsWith } from '${OURS_UI}Tabs.tsx'; const DesktopWorkbenchTabs = tabsWith(Others);`,
  },
  // on the page of editors behind the plus their canvas is left out of a story: Story is it. A video has theirs, and not the two that are about a story; and online what is for one's own computer (../web/shut.mjs) is grey
  {
    file: `${UI}components/NewWorkbenchPage.tsx`,
    first: `import { inDesktop, onDesktop } from '${OURS_UI}desktop.ts'; import { forIt } from '${OURS_UI}video.ts';`,
  },
  {
    file: `${UI}components/NewWorkbenchPage.tsx`,
    from: '                onClick={() => frame.pickNewWorkbench(plugin.workbench!)}>',
    to: '                disabled={onDesktop(`openfilm/${plugin.workbench}`)} title={onDesktop(`openfilm/${plugin.workbench}`) ? inDesktop() : undefined} style={onDesktop(`openfilm/${plugin.workbench}`) ? { opacity: 0.5 } : undefined}\n                onClick={() => frame.pickNewWorkbench(plugin.workbench!)}>',
  },
  {
    file: `${UI}components/NewWorkbenchPage.tsx`,
    from: 'const editors = frame.benchPlugins.filter(',
    to: 'const editors = frame.benchPlugins.filter(forIt).filter(',
  },
  {
    file: `${UI}shell/workbenches.tsx`,
    first: `import { ledAway, useDoors } from '${OURS_UI}doors.ts'; import { boardAt } from '${OURS_UI}board.ts'; import { startHere } from '${OURS_UI}video.ts';`,
  },
  // a video opens on Cut, in the conversation of its first sentence, too: it stood on an empty canvas while the film was ready
  {
    file: `${UI}shell/workbenches.tsx`,
    from: 'const preferredStart = useWorkbenchStart();',
    to: 'const preferredStart = startHere(useWorkbenchStart());',
  },
  {
    file: `${UI}shell/workbenches.tsx`,
    from: '    setChoice(previous => ({\n      projectId, conversation, name,\n',
    to: '    if (ledAway(name, projectId, windowProject.current)) return;\n    setChoice(previous => ({\n      projectId, conversation, name,\n',
  },
  {
    file: `${UI}shell/workbenches.tsx`,
    from: '  const openNewWorkbenchTab = () => {',
    to: '  useDoors(projectId, front, showWorkbench);\n  const openNewWorkbenchTab = () => {',
  },
  // online a project lies in a folder of ours: where, nobody is told
  { file: 'plugins/cut/src/components/DraftPanel.tsx', first: "import { online } from '../../../../pominis/page/online.ts';" },
  {
    file: 'plugins/cut/src/components/DraftPanel.tsx',
    from: "          {project ? (\n            <Row name={say('place')}>",
    to: "          {project && !online() ? (\n            <Row name={say('place')}>",
  },
  {
    file: 'plugins/cut/src/components/StageTransformFrame.tsx',
    from: "export const FRAME_COLOR = '#0fa596';",
    to: "export const FRAME_COLOR = '#ff3b5c';",
  },
  // Cut: the scenes of the story in place of numbered time lines
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    first:
      "import { SceneTabs, ownTimelines } from '../../../../pominis/page/SceneTabs.tsx'; import { sentTo, taken } from '../../../../pominis/page/doors.ts'; import { layHere } from '../../../../pominis/page/cuts.ts';",
  },
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: '                  {timelines.tabs}\n                  <Timeline\n',
    to: '                  <SceneTabs theirs={timelines.tabs} />\n                  <Timeline\n',
  },
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: '                    {timelines.tabs}\n                    <div className="@container',
    to: '                    <SceneTabs theirs={timelines.tabs} />\n                    <div className="@container',
  }, // and over a time line that is still being read
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: '                      {timelines.plus}\n',
    to: '                      {ownTimelines() ? timelines.plus : null}\n',
  },
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: 'missingMediaClips={missingMediaClips}\n        timelines={timelinesHere.all}',
    to: 'missingMediaClips={missingMediaClips}\n        timelines={ownTimelines() ? timelinesHere.all : timelinesHere.all.filter((one) => (one as { main?: boolean }).main !== true)}',
  }, // the film beside the scenes is empty: nothing to export
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: 'timelineFitHeight(sizingTracks), cap)',
    to: "timelineFitHeight(sizingTracks.some((one) => one.main) ? sizingTracks : [...sizingTracks, { kind: 'visual', main: true }]), cap)",
  }, // as high without a picture on it as with the first one: else it grew by 48 pixels under the hand that let go of a clip, and the second one lay beside it
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: '  forShell.current = { receiveMedia, listing };\n',
    to: '  forShell.current = { receiveMedia, listing };\n  layHere(projectId, edit);\n',
  }, // a list of cuts on the time line that is open is an edit of this editor: ⌘Z takes it back (plugins/story/src/cutlist.tsx)
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: 'toolbarLead={timelines.plus}',
    to: 'toolbarLead={ownTimelines() ? timelines.plus : null}',
  },
  // Story is their canvas with kinds of ours on it (board.ts says how)
  {
    file: 'plugins/canvas/src/index.tsx',
    from: "shown={state.shown === 'canvas'}",
    to: "shown={state.shown === 'canvas' || state.shown === 'story'}",
  },
  // what is sent to Cut arrives in a scene
  {
    file: 'plugins/canvas/src/index.tsx',
    first: "import { toScene } from '../../../pominis/page/doors.ts'; import { videoHere } from '../../../pominis/page/video.ts';",
  },
  {
    file: 'plugins/canvas/src/index.tsx',
    from: "{ addTo('cut', [file.path], {",
    to: "{ if (!toScene(projectId, [file.path])) addTo('cut', [file.path], {",
  },
  {
    file: 'plugins/canvas/src/index.tsx',
    from: "{ addTo('cut', list.map((file) => file.path), {",
    to: "{ const paths = list.map((file) => file.path); if (!toScene(projectId, paths)) addTo('cut', paths, {",
  },
  // and what their digital presenter has made, with the words over its beginning
  {
    file: 'plugins/avatar/src/Stage.tsx',
    first: "import { toScene } from '../../../pominis/page/doors.ts';",
  },
  {
    file: 'plugins/avatar/src/Stage.tsx',
    from: "if (e.detail < 2) addTo('cut', [showing.path],",
    to: "if (e.detail < 2 && !toScene(state.id, [showing.path], openingTitle)) addTo('cut', [showing.path],",
  },
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: '    return () => { leaveEdit(); };\n',
    to: '    let here = true;\n    void (async () => {\n      for (let n = 0; n < 80 && here; n += 1) {\n        const paths = sentTo(projectId);\n        const files = paths.flatMap((path) => forShell.current.listing?.files.find((file) => file.path === path) ?? []);\n        if (!paths.length) return;\n        if (files.length === paths.length && blocksRef.current.length) { await forShell.current.receiveMedia(files, true, taken<OpeningTitle>()); return; }\n        await new Promise((done) => setTimeout(done, 250));\n      }\n    })();\n    return () => { here = false; leaveEdit(); };\n',
  }, // a time line that has only just been opened reads its files and itself first: before that they say it is placed, and it is lost
  // and where nothing can be cut yet, nothing is sent there: it would lie in an empty film nobody sees, and be said to be placed
  { file: CANVAS, first: "import { cannotCut } from '../../../../pominis/page/Tabs.tsx';" },
  {
    file: CANVAS,
    from: "label: t('plugin.canvas.canvas.addToFilm'), icon: <Clapperboard size={15} />, onSelect: () => onAddToFilm(file) }",
    to: "label: t('plugin.canvas.canvas.addToFilm'), icon: <Clapperboard size={15} />, disabled: Boolean(cannotCut(true)), hint: cannotCut(true), onSelect: () => onAddToFilm(file) }",
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: '  const kind: BarKind | null = file.kind',
    to: "  if (cannotCut(true)) all.splice(0, all.length, ...all.filter((x) => x.key !== 'addToFilm'));\n  const kind: BarKind | null = file.kind",
  },
  { file: 'plugins/canvas/src/index.tsx', from: 'onAgentChange={showSelf}', to: 'onAgentChange={videoHere() ? showSelf : () => {}}' }, // an assistant changes the board: nothing jumps, the page says where it works
  {
    file: CANVAS,
    first:
      "import * as flowLibrary from '@xyflow/react'; import { StoryFlow, firstScene, storyChose, boardAdded, boardChanges, storyBoxes, storyKeys, storyList, storyShape, storySpot, untilStory, useCanvas } from '../../../../pominis/page/board.ts'; import { characterOf } from '../../../../pominis/page/person.ts'; const EmptyBoard = untilStory(TheirEmptyBoard); const Outline = storyList(TheirOutline);",
  },
  { file: CANVAS, from: "kind === 'video' ? lastVideoRatio.current :", to: "kind === 'video' ? lastVideoRatio.current ?? storyShape() :" }, // a video for an upright story stands upright until another shape is asked
  // a story has one board, which keeps its place and jumps for nobody. A video's canvas (video.ts) is theirs as it is: several boards, seen whole as it opens, in front when an assistant lays something on it
  {
    file: CANVAS,
    first:
      "import { videoHere } from '../../../../pominis/page/video.ts'; import { inVideo } from '../../../../pominis/page/board.ts'; const Boards = inVideo(BoardSwitcher);",
  },
  { file: CANVAS, from: '<BoardSwitcher boards=', to: '<Boards boards=' },
  // the "back" of a browser goes through the pages of the Studio, as OpenFilm's own does, and a page loaded anew stands where it stood (backWay.ts)
  { file: `${UI}lib/side-history.ts`, first: "import { backWay, stands } from '../../../../../../pominis/page/backWay.ts';" },
  {
    file: `${UI}lib/side-history.ts`,
    from: '    mine = spot;\n    if (inFront()) step(spot);',
    to: '    mine = spot;\n    if (inFront()) { step(spot); stands(spot); }',
  },
  {
    file: `${UI}lib/side-history.ts`,
    from: '    if (next && inFront()) arrived();',
    to: '    if (next && inFront() && !arrived()) window.setTimeout(stoodAt);',
  },
  {
    file: `${UI}lib/side-history.ts`,
    from: 'export const sideHistory = {',
    to: `const stoodAt = backWay((spot) => {
  const kept = read();
  const index = kept.entries.findLastIndex((one) => same(one, spot));
  write({ ...kept, index: index < 0 ? kept.index : index, settling: Date.now() + SETTLE_MS, arrive: null });
  if (spot.page === 'chat') { host?.show(null); if (spot.project === host?.project) host.openChat(spot.project, spot.session); return; }
  const from = mine, apply = appliers.get(spot.page);
  if (apply && (spot.page === 'community' || from?.page === spot.page)) { apply(spot); return; }
  pendingSpot = spot;
  host?.show(spot.page);
  if (apply) apply(spot);
});
export const sideHistory = {`,
  },
  // Assets: the places stand in the page, at its left, in place of the bar of the Studio; it begins with all there is (Assets.tsx)
  {
    file: `${UI}components/library-page/LibraryPage.tsx`,
    first:
      "import { Assets, AssetsPage, landed, madePlace, useMadeShown } from '../../../../../../../pominis/page/Assets.tsx'; import { LibraryList } from '../LibraryNavigation'; import { useLanding } from './adds'; import { landFiles, named } from './landing'; import { showInFolder } from './reveal';",
  },
  {
    file: `${UI}components/library-page/LibraryPage.tsx`,
    from: '<DeskProvider projectId={projectId}><Room /></DeskProvider>',
    to: '<AssetsPage places={<LibraryList open listId="assets-list" shown onShow={() => {}} />}><DeskProvider projectId={projectId}><Room /></DeskProvider></AssetsPage>',
  },
  {
    file: `${UI}components/library-page/LibraryPage.tsx`,
    from: "    if (to.page !== 'library') return;\n",
    to: "    if (to.page !== 'library' || landed(to.place)) return;\n",
  },
  {
    file: `${UI}components/library-page/LibraryPage.tsx`,
    from: "sideHistory.here({ page: 'library', place: spot.kind, at: spot.at });",
    to: "sideHistory.here({ page: 'library', place: madePlace() ?? spot.kind, at: spot.at });",
  },
  {
    file: `${UI}components/library-page/LibraryPage.tsx`,
    from: '  const like = likeCell.use();\n  /* the place among one',
    to: '  const like = likeCell.use(); const made = useMadeShown(); const landing = useLanding();\n  /* the place among one',
  },
  {
    file: `${UI}components/library-page/LibraryPage.tsx`,
    from: '        <KindPage spot={spot} asked={asked} />\n        {!column.open ||',
    to: "        {made ? <Assets onCreate={() => sideHistory.open({ page: 'home' })} onUpload={(files) => void landFiles('files', files.map(named), [], landing)} onFolder={(path) => { landed(null); showInFolder(path); }} /> : <KindPage spot={spot} asked={asked} />}\n        {made || !column.open ||",
  },
  {
    file: `${UI}components/library-page/LibraryPage.tsx`,
    from: "        <Info />\n        <Corner field={field} bare={spot.kind === 'files' && (sought || Boolean(like))} />",
    to: "        {made ? null : <><Info /><Corner field={field} bare={spot.kind === 'files' && (sought || Boolean(like))} /></>}",
  },
  // online nobody is told where the library lies on our server, nor led to a Finder there
  { file: `${UI}components/library-page/InfoHere.tsx`, first: "import { online } from '../../../../../../../pominis/page/online.ts';" },
  {
    file: `${UI}components/library-page/InfoHere.tsx`,
    from: '{scope.active.location && top ?',
    to: '{scope.active.location && top && !online() ?',
  },
  { file: `${UI}shell/top-bar.tsx`, first: "import { madePlace } from '../../../../../../pominis/page/Assets.tsx';" },
  {
    file: `${UI}shell/top-bar.tsx`,
    from: "sideHistory.here({ page: 'library', place: spot.kind, at: spot.at });",
    to: "sideHistory.here({ page: 'library', place: madePlace() ?? spot.kind, at: spot.at });",
  },
  // one bar beside the things is enough: a kind's folders lie over them, as OpenFilm has it where there is less room. Its tools have no bar of ours, and keep their column
  {
    file: `${UI}components/library-page/column-here.ts`,
    first:
      "import { usePaned } from '../../../../../../../pominis/page/Assets.tsx'; import { useLibraryPlace } from '@/lib/library-place';",
  },
  {
    file: `${UI}components/library-page/column-here.ts`,
    from: 'const open = belongs && room >= THREE;',
    to: "const paned = usePaned(), place = useLibraryPlace(); const open = belongs && room >= THREE && !(paned && place === 'page' && of !== 'tool');",
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    first: "import { landed, openAssets, useMadeShown, usePaned } from '../../../../../../pominis/page/Assets.tsx';",
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: "const currentBranch = page === 'library' ? (isToolKind(kind) ?",
    to: "const made = useMadeShown(), paned = usePaned(); const currentBranch = page === 'library' ? (isToolKind(kind) && !made ?",
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: '  const showTool = (tool: ToolKind) => {\n',
    to: '  const showTool = (tool: ToolKind) => {\n    landed(null);\n',
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: "open={branch === 'assets'}\n        setOpen={open => setBranch(open ? 'assets' : null)}",
    to: "open={branch === 'assets' && !paned}\n        setOpen={paned ? openAssets : open => setBranch(open ? 'assets' : null)}",
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: "<LibraryList shown={currentBranch === 'assets'} listId={assetsId} open={branch === 'assets'} onShow={() => onPage('library')} />",
    to: "{paned ? null : <LibraryList shown={currentBranch === 'assets'} listId={assetsId} open={branch === 'assets'} onShow={() => onPage('library')} />}",
  },
  {
    file: `${UI}components/LibraryNavigation.tsx`,
    first: "import { MadeRow, landed, useMadeShown } from '../../../../../../pominis/page/Assets.tsx';",
  },
  {
    file: `${UI}components/LibraryNavigation.tsx`,
    from: 'export function LibraryList({ open, listId, shown, onShow }: Branch) {\n',
    to: 'export function LibraryList({ open, listId, shown: there, onShow }: Branch) {\n  const made = useMadeShown(); const shown = there && !made;\n',
  },
  {
    file: `${UI}components/LibraryNavigation.tsx`,
    from: "at = '') => {\n    queryCell.set('', 'page');\n",
    to: "at = '') => {\n    landed(null); queryCell.set('', 'page');\n",
  },
  // out of the bar Assets begins with all there is
  {
    file: `${UI}components/LibraryNavigation.tsx`,
    from: "      queryCell.set('', 'page');\n      showLibrarySpot(FIRST_SPOT, 'page');\n",
    to: "      landed('made'); queryCell.set('', 'page');\n      showLibrarySpot(FIRST_SPOT, 'page');\n",
  },
  {
    file: `${UI}components/LibraryNavigation.tsx`,
    from: '=> { subjects.select(type); if',
    to: '=> { landed(null); subjects.select(type); if',
  },
  {
    file: `${UI}components/LibraryNavigation.tsx`,
    from: '        <div data-sort-list="groups"',
    to: '        <MadeRow className={styles.child} here={there && made} onShow={onShow} />\n        <div data-sort-list="groups"',
  },
  // online what was deleted does not say from which folder of our server it came
  { file: `${UI}components/RecycleBinView.tsx`, first: "import { online } from '../../../../../../pominis/page/online.ts';" },
  {
    file: `${UI}components/RecycleBinView.tsx`,
    from: "            <span title={item.from}>{t('recycleBin.fromPlace').replace('{where}', shortWhere(item.from))}</span>\n",
    to: "            {online() ? null : <span title={item.from}>{t('recycleBin.fromPlace').replace('{where}', shortWhere(item.from))}</span>}\n",
  },
  // a folder of one's own computer is opened in the desktop app
  {
    file: `${UI}components/ProjectStarts.tsx`,
    first:
      "import { online } from '../../../../../../pominis/page/online.ts'; import { atHome, inDesktop } from '../../../../../../pominis/page/desktop.ts';",
  },
  {
    file: `${UI}components/ProjectStarts.tsx`,
    from: "    { id: 'folder', label: t('projects.openFolderShort'), icon: <FolderOpen {...icon} />, onSelect: onFolder },",
    to: "    atHome({ id: 'folder', label: t('projects.openFolderShort'), icon: <FolderOpen {...icon} />, onSelect: onFolder }),",
  },
  {
    file: `${UI}components/ProjectStarts.tsx`,
    from: 'disabled={making && busy} onClick={run}>',
    to: "disabled={(making && busy) || (id === 'folder' && online())} title={id === 'folder' && online() ? inDesktop() : undefined} onClick={run}>",
  },
  { file: `${UI}components/ProjectsView.tsx`, first: "import { atHome } from '../../../../../../pominis/page/desktop.ts';" },
  {
    file: `${UI}components/ProjectsView.tsx`,
    from: "    { id: 'import', icon: <FolderOpen size={14} />, label: t('projects.openFolder'), onSelect: onOpenFolder },",
    to: "    atHome({ id: 'import', icon: <FolderOpen size={14} />, label: t('projects.openFolder'), onSelect: onOpenFolder }),",
  },
  // online what was left behind comes by itself: Cut does not ask whether to collect it (left.ts)
  { file: 'plugins/cut/src/components/ProjectView.tsx', first: "import { comesByItself } from '../../../../pominis/page/left.ts';" },
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: "if (!live || !n) return;\n      showToast(t('plugin.cut.media.pendingRuns')",
    to: "if (!live || !n || comesByItself(projectId)) return;\n      showToast(t('plugin.cut.media.pendingRuns')",
  },
  // a film that was being made when the page was loaded anew is waited for again (left.ts), and why one was not made is said in the person's language
  { file: CANVAS, first: "import { plainly, useLeft } from '../../../../pominis/page/left.ts';" },
  {
    file: CANVAS,
    from: 'const runsSeen = useRuns();',
    to: "const runsSeen = useRuns(); useLeft(projectId, ready, { runs, changed: runsChanged, again: () => readAgain.current('agent') });",
  },
  {
    file: CANVAS,
    from: 'error: (id) => runErrors.get(`${projectId}/${id}`),',
    to: 'error: (id) => plainly(runErrors.get(`${projectId}/${id}`)),',
  },
  {
    file: 'plugins/canvas/src/components/board.ts',
    from: 'runsVersion += 1; for (const watch of runWatchers) watch();',
    to: "runsVersion += 1; for (const watch of runWatchers) watch(); window.dispatchEvent(new Event('pominis:runs'));", // the credits are read again, also when it came to nothing
  },
  // the people, places and things of the stories are subjects, too, read where they are (person.ts); what they look like is changed in their story
  {
    file: 'plugins/canvas/src/lib/canvas-api.ts',
    first: "import { fromStory, ofStory, withStories } from '../../../../pominis/page/person.ts';",
  },
  {
    file: 'plugins/canvas/src/lib/canvas-api.ts',
    from: "('characters').then((r) => r.characters)",
    to: "('characters').then((r) => withStories(r.characters))",
  },
  {
    file: 'plugins/canvas/src/lib/canvas-api.ts',
    from: 'useCanvasCharacter: (project: string, id: string) => canvas.post<',
    to: 'useCanvasCharacter: (project: string, id: string) => ofStory(id) ? fromStory<{ name: string; kind: SubjectKind; about?: string; pictures: Array<{ role: string; path: string }> }>(project, id) : canvas.post<',
  },
  {
    file: 'plugins/canvas/src/components/libraries.tsx',
    first:
      "import { ofStory } from '../../../../pominis/page/person.ts'; window.addEventListener('pominis:making', () => { if (subjects) loadSubjects(); });",
  },
  {
    file: 'plugins/canvas/src/components/libraries.tsx',
    from: "<button type=\"button\" className={secondary} onClick={() => { setName(''); setAbout(''); setKind(current.kind);",
    to: "<button type=\"button\" hidden={ofStory(current.id)} className={secondary} onClick={() => { setName(''); setAbout(''); setKind(current.kind);",
  },
  { file: CANVAS, from: 'EmptyBoard, Outline,', to: 'EmptyBoard as TheirEmptyBoard, Outline as TheirOutline,' }, // their hint on it, until there is a story; their list of what is on it, with the story's cards
  { file: 'plugins/canvas/src/components/menus.tsx', first: "import { boardEdge, storyRows } from '../../../../pominis/page/board.ts';" },
  {
    file: 'plugins/canvas/src/components/menus.tsx',
    from: 'const roomOnRight = window.innerWidth - screen.x',
    to: 'const roomOnRight = boardEdge() - screen.x',
  }, // the assistant stands at the right here and would cover the menu: it ends where the assistant begins
  { file: 'plugins/canvas/src/components/menus.tsx', from: 'window.innerWidth - MENU_WIDTH - 8));', to: 'boardEdge() - MENU_WIDTH - 8));' },
  {
    file: 'plugins/canvas/src/components/menus.tsx',
    from: "menu.nodes'), rows: ADD_KINDS.map(kind).filter(",
    to: "menu.nodes'), rows: [...storyRows(menu.at, onClose), ...ADD_KINDS.map(kind)].filter(",
  }, // scene, choice, ending where one has pressed twice
  {
    file: CANVAS,
    from: '    const boxes = now.current.nodes.filter((n) => !n.parentId).map((n) => boxOf(n, byId));\n    const clear =',
    to: '    const boxes = [...now.current.nodes.filter((n) => !n.parentId).map((n) => boxOf(n, byId)), ...storyBoxes()];\n    const clear =',
  },
  {
    file: CANVAS,
    from: '    if (!top.length) { const at = middle();',
    to: '    const free = storySpot(w, h, top.map((n) => boxOf(n, byId))); if (free) return free;\n    if (!top.length) { const at = middle();',
  },
  {
    file: 'plugins/canvas/src/components/chrome.tsx',
    first: "import { StoryTidy, StoryTools, storyRow } from '../../../../pominis/page/board.ts';",
  },
  {
    file: 'plugins/canvas/src/components/chrome.tsx',
    from: "  if (n.type === 'note') return { label: n.data.text.trim()",
    to: "  const ours = storyRow(n); if (ours) return ours;\n  if (n.type === 'note') return { label: n.data.text.trim()",
  }, // the story's cards as rows of their list of what is on the board
  {
    file: 'plugins/canvas/src/components/chrome.tsx',
    from: '        {KINDS.map(([kind, Icon, label]) => (',
    to: '        <StoryTools line={BAR_LINE} />\n        {KINDS.map(([kind, Icon, label]) => (',
  },
  {
    file: 'plugins/canvas/src/components/chrome.tsx',
    from: '      <Popover open={open} onOpenChange={setOpen}',
    to: '      <StoryTidy Hint={Tooltip} look={SMALL} />\n      <Popover open={open} onOpenChange={setOpen}',
  }, // tidying up beside their list, map, lines and grid
  {
    file: CANVAS,
    from: "new URLSearchParams(window.location.search).get('canvas') ?? lastBoard(",
    to: "(videoHere() ? new URLSearchParams(window.location.search).get('canvas') : (MAIN_BOARD as string | null)) ?? lastBoard(",
  }, // one board for the story, in every conversation
  {
    file: CANVAS,
    from: 'const willChange = React.useCallback(() => { editVersion.current++;',
    to: 'const willChange = React.useCallback(() => { boardChanges(); editVersion.current++;',
  },
  {
    file: CANVAS,
    from: 'else void flow.fitView({ padding: 0.2, maxZoom: 1 }).then(seen, seen);',
    to: 'else if (videoHere()) void flow.fitView({ padding: 0.2, maxZoom: 1 }).then(seen, seen); else seen();',
  }, // the place is kept, the story page knows it
  {
    file: CANVAS,
    from: 'requestAnimationFrame(() => requestAnimationFrame(() => { void flow.fitView({ nodes: added',
    to: 'boardAdded(added.map((one) => one.id)); if (videoHere()) requestAnimationFrame(() => requestAnimationFrame(() => { void flow.fitView({ nodes: added',
  },
  {
    file: CANVAS,
    from: '    if (!shown || !fitted) return;\n    /* not under a page',
    to: '    if (!shown || !fitted || storyKeys(event)) return;\n    /* not under a page',
  },
  {
    file: CANVAS,
    from: '  const viewed = viewing ? byPath.get(viewing) ?? null : null;',
    to: `  useCanvas({ project: projectId, ready, nodes, add: (kind, at) => addKind(kind as SpawnKind, { at }), file: (path, at, size) => addFile(path, { at }, size), menu: openMenu, library: (which) => openLibrary(which), upload: (at) => { void pickUpload({ at }); }, made: () => setModal('history'),
    step: (back) => { const was = history.current; step(back); return was !== history.current; }, clear: () => { setEditing(null); setCutAt(null); setContext(null); setNodes((list) => (list.some((n) => n.selected) ? list.map((n) => (n.selected ? { ...n, selected: false } : n)) : list)); setEdges(unselectEdges); },
    pick: (ids) => setNodes((list) => list.map((n) => ({ ...n, selected: ids.includes(n.id) }))), remove: (ids) => remove([...ids]),
    makeAll: (id, only) => makeAll(id, only), runOf: (id) => runOf(id), keep: (id) => keepShown(id),
    person: (name, path, wide) => { const doc = characterOf(builtIns.find((one) => one.id === 'builtin:character')?.doc, name, path, wide); if (!doc) return null; const [all] = doc.nodes; const laid = copyOf(doc as CanvasDoc, new Set(doc.nodes.filter((n) => !n.parent).map((n) => n.id)), clearSpot(all.w, all.h)); add(laid, false); return laid.nodes.find((n) => n.group != null)?.id ?? null; },
    clipTool: (id, path, tool) => setClipAI({ id, path, tool: tool as ClipToolKey }) });
  const viewed = viewing ? byPath.get(viewing) ?? null : null;`,
  },
  {
    file: CANVAS,
    from: '          openMenu(event.clientX, event.clientY);\n        }}',
    to: '          if (!firstScene(flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }))) openMenu(event.clientX, event.clientY);\n        }}',
  },
  {
    file: CANVAS,
    from: '        <ReactFlow<BoardNode, Edge>\n          nodes={drawnNodes}',
    to: '        <StoryFlow Flow={ReactFlow} lib={flowLibrary} project={projectId}\n          nodes={drawnNodes}',
  },
  { file: CANVAS, from: '        </ReactFlow>\n        {picking ? (', to: '        </StoryFlow>\n        {picking ? (' },
  // "Make all" says its sum before it is pressed, and stands over several groups at once, too: a way through the story is a group for each scene (board.ts)
  {
    file: CANVAS,
    from: 'const makeAll = async (groupId: string) => {',
    to: 'const makeAll = async (groupId: string, only = false): Promise<string[]> => {',
  },
  {
    file: CANVAS,
    from: "    if (!need.size) { onNotice(t('plugin.canvas.canvas.upToDate')); return; }",
    to: "    if (only) return [...need]; if (!need.size) { onNotice(t('plugin.canvas.canvas.upToDate')); return []; } window.dispatchEvent(new Event('pominis:filming'));", // what it makes is not offered any more (plugins/story/src/only.tsx)
  },
  {
    file: CANVAS,
    from: '      /* what was made is on the board before what it feeds is asked */\n      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));\n    }\n',
    to: '      /* what was made is on the board before what it feeds is asked */\n      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));\n    }\n    return [];\n',
  },
  {
    file: 'plugins/canvas/src/components/nodes.tsx',
    first:
      "import { MakeSum } from '../../../../pominis/page/board.ts'; import { QUEUED, useQueued } from '../../../../pominis/page/Queue.tsx';",
  },
  // a size that begins with a higher plan has its lock and leads there (locks.tsx)
  { file: 'plugins/canvas/src/components/panels.tsx', first: "import { sizeName, sizePress } from '../../../../pominis/page/locks.tsx';" },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: 'columns: number; items: Array<{ key: string; label: string; on: boolean; pick: () => void }> }) {',
    to: 'columns: number; items: Array<{ key: string; label: React.ReactNode; on: boolean; pick: () => void }> }) {',
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: 'items={sizes.map((z) => ({ key: z, label: z.toUpperCase(), on: z === size, pick: () => setOpts({ size: z }) }))}',
    to: 'items={sizes.map((z) => ({ key: z, label: sizeName(model, z), on: z === size, pick: sizePress(model, z, () => setOpts({ size: z })) }))}',
  },
  // a card that only waits in line says so, and its time begins when it does (Queue.tsx)
  {
    file: 'plugins/canvas/src/components/nodes.tsx',
    from: 'function Making({ since, typical, onStop }: { since: number; typical: number | null; onStop: () => void }) {\n  const t = useT();\n',
    to: 'function Making({ since, typical, onStop, picture }: { since: number; typical: number | null; onStop: () => void; picture: boolean }) {\n  const t = useT();\n  const queued = useQueued(picture ? since : null);\n  const from = React.useRef(since);\n',
  },
  {
    file: 'plugins/canvas/src/components/nodes.tsx',
    from: '  const seconds = Math.max(0, (now - since) / 1000);\n  /* eases toward the end and never reaches it before it is done: 80% at the usual time */\n  const done = typical ?',
    to: '  if (queued) from.current = now;\n  const seconds = Math.max(0, (now - from.current) / 1000);\n  /* eases toward the end and never reaches it before it is done: 80% at the usual time */\n  const done = queued ? null : typical ?',
  },
  {
    file: 'plugins/canvas/src/components/nodes.tsx',
    from: "{t('plugin.canvas.canvas.make.making')}{done !== null",
    to: "{queued ? QUEUED() : t('plugin.canvas.canvas.make.making')}{done !== null",
  },
  {
    file: 'plugins/canvas/src/components/nodes.tsx',
    from: "{Math.floor(seconds / 60)}:{String(Math.floor(seconds % 60)).padStart(2, '0')}",
    to: "{queued ? null : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`}",
  },
  {
    file: 'plugins/canvas/src/components/nodes.tsx',
    from: '<Making since={run.started} typical={typical} ',
    to: "<Making since={run.started} typical={typical} picture={data.make === 'image'} ",
  },
  {
    file: 'plugins/canvas/src/components/nodes.tsx',
    from: "<Play size={12} />}{t('plugin.canvas.canvas.makeAll')}\n",
    to: "<Play size={12} />}{t('plugin.canvas.canvas.makeAll')}<MakeSum ids={[id]} />\n",
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    first:
      "import { MakeThem, OneScene, Within, barKeys } from '../../../../pominis/page/board.ts'; import { cannotCut } from '../../../../pominis/page/Tabs.tsx';",
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: '        {onGroup ? <Tooltip',
    to: "        <OneScene ids={ids} look={action} /><MakeThem ids={ids} use={useBoard} look={action} word={t('plugin.canvas.canvas.makeAll')} />\n        {onGroup ? <Tooltip",
  },
  // a bar over a card stays on the board: what has no room beside the assistant stands under its "More", and the bar moves along
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: '  const keys = kind ? barLayout(kind) : all.map((x) => x.key);',
    to: '  const keys = barKeys(kind ? barLayout(kind) : all.map((x) => x.key), all, video ? id : undefined);',
  },
  // a clip of one's own lies on the canvas as material: one press makes it a scene
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: '        {refer}\n        {shownTools.map(render)}',
    to: '        {refer}\n        {video ? <OneScene ids={[id]} look={btn} /> : null}\n        {shownTools.map(render)}',
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: '  return video ? <VideoActionBar>{actions}</VideoActionBar> : (\n    <NodeToolbar nodeId={id} isVisible position={Position.Top} offset={32}>{actions}</NodeToolbar>',
    to: '  return video ? <VideoActionBar><Within id={id} use={useStore}>{actions}</Within></VideoActionBar> : (\n    <NodeToolbar nodeId={id} isVisible position={Position.Top} offset={32}><Within id={id} use={useStore}>{actions}</Within></NodeToolbar>',
  },
  // in a story what is uploaded lies clear of the cards that are there; a video's canvas is theirs, here and below (`videoHere`)
  {
    file: CANVAS,
    from: '    if (!list.length || boardRef.current !== boardId) return;\n    const batch',
    to: '    if (!list.length || boardRef.current !== boardId) return;\n    if (!videoHere() && !from && !wire && !version) { const wide = list.length * (FILE_W + 24) - 24; const free = clearNear({ x: at.x + (wide - FILE_W) / 2, y: at.y }, wide, CARD_H); at = { x: free.x + FILE_W / 2, y: free.y + CARD_H / 2 }; }\n    const batch',
  },
  // so do a style, a camera move and what is sent from the project's files: theirs lay them in the middle, whatever is there
  {
    file: CANVAS,
    from: "    const at = target ? spotBeside(target, 'target', NOTE_W) : middle();",
    to: "    const near = videoHere() ? null : clearNear(middle(), NOTE_W, NOTE_H); const at = target ? spotBeside(target, 'target', NOTE_W) : near ? { x: near.x + NOTE_W / 2, y: near.y + NOTE_H / 2 } : middle();",
  },
  {
    file: CANVAS,
    from: '    const at = middle();\n    for (const [i,path] of addFiles.paths.entries())',
    to: '    const wide = addFiles.paths.length * (FILE_W + 24) - 24; const free = videoHere() ? null : clearNear(middle(), wide, CARD_H); const at = free ? { x: free.x + FILE_W / 2, y: free.y + CARD_H / 2 } : middle();\n    for (const [i,path] of addFiles.paths.entries())',
  },
  {
    file: CANVAS,
    from: 'onClose={() => setModal(null)} onPick={(item) => { placeMaterial(modal, item); setModal(null); }} />',
    to: 'onClose={() => { storyChose(null); setModal(null); }} onPick={(item) => { if (!storyChose(item, t(`plugin.canvas.canvas.${modal}.names.${item.id}`))) placeMaterial(modal, item); setModal(null); }} />',
  }, // a style for the story's people, a move for a picture of a scene
  {
    file: CANVAS,
    from: '          minZoom={0.1}\n          maxZoom={4}',
    to: '          minZoom={videoHere() ? 0.1 : 0.02}\n          maxZoom={4}',
  },
  {
    file: `${UI}shell/workbenches.tsx`,
    from: '    const head = drawnBy(p.workbench, plugins);\n    if (!drawsHere(head)',
    to: "    const head = drawnBy(p.workbench, plugins);\n    if (head === 'canvas') { boardAt(elementTag(p.element)); return []; }\n    if (!drawsHere(head)",
  },
  // in a browser nobody tells a path: files are sent by the page and a folder is looked for in their own window (../web/ipc.js)
  {
    file: `${SHELL}bridge.ts`,
    from: '  folders: { pick: native.pickFolder, pickFiles: native.pickFiles, pathOf: native.pathForFile },',
    to: '  ...(native.pickFolder ? { folders: { pick: native.pickFolder, pickFiles: native.pickFiles, pathOf: native.pathForFile } } : {}),',
  },
  // "New project" is a new story (doors.ts): their page of projects with the cursor in our box, from the shelf, the sidebar and ⌘K; so is "New chat" where no project is open
  { file: `${UI}shell/top-bar.tsx`, first: `import { begin, useNext } from '${OURS_UI}doors.ts';` },
  ...['ProjectsLibrary', 'DesktopNavigation'].map((name) => ({
    file: `${UI}components/${name}.tsx`,
    first: `import { begin } from '${OURS_UI}doors.ts';`,
  })),
  {
    file: `${UI}shell/top-bar.tsx`,
    from: "  const newChat = () => {\n    if (home) { visitPage('home'); return; }\n",
    to: "  useNext(() => showPage('home'), (id) => { showPage(null); openProject(id); });\n  const newProject = () => { showPage('home'); begin(); };\n  const newChat = () => {\n    if (home) return void newProject();\n",
  },
  { file: `${UI}shell/top-bar.tsx`, from: '{ dismissPreview(); setNewProjectOpen(true); }', to: '{ dismissPreview(); newProject(); }' }, // their window of four ways to begin: all four stand at our box
  { file: `${UI}shell/top-bar.tsx`, from: "onNewProject={() => visitPage('home')}", to: 'onNewProject={newProject}' },
  {
    file: `${UI}shell/top-bar.tsx`,
    from: '    if (!frame.inChat) setChatStart(windowProject);\n',
    to: '    if (!frame.inChat && videoHere()) setChatStart(windowProject);\n',
  }, // a new conversation begins beside the story, as every other: theirs filled the window and put the story away
  // beside the Studio OpenFilm has a second way of working, Chat: it is there for a video (video.ts); a story has the Studio alone
  { file: `${UI}lib/app-mode.ts`, first: `import { twoWays, useTwoWays } from '${OURS_UI}video.ts';` },
  {
    file: `${UI}lib/app-mode.ts`,
    from: 'export function useAppMode(): { mode: AppMode; both: boolean } {\n',
    to: 'export function useAppMode(): { mode: AppMode; both: boolean } {\n  useTwoWays();\n',
  },
  {
    file: `${UI}lib/app-mode.ts`,
    from: 'Boolean(studioHost?.conversations) && !ownWindow();',
    to: 'Boolean(studioHost?.conversations) && !ownWindow() && twoWays();',
  },
  { file: `${UI}lib/app-mode.ts`, from: "(usedBefore ? 'studio' : 'chat')", to: "'chat'" }, // a video is begun with the film and the conversation alone
  // it only leaves the bar and is among one's projects as before: it says so, for it sounded like deleting
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    first: `import { by as inTongue } from '${OURS_UI}tongue.ts'; import { online } from '${OURS_UI}online.ts';`,
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: "label: t('desktopNavigation.removeProject'),",
    to: "label: inTongue({ zh: '从侧栏移除', en: 'Remove from sidebar', ja: 'サイドバーから外す', ko: '사이드바에서 제거', es: 'Quitar de la barra lateral' }),",
  },
  { file: `${UI}components/DesktopNavigation.tsx`, from: '    <AppModeSwitch />\n', to: '' }, // the two stand over the video itself
  { file: `${UI}shell/top-bar.tsx`, first: "import { AppModeSwitch } from '@/components/AppModeSwitch';" },
  {
    file: `${UI}shell/top-bar.tsx`,
    from: '        {inChat && title && <span data-chat-project',
    to: '        <span data-two-ways="" className="contents"><AppModeSwitch /></span>\n        {inChat && title && <span data-chat-project',
  }, // its size there: look.css
  // the home is that page of theirs with a way more, and the first: an interactive series (ways.ts, FirstPage.tsx). Over the question the films run, under the cards lie one's own projects
  {
    file: `${UI}components/chat-home/ChatHome.tsx`,
    first:
      "import { videoOn } from '../../../../../../../pominis/page/video.ts'; import { theWays, useBox } from '../../../../../../../pominis/page/ways.ts'; import { FirstPage } from '../../../../../../../pominis/page/FirstPage.tsx'; import { Reel } from '../../../../../../../pominis/page/home/Films.tsx'; import { Mine } from '../../../../../../../pominis/page/home/Mine.tsx';",
  },
  { file: `${UI}components/chat-home/ChatHome.tsx`, from: 'React.useState(createHomeMode);', to: 'React.useState(theWays);' },
  { file: `${UI}components/chat-home/ChatHome.tsx`, from: "import { createHomeMode } from './home-mode';\n", to: '' },
  {
    file: `${UI}components/chat-home/ChatHome.tsx`,
    from: '  kept = { draft, files, using, picked };\n\n',
    to: "  kept = { draft, files, using, picked };\n  useBox('chat', draft.text, (words) => control.current?.say(words));\n\n",
  },
  {
    file: `${UI}components/chat-home/ChatHome.tsx`,
    from: '              <HomeTop top=',
    to: '              <Reel />\n              <HomeTop top=',
  },
  {
    file: `${UI}components/chat-home/ChatHome.tsx`,
    from: ' canvas={<CanvasStart busy={making} onCreate={blank} />}\n',
    to: ' canvas={<CanvasStart busy={making} onCreate={blank} />}\n              story={<FirstPage look={{ box: `${styles.say} ${home.sheets}`, cards: home.sheets, ...sheets }} open={onOpenProject} />}\n',
  },
  // the gallery of the first page has the works of a community, its events, articles and makers: without one it is five empty places
  ...(BRAND.community
    ? []
    : [
        {
          file: `${UI}components/chat-home/ChatHome.tsx`,
          from: "PARTS.filter((part) => (part === 'activities' ? told :",
          to: "PARTS.filter((part) => part !== 'ideas' && (part === 'activities' ? told :",
        },
      ]),
  {
    file: `${UI}components/chat-home/ChatHome.tsx`,
    from: "            {shown('ideas') && <Inspiration key={scope} />}",
    to: "            <Mine open={onOpenProject} />\n            {there.includes('ideas') && shown('ideas') && <Inspiration key={scope} />}",
  },
  {
    file: `${UI}components/chat-home/home-mode.ts`,
    from: "MODES = ['chat', 'canvas'] as const",
    to: "MODES = ['story', 'chat', 'canvas'] as const",
  },
  { file: `${UI}components/chat-home/home-mode.ts`, from: "let now: Mode = 'chat';", to: "let now: Mode = 'story';" },
  {
    file: `${UI}components/chat-home/HomeStage.tsx`,
    first: "import { besideWay, goWay, wayWord } from '../../../../../../../pominis/page/ways.ts';",
  },
  { file: `${UI}components/chat-home/HomeStage.tsx`, from: 'onClick={() => mode.set(id)}', to: 'onClick={() => goWay(id)}' },
  {
    file: `${UI}components/chat-home/HomeStage.tsx`,
    from: "const next = event.key === 'Home' ? 'chat' : event.key === 'End' ? 'canvas' : id === 'chat' ? 'canvas' : 'chat';\n            mode.set(next);",
    to: 'const next = besideWay(id, event.key);\n            goWay(next);',
  },
  {
    file: `${UI}components/chat-home/HomeStage.tsx`,
    from: "{t(id === 'chat' ? 'homePage.chat' : 'homePage.canvas')}",
    to: '{wayWord(id)}',
  },
  {
    file: `${UI}components/chat-home/HomeStage.tsx`,
    from: 'export function Stage({ mode, group, chat, canvas, sheets, children }: { mode: HomeMode; group: string; chat: React.ReactNode;',
    to: 'export function Stage({ mode, group, story, chat, canvas, sheets, children }: { mode: HomeMode; group: string; story: React.ReactNode; chat: React.ReactNode;',
  },
  {
    file: `${UI}components/chat-home/HomeStage.tsx`,
    from: "      <div className={styles.writing} {...panel('chat')}>{chat}</div>\n",
    to: '      <div className={styles.writing} data-way="story" {...panel(\'story\')}>{story}</div>\n      <div className={styles.writing} data-way="chat" {...panel(\'chat\')}>{chat}</div>\n',
  },
  {
    file: `${UI}components/chat-home/ChatHome.module.css`,
    from: 'width: min(320px, 68cqw); height: 40px;',
    to: 'width: min(456px, 90cqw); height: 40px;',
  },
  // three ways are wider than two: in a narrow window they stood before the branch with the lanterns
  {
    file: `${UI}components/chat-home/ChatHome.module.css`,
    from: '@container chat-home (max-width: 640px) {\n  .hero h1',
    to: '@container chat-home (max-width: 1000px) {\n  .modes { width: min(360px, 90cqw); }\n  .modes button { font-size: 12px; }\n}\n@container chat-home (max-width: 640px) {\n  .hero h1',
  },
  {
    file: `${UI}components/chat-home/NewYear.module.css`,
    from: '\n.scene { position: absolute;',
    to: '\n@container chat-home (max-width: 920px) { .track { display: none; } }\n.scene { position: absolute;',
  },
  {
    file: `${UI}components/chat-home/ChatHome.module.css`,
    from: 'inset: 2px auto 2px 2px; width: calc(50% - 2px);',
    to: 'inset: 2px auto 2px 2px; width: calc((100% - 4px) / 3);',
  },
  {
    file: `${UI}components/chat-home/ChatHome.module.css`,
    from: ".modes[data-mode='canvas']::before { transform: translateX(100%); }",
    to: ".modes[data-mode='chat']::before { transform: translateX(100%); }\n.modes[data-mode='canvas']::before { transform: translateX(200%); }",
  },
  { file: `${UI}components/chat-home/HomeTop.tsx`, first: "import { useQuestion } from '../../../../../../../pominis/page/ways.ts';" },
  {
    file: `${UI}components/chat-home/HomeTop.tsx`,
    from: '  /* the page is named for who does not see it',
    to: "  const question = useQuestion(t('chatHome.title'));\n  /* the page is named for who does not see it",
  },
  { file: `${UI}components/chat-home/HomeTop.tsx`, from: "|| t('chatHome.title')}</h1>", to: '|| question}</h1>' },
  { file: `${UI}components/chat-home/ChatHome.tsx`, from: "import { startOn } from '@/lib/workbench-start';\n", to: '' },
  {
    file: `${UI}components/chat-home/ChatHome.tsx`,
    from: 'startOn(project.id, workbench, template);',
    to: 'videoOn(project.id, workbench, template);',
  },
  { file: 'plugins/canvas/src/components/chrome.tsx', first: "import { emptyWord } from '../../../../pominis/page/video.ts';" },
  {
    file: 'plugins/canvas/src/components/chrome.tsx',
    from: "<span>{t('plugin.canvas.canvas.empty.after')}</span>",
    to: "<span>{emptyWord(t('plugin.canvas.canvas.empty.after'))}</span>",
  },
  // what is begun here with a sentence is a video, and says so itself before its assistant hears the sentence
  { file: `${UI}lib/scene-begin.ts`, first: `import { videoOn } from '${OURS_UI}video.ts';` },
  {
    file: `${UI}lib/scene-begin.ts`,
    from: '  const refs = [\n    ...(inline ?? []),\n',
    to: "  await videoOn(made.project.id, 'cut');\n  const refs = [\n    ...(inline ?? []),\n",
  },
  // OpenFilm's round for somebody new: of its three pages the one with its two ways of working, Chat and Studio, when a video is chosen for the first time (video.ts; the name and which AI have
  // their answers here), in the window as it is; and its list of first steps, which it gives to nobody new any more, in our words and for a series as well (home/Steps.tsx)
  { file: `${UI}lib/first-time-steps.ts`, from: '...NEVER, step: STEPS[0] }', to: '...NEVER, done: [] }' },
  {
    file: `${UI}lib/first-time-steps.ts`,
    from: "DEEDS = ['put', 'make', 'ring', 'save'] as const",
    to: "DEEDS = ['put', 'make', 'see', 'ring', 'save'] as const",
  },
  {
    file: `${UI}components/first/Scene.tsx`,
    from: "<Back onClick={back} /><Next onClick={finish}>{t('firstTime.enter')}</Next>",
    to: "<Next onClick={finish}>{t('firstTime.begin')}</Next>",
  },
  // asked on the home, before the first video is there: it has both ways then (video.ts `twoWays`)
  { file: `${UI}components/first/Scene.tsx`, from: "    if (step === 'way' && !both) firstTime.end();\n", to: '' },
  {
    file: `${UI}components/first/Scene.tsx`,
    from: "else if (step === 'way') previous();",
    to: "else if (step === 'way') firstTime.end();",
  },
  { file: `${UI}components/first/First.tsx`, from: 'studioHost?.firstTime?.window?.(on, scene.current)', to: 'undefined' },
  { file: `${UI}components/first/First.tsx`, first: "import { useSteps } from '../../../../../../../pominis/page/home/Steps.tsx';" },
  { file: `${UI}components/first/First.tsx`, from: '  useDeeds(now, projectId);\n', to: '  useDeeds(now, projectId);\n  useSteps();\n' },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: '    <StartList projectId={projectId} />\n',
    to: '    <Steps projectId={projectId} />\n',
  },
  { file: `${UI}components/DesktopNavigation.tsx`, from: "import { StartList } from './first/StartList';\n", to: '' },
  // nobody's reduced prices but ours
  {
    file: `${UI}lib/home-cards.ts`,
    from: 'const ours = OFFERS[key], ends',
    to: 'const ours = (null as unknown as typeof OFFERS | null)?.[key], ends',
  },
  // "New project" on their page of projects is a new story, too; what goes into a folder there, or opens on an editor, is made as theirs is
  {
    file: `${UI}components/ProjectsLibrary.tsx`,
    from: '  async function newProject(folderId: string | null, workbench?: string) {\n',
    to: '  async function newProject(folderId: string | null, workbench?: string) {\n    if (!folderId && !workbench && begin()) return sideHistory.open({ page: "home" });\n',
  },
  // and what opens on an editor there is a video: with the tabs of a story its assistant took the first sentence for the idea of one
  { file: `${UI}components/ProjectsLibrary.tsx`, first: `import { videoOn } from '${OURS_UI}video.ts';` },
  {
    file: `${UI}components/ProjectsLibrary.tsx`,
    from: 'if (workbench) startOn(project.id, workbench);',
    to: 'if (workbench) void videoOn(project.id, workbench);',
  },
  { file: `${UI}components/ProjectsLibrary.tsx`, from: "import { startOn } from '@/lib/workbench-start';\n", to: '' },
  // so is what begins with a film template of the library
  { file: `${UI}components/library-page/begin.ts`, first: `import { videoOn } from '../${OURS_UI}video.ts';` },
  {
    file: `${UI}components/library-page/begin.ts`,
    from: '    clearPicked();\n    void readFilms();\n    openProject(project.id);\n',
    to: "    clearPicked();\n    void readFilms();\n    void videoOn(project.id, 'cut');\n    openProject(project.id);\n",
  },
  // the project's files in their library say where the story uses them (Material.tsx)
  {
    file: `${UI}shell/library.tsx`,
    from: "import { MediaPool, type ImportProgress } from '@/components/MediaPool';",
    to: `import { MediaPool as TheirPool, type ImportProgress } from '@/components/MediaPool'; import { inStory } from '${OURS_UI}Material.tsx'; const MediaPool = inStory(TheirPool);`,
  },
  // and are called by their place there, which is no name to be changed
  {
    file: `${UI}components/MediaPool.tsx`,
    from: "...(file.kind === 'mg' && !file.bundle ? [] : [{ id: 'rename'",
    to: "...((file.kind === 'mg' && !file.bundle) || (file as { called?: boolean }).called ? [] : [{ id: 'rename'",
  },
  // the versions, opened by who needs them: a story file that cannot be read (plugins/story, StoryPage.tsx)
  {
    file: `${UI}shell/history.tsx`,
    from: '  const button = available ? <ProjectHistoryButton',
    to: "  React.useEffect(() => { const show = (event: Event) => { if (available && (event as CustomEvent<string>).detail === projectId) { void settleWorkbenches(); setOpen(true); } }; window.addEventListener('pominis:versions', show); return () => window.removeEventListener('pominis:versions', show); }, [available, projectId]);\n  const button = available ? <ProjectHistoryButton",
  },
  // the story's name in place of the sidebar's sign
  {
    file: `${UI}shell/top-bar.tsx`,
    from: '<span className={tabStyles.cornerIcon} aria-hidden />',
    to: "<Name project={windowProject} name={(frame as { title?: string }).title ?? ''} open={docked} />",
  },
  // beside the open bar: one row over it, our sign and name and what folds it (home/Bar.tsx `House`, bar.css); the steps back and on stand right of the bar, as they do right of the folded one
  {
    file: `${UI}shell/top-bar.tsx`,
    from: 'data-docked={docked || undefined}>\n    <div aria-hidden className={tabStyles.windowInset} />',
    to: 'data-docked={docked || undefined} data-corner="" style={docked ? { width: workspaceLeft } : undefined}>\n    <div aria-hidden className={tabStyles.windowInset} />{docked && <House />}',
  },
  {
    file: `${UI}shell/top-bar.tsx`,
    from: 'const stepsPlace = docked ? { left: `max(calc(var(--corner-inset) + 28px), ${workspaceLeft - DOCKED_STEPS_INSET}px)` } : undefined;',
    to: 'const stepsPlace = docked ? { left: workspaceLeft + 8 } : undefined;',
  },
  // export belongs to a film: on Story, Play and their canvas there is none (that they have no menu of panels say their manifests, `fixedLayout`); every other editor has its own buttons
  {
    file: `${UI}shell/top-bar.tsx`,
    from: ' : whole != null ? bars.get(whole)?.tools : bar?.tools;',
    to: " : whole != null ? bars.get(whole)?.tools : nowShown === 'story' || nowShown === 'play' ? null : bar?.tools;",
  },
  // over a video's canvas there is no wheel, as in OpenFilm: it is their canvas's place, which has no settings, and no story's
  {
    file: `${UI}shell/top-bar.tsx`,
    from: 'const shownPlugin = benchPlugins.find((p) => p.workbench === nowShown);',
    to: "const shownPlugin = benchPlugins.find((p) => p.workbench === (nowShown === 'story' && videoHere() ? 'canvas' : nowShown));",
  },
  // the one thing to decide now about the story's pictures, with its price: above the message box (plugins/story/src/making.tsx fills it)
  {
    file: `${CHAT}App.tsx`,
    from: 'const editComposerCard = (\n    <div className="flex flex-col gap-1">\n',
    to: 'const editComposerCard = (\n    <div className="flex flex-col gap-1">\n      <div data-pominis-next="" />\n',
  },
  // their chat reads its bridge when it asks something and not once at its beginning: the first page has the chat's box, too (home/Idea.tsx), and so its files are read before the bridge stands
  {
    file: `${CHAT}app-bridge.ts`,
    from: 'export const app = (window as unknown as { openfilmDesktop: AppBridge }).openfilmDesktop;',
    to: 'export const app = new Proxy({} as AppBridge, { get: (_, name) => (window as unknown as { openfilmDesktop: AppBridge }).openfilmDesktop[name as keyof AppBridge] });',
  },
  // the window of the library from the message box inside a project: a row at the end of their "@" menu, with a sign of its own (home/InChat.tsx)
  {
    file: `${CHAT}components/prompt-editor/MentionMenuPlugin.tsx`,
    from: "    const Icon = item.icon === 'folder' ? Folder",
    to: "    const { sign } = item as { sign?: typeof Folder };\n    const Icon = sign ? sign : item.icon === 'folder' ? Folder",
  },
  { file: `${CHAT}App.tsx`, first: `import { useLibrary } from '${OURS_CHAT}home/InChat.tsx';` },
  {
    file: `${CHAT}App.tsx`,
    from: '  const composerRef = React.useRef<PromptEditorHandle>(null);\n',
    to: '  const composerRef = React.useRef<PromptEditorHandle>(null);\n  const library = useLibrary(project.id, composerRef, (files) => setFileRefs((list) => [...list, ...files.filter((file) => !list.some((one) => one.id === file.id))]));\n',
  },
  {
    file: `${CHAT}App.tsx`,
    from: 'mentions={{ providers: mentionProviders, label',
    to: 'mentions={{ providers: [...mentionProviders, library.row], label',
  },
  // one button for every model, the assistant's own among them (plugins/story/src/models.tsx)
  {
    file: `${CHAT}App.tsx`,
    from: "import { ModelPopover } from '@/components/ModelPopover';",
    to: `import { ModelPopover as TheirModels } from '@/components/ModelPopover'; import { besideAll } from '${OURS_CHAT}Writing.tsx'; const ModelPopover = besideAll(TheirModels);`,
  },
  // "Undo" under an answer that has changed the story: the question says what goes and what stays, a story that goes whole is saved first, and the board's ⌘Z leads to the same question (back.tsx)
  {
    file: `${CHAT}App.tsx`,
    first: `import { closedWords, inWords, lateChanges, stayed, storyFirst, useAsked, useWayBack } from '${OURS_CHAT}back.tsx';`,
  },
  {
    file: `${CHAT}App.tsx`,
    from: ": modelConnection || oldConnectionError ? t('composer.modelConnection') : turnError}",
    to: ": modelConnection || oldConnectionError ? t('composer.modelConnection') : closedWords(turnError)}",
  },
  // a turn taken up again after the page was loaded anew has what it changed, and its way back, as every other
  {
    file: `${CHAT}App.tsx`,
    from: '}).finally(() => { r.ack(); bump(); afterStop(r.meta.turnId); });',
    to: '}).finally(() => { r.ack(); bump(); afterStop(r.meta.turnId); void lateChanges(app.chat, project.path, r.meta.turnId).then((more) => { if (more) setTurns((list) => list.map((item) => (item.id === r.meta.turnId ? { ...item, ...more } : item))); }); });',
  },
  {
    file: `${CHAT}App.tsx`,
    from: '  React.useEffect(() => { if (active) setUndoAsk(null); }, [active]);\n',
    to: '  React.useEffect(() => { if (active) setUndoAsk(null); }, [active]);\n  const asked = useAsked(project.id, undoAsk?.assetId ?? null);\n  useWayBack(project.id, opLog.at(-1), onUndo);\n',
  },
  {
    file: `${CHAT}App.tsx`,
    from: '    const done = await app.chat.undo?.(project.path, entry.assetId)',
    to: '    const stands = await storyFirst(project.id, entry.assetId);\n    if (!stands) { if (shownSession.current === sessionId) setFollowUpError(stayed()); return; }\n    const done = await app.chat.undo?.(project.path, entry.assetId)',
  },
  {
    file: `${CHAT}App.tsx`,
    from: 'const kept = done.kept ?? [];',
    to: 'const kept = inWords([...stands, ...(done.kept ?? [])]);',
  },
  { file: `${CHAT}App.tsx`, from: "{t('undo.description')}", to: "{asked.words ?? t('undo.description')}" },
  { file: `${CHAT}App.tsx`, from: "{t('undo.cancel')}", to: "{asked.stays ? asked.close : t('undo.cancel')}" },
  {
    file: `${CHAT}App.tsx`,
    from: '<CardButton weight="danger" onClick={() => { const entry = undoAsk; setUndoAsk(null); void undoNow.current(entry); }}>{t(\'undo.confirm\')}</CardButton>',
    to: '{asked.stays ? null : <CardButton key={String(asked.ready)} autoFocus={asked.ready} disabled={!asked.ready} weight="danger" onClick={() => { const entry = undoAsk; setUndoAsk(null); void undoNow.current(entry); }}>{t(\'undo.confirm\')}</CardButton>}',
  },
  // what is chosen in the story is named in the message box, and the message is about it
  { file: `${CHAT}App.tsx`, first: `import { ChosenChip, Said, chosenHint, useChosen, withChosen } from '${OURS_CHAT}Chosen.tsx';` },
  {
    file: `${CHAT}App.tsx`,
    from: '  const onComposerChange = React.useCallback((state: PromptEditorState) => {',
    to: '  const chosen = useChosen<Reference>(project.id, followUpRefs);\n  const onComposerChange = React.useCallback((state: PromptEditorState) => {',
  },
  // (every message goes through here: from the box, at once or into the line of those that wait, and a comment on a passage of an answer). What is chosen is written into it now, and stays with it
  // while it waits; taken back out of the line it stands in the box as something pointed at
  {
    file: `${CHAT}App.tsx`,
    from: '  function submitWithQuotes(quoteDraftItems: readonly ChatQuoteDraftItem[], queue = false, freeOnly = false): boolean {\n',
    to: '  function submitWithQuotes(quoteDraftItems: readonly ChatQuoteDraftItem[], queue = false, freeOnly = false): boolean {\n    const said = latestDraft.current.trim() || toChatQuoteItems(quoteDraftItems).length;\n    const given = said ? withChosen(chosen, latestDraft.current, followUpRefs, studioRefs, (ref) => refPill(undefined, ref), promptReferenceToken) : { text: latestDraft.current, pills: followUpRefs, refs: studioRefs };\n    return sendWithQuotes(quoteDraftItems, queue, freeOnly, given.text, given.pills, given.refs);\n  }\n  function sendWithQuotes(quoteDraftItems: readonly ChatQuoteDraftItem[], queue: boolean, freeOnly: boolean, draftText: string, followUpRefs: PromptReference[], studioRefs: Map<string, Reference>): boolean {\n',
  },
  { file: `${CHAT}App.tsx`, from: '    const draftText = latestDraft.current;\n', to: '' },
  {
    file: `${CHAT}App.tsx`,
    from: 'draft: { ...composing, text: draftText,',
    to: 'draft: { ...composing, text: draftText, references: followUpRefs, studio: studioRefs,',
  },
  {
    file: `${CHAT}App.tsx`,
    from: '        <HeldAttachments files={heldFiles}',
    to: '        <ChosenChip chosen={chosen} />\n        <HeldAttachments files={heldFiles}',
  },
  {
    file: `${CHAT}App.tsx`,
    from: ": t(blank ? 'project.composerPlaceholderBlank' : 'project.composerPlaceholder'))",
    to: ": chosenHint(chosen) ?? t(blank ? 'project.composerPlaceholderBlank' : 'project.composerPlaceholder'))",
  },
  // and what a message points at has its name there, not the way to it: in the line of those that wait, and in a conversation, where it was said while the assistant worked
  {
    file: `${CHAT}App.tsx`,
    from: 'title={item.text}>{item.text}</span>',
    to: "title={plainly(item.text ?? '')}><Said text={item.text ?? ''} /></span>",
  },
  { file: `${CHAT}App.tsx`, first: `import { plainly } from '${OURS_CHAT}steps.ts';` },
  // a step of ours that did not succeed keeps its name: theirs calls every such one "Tool"
  {
    file: `${CHAT}components/AgentActivityRow.tsx`,
    from: ': actCopyKey(stepLabel(item), item.pending);',
    to: ": item.outcome === 'failed' && item.label?.startsWith('act.story.') ? actCopyKey(item.label, true) : actCopyKey(stepLabel(item), item.pending);",
  },
  {
    file: `${CHAT}components/AgentActivityRow.tsx`,
    first: "import { Said } from '../../../../../pominis/page/Chosen.tsx'; import { plainly } from '../../../../../pominis/page/steps.ts';",
  },
  {
    file: `${CHAT}components/AgentActivityRow.tsx`,
    from: "    const text = item.text ?? '';\n    return (\n      <div className=\"group/input",
    to: "    const text = plainly(item.text ?? '');\n    return (\n      <div className=\"group/input",
  },
  {
    file: `${CHAT}components/AgentActivityRow.tsx`,
    from: 'leading-[1.65] text-[var(--text)]">{text}</p>',
    to: "leading-[1.65] text-[var(--text)]\"><Said text={item.text ?? ''} /></p>",
  },
  {
    file: `${CHAT}components/ProjectStarters.tsx`,
    first: "import { useBeside } from '../../../../../pominis/page/Chosen.tsx';",
  },
  {
    file: `${CHAT}components/ProjectStarters.tsx`,
    from: '  const cards = [\n',
    to: '  const beside = useBeside();\n  const cards = [\n',
  },
  {
    file: `${CHAT}components/ProjectStarters.tsx`,
    from: "{t('starter.title')}",
    to: "{beside?.title ?? t('starter.title')}",
  },
  {
    file: `${CHAT}components/ProjectStarters.tsx`,
    from: "{t('starter.subtitle')}",
    to: "{beside?.how ?? t('starter.subtitle')}",
  },
  // a version says what has changed in words, not by the names of our files (files.ts)
  ...['ProjectHistoryControls', 'ProjectHistoryParts'].map((name) => ({
    file: `${UI}components/${name}.tsx`,
    first: `import { plainFile } from '${OURS_UI}files.ts';`,
  })),
  {
    file: `${UI}components/ProjectHistoryParts.tsx`,
    from: '  const name = file.path.slice(slash + 1),\n    dir = file.path.slice(0, Math.max(0, slash));',
    to: "  const plain = plainFile(file.path);\n  const name = plain ?? file.path.slice(slash + 1),\n    dir = plain ? '' : file.path.slice(0, Math.max(0, slash));",
  },
  {
    file: `${UI}components/ProjectHistoryControls.tsx`,
    from: "t(key).replace('{files}', () => named(list))",
    to: "t(key).replace('{files}', () => named(list.map((one) => plainFile(one) ?? one)))",
  },
  // a card says its price in the arrow that makes it, comes into view whole, and is typed into at once; what would be made without a press on an arrow is laid with its price (cards.tsx)
  { file: CANVAS, first: "import { settle, waits, wholeView } from '../../../../pominis/page/cards.tsx';" },
  {
    file: CANVAS,
    from: '  const makeNow = (id: string): Promise<boolean> => {',
    to: `  const runOf = (id: string) => {
    const doc = docNow();
    const node = doc.nodes.find((n) => n.id === id);
    if (!node?.make || node.preset === 'cutout') return null;
    const inputs = inputsOf(doc, id, mediaOf);
    const choice = choiceOf(providers, node.make, node.via, node.model);
    const pick = node.via ? pickFor(providers, node.make, node.via, node.model) : choice ? { via: choice.via, ...(choice.model ? { model: choice.model } : {}) } : {};
    return { ...makeRequest(askedNow(node as MakingNode, inputs), inputs, '', choice?.spec), ...pick, count: node.opts?.count ?? 1 };
  };
  const makeNow = (id: string): Promise<boolean> => {`,
  },
  {
    file: CANVAS,
    from: '      const mid = node.left + node.width / 2;\n      const left = composerOnly',
    to: "      const own = composerOnly ? undefined : rootRef.current?.querySelector(`${toolbar} [data-canvas-composer]`)?.getBoundingClientRect();\n      if (!videoHere() && (own || (!composerOnly && type === 'make'))) { const next = wholeView(box, node, own ? { w: own.width, h: own.height } : { w: Math.min(680, box.width * 0.88), h: 210 }, flow.getViewport()); if (next) void flow.setViewport(next, { duration: 220 }); return; }\n      const mid = node.left + node.width / 2;\n      const left = composerOnly",
  },
  {
    file: CANVAS,
    from: '    if (!wireDrop) requestAnimationFrame(() => requestAnimationFrame(() => {\n      const box = rootRef.current?.getBoundingClientRect();',
    to: "    if (!videoHere() && (node.type === 'make' || node.type === 'note')) settle({ board: () => rootRef.current, id: node.id, show: () => void flow.fitView({ nodes: [{ id: node.id }], padding: 0.4, minZoom: flow.getZoom(), maxZoom: flow.getZoom(), duration: 0 }), keep: () => keepShown(node.id) });\n    else if (!wireDrop) requestAnimationFrame(() => requestAnimationFrame(() => {\n      const box = rootRef.current?.getBoundingClientRect();",
  },
  {
    file: CANVAS,
    from: '{ void flow.fitView({ nodes: [{ id: group }], padding: 0.15, maxZoom: 1, duration: 300 }); void makeAll(group); }));',
    to: '{ void flow.fitView({ nodes: [{ id: group }], padding: 0.15, maxZoom: 1, duration: 300 }); if (!docNow().nodes.some((n) => n.parent === group && n.make && waits(n.id))) void makeAll(group); }));',
  },
  {
    file: CANVAS,
    from: '{ void flow.fitView({ nodes: [{ id: group }], padding: 0.2, maxZoom: 1, duration: 300 }); void makeAll(group); }));',
    to: '{ void flow.fitView({ nodes: [{ id: group }], padding: 0.2, maxZoom: 1, duration: 300 }); if (!docNow().nodes.some((n) => n.parent === group && n.make && waits(n.id))) void makeAll(group); }));',
  },
  ...['panels', 'redraw', 'expand', 'light'].map((name) => ({
    file: `plugins/canvas/src/components/${name}.tsx`,
    first: `import { AskSum${name === 'panels' ? ', waits' : ''} } from '../../../../pominis/page/cards.tsx';`,
  })),
  // a model of films that refuses real-looking people says so before the press, and a drawn story has the one for drawings first (cards.tsx)
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    first: "import { Instead, forDrawn, needsPlan } from '../../../../pominis/page/cards.tsx';",
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: '        {error ? <div className="mt-2 select-text text-[12px] leading-snug text-red-500">{error}</div> : null}\n    </Composer>',
    to: "        {data.make === 'video' ? <Instead id={id} take={(pick) => { keepLastModel('video', pick); set(pick); }} /> : null}\n        {error ? <div className=\"mt-2 select-text text-[12px] leading-snug text-red-500\">{error}</div> : null}\n    </Composer>",
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: '<ModelMenu verb={data.make} state={board.providers ?? null} follow',
    to: '<ModelMenu verb={data.make} state={forDrawn(board.providers ?? null, id)} follow',
  },
  // the first clip of a project whose Cut was never opened: its empty film has not been drawn yet, and it was refused as one that cannot be read (theirs does the same for the library, `placePart`)
  {
    file: 'plugins/cut/src/components/ProjectView.tsx',
    from: '        void forShell.current.receiveMedia(files, show, paths.length === 1 ?',
    to: '        if (!filmRef.current) ReactDOM.flushSync(showUndrawn);\n        void forShell.current.receiveMedia(files, show, paths.length === 1 ?',
  },
  // the list of voices keeps to the room over its button, as the list of models does: in a low window its search stood outside
  {
    file: 'plugins/canvas/src/components/voices.tsx',
    from: 'flex max-h-[440px] w-[340px] flex-col p-0',
    to: 'flex max-h-[min(460px,var(--popover-max-h,460px))] w-[340px] flex-col p-0',
  },
  // the voices of a service that has those of several makers: only the ones its model speaks with
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    first: "import { heardFrom } from '../../../../pominis/money/gemini-voices.mjs';",
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: "data.make === 'tts' ? voicesOf(library, serviceOf(shownModel)) : [];",
    to: "data.make === 'tts' ? heardFrom(voicesOf(library, serviceOf(shownModel)), shownModel?.model) : [];",
  },
  { file: CANVAS, first: "import { heardFrom } from '../../../../pominis/money/gemini-voices.mjs';" },
  {
    file: CANVAS,
    from: 'defaultVoice(voicesOf(libraryVoices, serviceOf(choice)), language)?.id',
    to: 'defaultVoice(heardFrom(voicesOf(libraryVoices, serviceOf(choice)), choice?.model), language)?.id',
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: "    if (then === 'make') requestAnimationFrame(() => requestAnimationFrame(() => board.make(made)));",
    to: "    if (then === 'make') requestAnimationFrame(() => requestAnimationFrame(() => { if (!waits(made)) board.make(made); }));",
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: '      requestAnimationFrame(() => requestAnimationFrame(() => board.make(made)));\n    },',
    to: '      requestAnimationFrame(() => requestAnimationFrame(() => { if (!waits(made)) board.make(made); }));\n    },',
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: 'disabled={Boolean(blocked)} onClick={() => board.make(id)}',
    to: 'disabled={Boolean(blocked)} onClick={() => { if (!needsPlan(id)) board.make(id); }}',
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: 'className={SEND}><ArrowUp size={17} /></button>',
    to: 'className={SEND}><AskSum id={id} /><ArrowUp size={17} /></button>',
  },
  {
    file: 'plugins/canvas/src/components/panels.tsx',
    from: 'border-t-transparent" /> : <ArrowUp size={17} />}',
    to: 'border-t-transparent" /> : <><AskSum words /><ArrowUp size={17} /></>}',
  },
  {
    file: 'plugins/canvas/src/components/redraw.tsx',
    from: 'border-t-transparent" /> : <ArrowUp size={16} />}',
    to: "border-t-transparent\" /> : <><AskSum run={{ verb: 'image', args: { prompt: 'x', ref: ['x'] }, via: picked?.via, model: picked?.key.slice(picked.via.length + 1) }} /><ArrowUp size={16} /></>}",
  },
  {
    file: 'plugins/canvas/src/components/expand.tsx',
    from: 'border-t-transparent" /> : <ArrowUp size={17} />}',
    to: "border-t-transparent\" /> : <><AskSum run={{ verb: 'image', args: { prompt: 'x', ref: ['x'] }, via: picked?.via, model: picked?.key.slice(picked.via.length + 1) }} /><ArrowUp size={17} /></>}",
  },
  {
    file: 'plugins/canvas/src/components/light.tsx',
    from: '            <ArrowUp size={17} />\n',
    to: "            <AskSum run={{ verb: 'image', args: { prompt: 'x', ref: ['x'] } }} /><ArrowUp size={17} />\n",
  },
  // what a message takes at most stands beside the arrow that sends it, and the balance under the box, before the models (Sums.tsx). One that joins the work in hand, at once or in the line, goes by the sum that was said for that
  {
    file: `${CHAT}App.tsx`,
    first: `import { MessageSum, Purse } from '${OURS_CHAT}Sums.tsx'; import { Queue } from '${OURS_CHAT}Queue.tsx';`,
  },
  {
    file: `${CHAT}App.tsx`,
    from: "                <ComposerAction label={sendLabel} shortcut={stopping ? 'Esc'",
    to: '                <span className="flex items-center gap-1.5"><MessageSum project={project.id} agent={agent} on={canSend && !live && !stopping && !continuing} />\n                <ComposerAction label={sendLabel} shortcut={stopping ? \'Esc\'',
  },
  {
    file: `${CHAT}App.tsx`,
    from: ': <ArrowUp size={17} strokeWidth={2.2} />}\n                </ComposerAction>\n',
    to: ': <ArrowUp size={17} strokeWidth={2.2} />}\n                </ComposerAction></span>\n',
  },
  {
    file: `${CHAT}App.tsx`,
    from: '        <div data-composer-model="">{modelMenu}</div>',
    to: '        {library.window}\n        <Queue project={project.id} />\n        <Purse />\n        <div data-composer-model="">{modelMenu}</div>',
  },
  // the bar at the left as it stands online (home/Bar.tsx): the home, a new project, the assets, the website's films; a project with its picture, which opens it; signing in and the credits at the foot
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    first: `import { Cover, HomePlace, NewProject, Watch } from '${OURS_UI}home/Bar.tsx'; import { Steps } from '${OURS_UI}home/Steps.tsx';`,
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: "{place('projects', Folders, t('projects.sideProjects'))}",
    to: "<HomePlace className={styles.place} here={page === 'home' || page === 'community'} onHere={() => onPage('home')} /><NewProject className={styles.place} onNew={() => { onPage('home'); begin('blank'); }} />",
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: "{place('home', SquarePen, t('desktopNavigation.create'))}",
    to: '',
  },
  // their Library with its list, then the films, then their Tools (skills, connectors, plugins, voices) with theirs: a place of the bar as every other, and not above one's projects in what goes by below it
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: "onShow={() => { leaveLibraryPicker('page'); onPage('library'); }} />\n    </nav>",
    to: "onShow={() => { leaveLibraryPicker('page'); onPage('library'); }} />\n      <Watch className={styles.place} />\n      {tools}\n    </nav>",
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: '  return <section ref={panel} className={styles.panel} data-project-navigator',
    to: `  const tools = <>
    <LibraryHub page="tools" shown={currentBranch === 'tools'} listId={toolsId} open={branch === 'tools'} setOpen={open => setBranch(open ? 'tools' : null)} onShow={() => showTool('skill')} />
    <ToolsList listId={toolsId} open={branch === 'tools'} current={currentBranch === 'tools' ? kind : null} onSelect={showTool} />
  </>;
  return <section ref={panel} className={styles.panel} data-project-navigator`,
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: `      <div className={styles.toolsRow}>
        <LibraryHub page="tools" shown={currentBranch === 'tools'} listId={toolsId} open={branch === 'tools'}
          setOpen={open => setBranch(open ? 'tools' : null)} onShow={() => showTool('skill')} />
      </div>
      <ToolsList listId={toolsId} open={branch === 'tools'} current={currentBranch === 'tools' ? kind : null} onSelect={showTool} />
`,
    to: '',
  },
  { file: `${UI}components/LibraryNavigation.tsx`, first: `import { assetsSign, assetsWord } from '${OURS_UI}home/Bar.tsx';` },
  {
    file: `${UI}components/LibraryNavigation.tsx`,
    from: "const name = t(tools ? 'desktopNavigation.libToolsHead' : 'desktopNavigation.library');",
    to: "const name = tools ? t('desktopNavigation.libToolsHead') : assetsWord();",
  },
  { file: `${UI}components/LibraryNavigation.tsx`, from: '{!tools && <LibraryIcon />}', to: '{!tools && assetsSign}' },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: '  const FolderIcon = open ? FolderOpen : FolderClosed;\n',
    to: '  const FolderIcon = open ? FolderOpen : FolderClosed;\n  if (!chat) return <Cover project={id}><FolderIcon size={16} strokeWidth={1.6} aria-hidden data-navigation-disclosure={id} /></Cover>;\n',
  },
  {
    file: `${UI}components/DesktopNavigation.tsx`,
    from: 'title={path || name} onClick={event => {\n',
    to: 'title={(!online() && path) || name} onClick={event => {\n                      if (id !== projectId || page) { if (opensOnClick(event)) { leave(); if (id !== projectId) openProject(id); } return; }\n',
  }, // one press opens it; in the project one is at it shows and hides its conversations, as theirs does everywhere
  {
    file: `${UI}shell/top-bar.tsx`,
    first: `import { videoHere } from '${OURS_UI}video.ts'; import { House, Last, Rail, Search, SignIn, Top } from '${OURS_UI}home/Bar.tsx'; import { Foot } from '${OURS_UI}home/Foot.tsx'; import { Me } from '${OURS_UI}home/Me.tsx';`,
  },
  {
    file: `${UI}shell/top-bar.tsx`,
    from: 'footer={<><AppMenu sidebar onSettings={frame.setSettingsOpen} />',
    to: 'footer={<><Last onSettings={frame.setSettingsOpen} /><SignIn /><Me onSettings={frame.setSettingsOpen}><AppMenu sidebar onSettings={frame.setSettingsOpen} /></Me>',
  },
  // put away it is folded to its signs and the window keeps their place; opened there it lies over the page
  {
    file: `${UI}shell/top-bar.tsx`,
    from: 'paddingLeft: workspaceLeft || undefined,',
    to: '...(docked ? { paddingLeft: workspaceLeft || undefined } : { left: workspaceLeft }),',
  },
  {
    file: `${UI}shell/top-bar.tsx`,
    from: '    {open && <aside id={id}',
    to: `    <Foot />{!docked && workspaceLeft > 0 && <Rail page={page === 'community' ? 'home' : page} onPage={visitPage} onSearch={() => setSearching(true)} onNew={() => { showPage('home'); begin('blank'); }} onOpen={() => (windowProject ? sidebar.showPreview() : sidebar.toggle())}><Last onSettings={frame.setSettingsOpen} /><SignIn /><Me onSettings={frame.setSettingsOpen}><AppMenu sidebar onSettings={frame.setSettingsOpen} /></Me>${
      BRAND.community ? '<NotificationsButton />' : ''
    }</Rail>}\n    {open && <aside id={id}`,
  },
  {
    file: `${UI}shell/top-bar.tsx`,
    from: '      <ProjectNavigator projectId={windowProject}',
    to: '      {!docked && <Top onFold={dismissPreview} />}\n      <Search onSearch={() => setSearching(true)} />\n      <ProjectNavigator projectId={windowProject}',
  }, // the search is found with ⌘K alone in theirs
  ...['shell/desktop-home.tsx', 'shell/layout.tsx'].map((file) => ({
    file: UI + file,
    first: `import { foldedWidth } from '${OURS_UI}home/side.ts';`,
  })),
  {
    file: `${UI}shell/desktop-home.tsx`,
    from: 'dockedSidebarWidth(dragged, width) : 0;',
    to: 'dockedSidebarWidth(dragged, width) : foldedWidth(width);',
  },
  {
    file: `${UI}shell/layout.tsx`,
    from: 'dockedSidebarWidth(draggedSidebar, windowSize.width) : 0;',
    to: 'dockedSidebarWidth(draggedSidebar, windowSize.width) : foldedWidth(windowSize.width, Boolean(ownWindow()));',
  },
  // folded, unfolded, opened over the page and shut there: all of it moves (home/folds.ts)
  { file: `${UI}lib/hover-open.ts`, first: `import { folds, foldsOver } from '${OURS_UI}home/folds.ts';` },
  {
    file: `${UI}lib/hover-open.ts`,
    from: '  dockedNow = next;\n  for (const listener of [...dockedTold]) listener();',
    to: '  folds(() => {\n    dockedNow = next;\n    for (const listener of [...dockedTold]) listener();\n  });',
  },
  {
    file: `${UI}lib/hover-open.ts`,
    from: '  const [previewing, setPreviewing] = React.useState(false);',
    to: '  const [previewing, previews] = React.useState(false);\n  const setPreviewing = React.useCallback((next: boolean) => foldsOver(next, () => previews(next)), []);',
  },
  { file: `${UI}components/AppMenu.tsx`, first: `import { HowMany, called } from '${OURS_UI}home/Me.tsx';` },
  {
    file: `${UI}components/AppMenu.tsx`,
    from: "<span className={styles.sidebarName}>{name || t('settings.account.local')}</span>",
    to: "<span className={styles.sidebarName}>{called(name) || t('settings.account.local')}<HowMany /></span>",
  },
  // while an outline waits for a yes its answers stand where the tools are (bench.css)
  {
    file: 'plugins/canvas/src/components/chrome.tsx',
    from: '<div className="pointer-events-none absolute bottom-3 left-1/2 z-20',
    to: '<div data-canvas-tools="" className="pointer-events-none absolute bottom-3 left-1/2 z-20',
  },
  {
    file: 'plugins/canvas/src/components/chrome.tsx',
    from: "const CORNER = 'pointer-events-auto absolute",
    to: "const CORNER = 'pmc-corner pointer-events-auto absolute",
  },
  {
    file: 'plugins/canvas/src/components/chrome.tsx',
    from: '<div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-4 text-[16px]',
    to: '<div data-canvas-hint="" className="pointer-events-none absolute inset-0 flex items-center justify-center gap-4 text-[16px]',
  },
  // the bell is the website's
  ...(BRAND.community
    ? [
        { file: `${UI}components/Notifications.tsx`, first: `import { Sign } from '${OURS_UI}home/Sign.tsx';` },
        { file: `${UI}components/Notifications.tsx`, from: 'className={styles.bell}', to: 'className={`${styles.bell} pmb-bell`}' },
        {
          file: `${UI}components/Notifications.tsx`,
          from: '<Bell size={16} strokeWidth={1.8} aria-hidden />',
          to: '<Sign name="notifications" />',
        },
      ]
    : []), // a build without a community has no bell at all (shell/top-bar.tsx)
  // what goes to other platforms goes through a browser of OpenFilm's own: in a page of somebody's browser there is none (../web/ipc.js), and it is not offered
  {
    file: 'apps/desktop/shell/bridge.ts',
    from: '  social: {\n    bilibili:',
    to: '  social: !native.social ? undefined : {\n    bilibili:',
  },
  { file: `${UI}lib/hover-open.ts`, from: 'PROJECT_SIDEBAR_WIDTH = 224', to: 'PROJECT_SIDEBAR_WIDTH = 240' },
];
