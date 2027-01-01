/**
 * A size that begins with a higher plan than theirs (`spec.closedSizes` of our server's models) stands in every menu with a small lock and the name of
 * that plan, and a press on it leads to the plan. Whether it is made our server decides. Models of a key of one's own have no lock.
 */
import * as React from 'react';
import { LockKeyhole } from 'lucide-react';
import { BRAND } from '../brand.mjs';
import { online } from './online.ts';
import { by, language } from './tongue.ts';

export type Lock = { plan: string; name: string };
type Spec = { closedSizes?: Record<string, Lock> } | null | undefined;
export const sizeLock = (spec: unknown, size: string): Lock | null => (spec as Spec)?.closedSizes?.[size] ?? null;

export const getPlan = (name: string) =>
  by({
    zh: `开通 ${name}`,
    en: `Get ${name}`,
    ja: `${name} に登録`,
    ko: `${name} 시작하기`,
    es: `Obtener ${name}`,
  });
/** To the website's page with all plans: online in this very tab and back to where one was; from one's own computer in the browser. */
export function toPlan(): void {
  const zh = /^zh/.test(language()) ? '/zh' : '';
  if (online()) return location.assign(`${BRAND.site}${zh}/pricing?to=${encodeURIComponent(location.href)}`);
  window.open(`${BRAND.site}${zh}/pricing`, '_blank', 'noopener');
}

/** The small sign beside a name. */
export function PlanSign({ lock }: { lock: Lock }) {
  return (
    <span className="pm-lock" data-plan={lock.plan}>
      <LockKeyhole size={12} aria-hidden />
      {lock.name}
    </span>
  );
}
/** A size among the choices of a card. */
export const sizeName = (spec: unknown, size: string): React.ReactNode => {
  const lock = sizeLock(spec, size);
  return lock ? (
    <span className="inline-flex items-center justify-center gap-1.5">
      {size.toUpperCase()}
      <PlanSign lock={lock} />
    </span>
  ) : (
    size.toUpperCase()
  );
};
/** What a press on it does: the size is taken, or its plan is shown. */
export const sizePress = (spec: unknown, size: string, take: () => void) => () => {
  const lock = sizeLock(spec, size);
  if (lock) toPlan();
  else take();
};
