/** The sign, the name of Pominis and that of its Studio, as the website has them (its works/brand: brand.json is a copy of that file, and other letters are another file). */
import brand from './brand.json';

export const Mark = ({ size = 26 }: { size?: number }) => (
  <svg viewBox={brand.mark.box} width={size} height={size} aria-hidden="true" data-mark="">
    <path d={brand.mark.top} fill={brand.red} />
    <path d={brand.mark.foot} fill="currentColor" />
  </svg>
);
const PLAIN = { fontSize: 15, lineHeight: '26px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;
/** A drawing, in the colour of the words around it: no font is needed. It is one and a half capitals high, 27 beside a sign of 26 as on the website. */
export const Word = ({ name = 'name', size = 27 }: { name?: 'name' | 'studio'; size?: number }) => {
  const { box, d, text } = brand[name] as { box?: string; d?: string; text?: string };
  if (!d || !box)
    return text ? (
      <b data-word="" style={PLAIN}>
        {text}
      </b>
    ) : null; // a Studio of another name, which has no drawing of it (dev/rename.mjs)
  const [, , wide, high] = box.split(' ').map(Number);
  return (
    <svg viewBox={box} width={Math.round((size * wide) / high)} height={size} aria-hidden="true" data-word="">
      <path d={d} fill="currentColor" />
    </svg>
  );
};
