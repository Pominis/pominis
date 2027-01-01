/**
 * Online one makes with Pominis and pays in credits; a service with a key of one's own (OpenAI, ElevenLabs …) belongs to the Studio on one's own computer. What the Studio
 * says of the services is cut down to that before anything reads it (rules.mjs, at `call` in OpenFilm's lib/providers.ts), so every menu of models has ours alone and
 * none has a line to connect another. The gate takes no such key either.
 */
import { online } from './online.ts';

const OURS = 'openfilm'; // our service, by the name OpenFilm's client has for it
interface Said {
  providers: { id: string }[];
  catalog: Record<string, { key: string; ways: { via: string }[] }[]>;
  defaults: Record<string, { key: string } | { off: true } | null>;
  custom: unknown[];
}
const all = (said: unknown): said is Said => Array.isArray((said as Said | null)?.providers) && Boolean((said as Said).catalog);
export function ours<T>(said: T): T {
  if (!online() || !all(said)) return said;
  const catalog = Object.fromEntries(
    Object.entries(said.catalog).map(([kind, models]) => [
      kind,
      models.map((one) => ({ ...one, ways: one.ways.filter(({ via }) => via === OURS) })).filter(({ ways }) => ways.length),
    ]),
  );
  const defaults = Object.fromEntries(
    Object.entries(said.defaults).map(([kind, one]) => [
      kind,
      one && 'key' in one && !catalog[kind]?.some(({ key }) => key === one.key) ? null : one,
    ]),
  );
  return { ...said, providers: said.providers.filter(({ id }) => id === OURS), catalog, defaults, custom: [] };
}
