/**
 * Our parts in OpenFilm's light theme. Their colours are written once, for the dark one; this makes the others from them while the page is built
 * (build.mjs): each grey goes to the place among OpenFilm's light tokens that it has among the dark ones, a tint keeps its hue. What a viewer sees
 * (the player) and what lies on a picture is the same in both.
 */
/** Dark and light, from OpenFilm's globals.css and ../../pominis/page/look.css: ground, panel, raised, a line, a sign that is off, faint, muted, text. */
const GREYS = [
  [0x0d, 0xed],
  [0x14, 0xf8],
  [0x1b, 0xff],
  [0x28, 0xff],
  [0x2e, 0xde],
  [0x44, 0xc4],
  [0x66, 0x80],
  [0x8c, 0x66],
  [0xaa, 0x52],
  [0xf6, 0x1c],
  [0xff, 0x0a],
];
const ACCENT = '#d91f45';
const two = (n) =>
  Math.round(Math.max(0, Math.min(255, n)))
    .toString(16)
    .padStart(2, '0');
const parts = (hex) => {
  const long = hex.length < 6 ? [...hex].map((one) => one + one).join('') : hex;
  return [0, 2, 4].map((at) => parseInt(long.slice(at, at + 2), 16)).concat(long.length > 6 ? parseInt(long.slice(6), 16) : 255);
};
const isGrey = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) < 14;
const isAccent = ([r, g, b]) => r > 0xf0 && g < 0x70 && b < 0x80;
export function lighter(hex, shadow = false) {
  const [r, g, b, a] = parts(hex.slice(1));
  const alpha = a === 255 ? '' : two(a);
  if (isGrey([r, g, b])) {
    const is = (r + g + b) / 3;
    if (alpha && is < 8) return `#000000${two(shadow ? a * 0.35 : a)}`; // a shadow, or a veil over a picture
    if (alpha && is > 250) return `#000000${two(a * 0.85)}`;
    const at = Math.max(
      1,
      GREYS.findIndex(([dark]) => dark >= is),
    );
    const [[d0, l0], [d1, l1]] = [GREYS[at - 1], GREYS[at]];
    return `#${two(l0 + ((l1 - l0) * (Math.max(d0, is) - d0)) / (d1 - d0)).repeat(3)}${alpha}`;
  }
  if (isAccent([r, g, b])) return ACCENT + alpha;
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const light = (most + least) / 510;
  if (light > 0.3 && light < 0.62) return hex.toLowerCase(); // a colour of its own, with white on it
  const to = light <= 0.3 ? 0.95 : 0.27;
  const spread = light <= 0.3 ? 0.05 : 0.2; // how far its signs lie apart
  const middle = (most + least) / 2;
  return `#${[r, g, b].map((one) => two(255 * (to + ((one - middle) / Math.max(1, (most - least) / 2)) * spread))).join('')}${alpha}`;
}
const HEX = /#[0-9a-f]{3,8}\b/gi;
/** Another sheet, for behind the first: the same rules as far as they name a colour, for the light theme only. */
export function light(postcss, css) {
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes/.test(rule.parent.name)) return;
    if (/\.psp-|\.pst-|\.pof-cover|data-theme/.test(rule.selector)) return rule.remove();
    const ground = [];
    rule.walkDecls(/^background/, ({ value }) => ground.push(...(value.match(HEX) ?? [])));
    const filled = ground.map((one) => parts(one.slice(1)));
    const own = filled.some(
      (one) => one[3] > 200 && !isGrey(one) && lighter(`#${one.slice(0, 3).map(two).join('')}`) === `#${one.slice(0, 3).map(two).join('')}`,
    );
    const strong = own || filled.some((one) => isAccent(one) && one[3] > 200); // white stays white on it
    if (filled.some((one) => one[3] < 255 && one[3] > 60 && Math.max(...one.slice(0, 3)) < 8)) return rule.remove(); // over a picture
    rule.walkDecls((decl) => {
      if (!decl.value.match(HEX) || (strong && decl.prop === 'color')) return decl.remove();
      decl.value = decl.value.replace(HEX, (one) => lighter(one, /shadow/.test(decl.prop)));
    });
    if (!rule.nodes.length) return rule.remove();
    rule.selectors = rule.selectors.map((one) => `:where([data-theme='light']) ${one}`);
  });
  root.walkAtRules((rule) => {
    if (/keyframes|font-face|import|layer/.test(rule.name) || (rule.nodes && !rule.nodes.length)) rule.remove();
  });
  return root.toString();
}
