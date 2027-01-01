/**
 * What stands on the page "Plugins" below the editors and the connectors, so that all there is to add is found behind one place of the bar: a row of the skills, one of
 * the material and the table of models, each with the way to its own page. Until 0.6 OpenFilm's Community began with these rows; now its first page has films alone, and
 * what one works with is in stores of its Library. The stories and who makes them are the Community's. Cards and rows are theirs (rules.mjs puts this into their page).
 */
import * as React from 'react';
import { Shelf, SHELF_MOST, ShelfCards } from '../../packages/openfilm/studio/ui/src/components/library/CommunityShelf.tsx';
import { PackCard, type AssetsHands } from '../../packages/openfilm/studio/ui/src/components/library/CommunityAssets.tsx';
import { BenchmarkOverview } from '../../packages/openfilm/studio/ui/src/components/library/ModelBenchmark.tsx';
import type { LibraryPack } from '../../packages/openfilm/studio/ui/src/lib/library.ts';
import { by } from './tongue.ts';
import { showPluginsLine } from '../../packages/openfilm/studio/ui/src/lib/plugins-window.ts';

interface Given {
  t(key: string): string;
  /** OpenFilm's grids of cards (CommunityHome.module.css). */ grids: Readonly<Record<string, string>>;
  /** Something is looked for: what has nothing of that name stands back. */ asked: boolean;
  /** Their cards, the most used first, as many as a row holds. */ skills: readonly React.ReactNode[];
  packs: readonly LibraryPack[];
  hands: AssetsHands;
}
export interface Row {
  /** Its page (OpenFilm's `line`). */ key: string;
  label: string;
  there: boolean;
  body: React.ReactNode;
}
/** The rows, for the tabs over the page and for the page itself. */
export function rowsBeside({ t, grids, asked, skills, packs, hands }: Given): Row[] {
  const cards = (key: string, label: string, grid: string | undefined, all: readonly React.ReactNode[]): Row => ({
    key,
    label,
    there: all.length > 0,
    body: <ShelfCards grid={grid ?? ''} cards={all} scroll />,
  });
  return [
    cards('skills', t('assetDrawer.tab_skills'), grids.gridRows, skills),
    cards(
      'assets',
      t('communityHome.assets'),
      grids.gridFilms,
      packs.slice(0, SHELF_MOST).map((pack) => <PackCard key={pack.id} pack={pack} hands={hands} />),
    ),
    {
      key: 'benchmark',
      label: t('communityHome.benchmark'),
      there: !asked,
      body: <BenchmarkOverview most={4} onOpen={(board) => showPluginsLine('benchmark', board)} />,
    },
  ];
}
export function Beside({ rows }: { rows: readonly Row[] }): React.JSX.Element {
  return (
    <>
      {rows
        .filter(({ there }) => there)
        .map(({ key, label, body }) => (
          <Shelf key={key} title={label} all={() => showPluginsLine(key)}>
            {body}
          </Shelf>
        ))}
    </>
  );
}
/** The way to what one has of these (OpenFilm's own pages in the Library): there it is switched on and off, changed and put away. */
export const Installed = ({ onPick }: { onPick(): void }) => (
  <button
    type="button"
    className="flex h-9 items-center rounded-[8px] border border-[color-mix(in_srgb,var(--text)_16%,transparent)] px-3.5 text-[13px] text-[var(--text)] hover:bg-[color-mix(in_srgb,var(--text)_6%,transparent)]"
    onClick={onPick}
  >
    {by({ zh: '已安装', en: 'Installed', ja: 'インストール済み', ko: '설치됨', es: 'Instalados' })}
  </button>
);
