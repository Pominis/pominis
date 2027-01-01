import { SIGNS } from './signs.ts';

export type SignName = keyof typeof SIGNS;
/** Drawn open; filled where the place it stands at is the one that is shown (bar.css). */
export const Sign = ({ name, size = 24 }: { name: SignName; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" data-sign={name}>
    <path d={SIGNS[name][0]} />
    <path d={SIGNS[name][1]} />
  </svg>
);
/** Two arrows away from each other, and towards each other where what they open is open (bar.css). */
export const Arrows = () => (
  <svg viewBox="6 1.5 12 21" width={8} height={14} fill="currentColor" aria-hidden="true" className="pmb-arrows">
    {SIGNS.unfold_more[0].split(/(?<=Z)/).map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
);
