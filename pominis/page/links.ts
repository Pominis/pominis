/** Where the menu under the name leads, in place of OpenFilm's lib/product-links.ts: our addresses (pominis/brand.mjs). An empty one has no button. */
import { BRAND } from '../../../../../../pominis/brand.mjs';

export const PRODUCT_LINKS = { docs: BRAND.docs, github: BRAND.repository, feedback: BRAND.feedback };
export const discordChannel = (_language?: string) => ({ id: 'discord', href: BRAND.discord } as const);
/** OpenFilm's maker and their pages: we have none. */
export const CREATOR_HANDLE = '';
export const CREATOR_CHANNELS: readonly { id: 'rednote' | 'bilibili' | 'douyin' | 'instagram' | 'youtube'; href: string }[] = [];
