/** Where a link to something of the community leads, in place of OpenFilm's lib/work-links.ts: a story's page on our website, whoever made it there. */
import { BRAND } from '../../../../../../pominis/brand.mjs';

const site = () => `${BRAND.site}${/^zh/.test(document.documentElement.lang) ? '/zh' : ''}`;
export function workUrl(entry: string): string {
  const [, kind, path = ''] = /^(\w+):(.*)$/.exec(entry) ?? [];
  if (kind === 'example') return `${site()}/w/${encodeURIComponent(path.split('/').at(-1)!)}`;
  if (kind === 'user') return `${site()}/w/by/@${encodeURIComponent(path)}`;
  return `${site()}/w`;
}
export const collectionUrl = (_id: string): string => `${site()}/w`;
