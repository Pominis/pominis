/**
 * The address of the story on this computer as a QR code (ISO/IEC 18004): byte mode, error correction M, versions 1 to 6, up to 106 bytes.
 * The old Studio's pominis/tools/phone-test/qr.py in JavaScript; both give the same squares for the same text.
 */
const VERSIONS = { 1: [16, 10, 1], 2: [28, 16, 1], 3: [44, 26, 1], 4: [64, 18, 2], 5: [86, 24, 2], 6: [108, 16, 4] }; // data codewords, check codewords of a block, blocks
const EXP = [];
const LOG = [];
for (let power = 0, value = 1; power < 255; power += 1) {
  EXP[power] = value;
  EXP[power + 255] = value;
  LOG[value] = power;
  value = (value << 1) ^ (value & 0x80 ? 0x11d : 0);
}
const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const bitsOf = (value, count) => value.toString(2).padStart(count, '0');
const MASKS = [
  (r, c) => (r + c) % 2,
  (r) => r % 2,
  (_r, c) => c % 3,
  (r, c) => (r + c) % 3,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2,
  (r, c) => ((r * c) % 2) + ((r * c) % 3),
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2,
];

function checks(data, count) {
  let made = [1];
  for (let power = 0; power < count; power += 1) {
    const longer = [...made, 0];
    made.forEach((one, at) => {
      longer[at + 1] ^= times(one, EXP[power]);
    });
    made = longer;
  }
  const rest = [...data, ...Array(count).fill(0)];
  data.forEach((_, at) => {
    const factor = rest[at];
    if (factor)
      made.forEach((one, offset) => {
        rest[at + offset] ^= times(one, factor);
      });
  });
  return rest.slice(data.length);
}
function codewords(data) {
  const version = Object.keys(VERSIONS)
    .map(Number)
    .find((one) => data.length <= VERSIONS[one][0] - 2);
  if (!version) throw new Error('too long for a small QR code');
  const [capacity, check, blocks] = VERSIONS[version];
  let bits = `0100${bitsOf(data.length, 8)}${[...data].map((byte) => bitsOf(byte, 8)).join('')}`;
  bits += '0'.repeat(Math.min(4, capacity * 8 - bits.length));
  bits += '0'.repeat((8 - (bits.length % 8)) % 8);
  const words = bits.match(/.{8}/g).map((byte) => Number.parseInt(byte, 2));
  for (let at = 0; words.length < capacity; at += 1) words.push(at % 2 ? 0x11 : 0xec);
  const size = capacity / blocks;
  const parts = Array.from({ length: blocks }, (_, at) => words.slice(at * size, (at + 1) * size));
  const ends = parts.map((part) => checks(part, check));
  return [
    version,
    [...Array(size).keys()]
      .flatMap((at) => parts.map((part) => part[at]))
      .concat([...Array(check).keys()].flatMap((at) => ends.map((end) => end[at]))),
  ];
}
/** What stands in every code of this size; null where data goes. */
function fixed(version) {
  const size = 17 + 4 * version;
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  for (const [top, left] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ])
    for (let r = top - 1; r < top + 8; r += 1)
      for (let c = left - 1; c < left + 8; c += 1)
        if (r >= 0 && r < size && c >= 0 && c < size)
          grid[r][c] = [0, 1, 3].includes(Math.max(Math.abs(r - top - 3), Math.abs(c - left - 3)));
  for (let at = 8; at < size - 8; at += 1) {
    grid[6][at] = at % 2 === 0;
    grid[at][6] = at % 2 === 0;
  }
  if (version > 1) {
    const middle = size - 7;
    for (let r = middle - 2; r < middle + 3; r += 1)
      for (let c = middle - 2; c < middle + 3; c += 1) grid[r][c] = Math.max(Math.abs(r - middle), Math.abs(c - middle)) !== 1;
  }
  for (let at = 0; at < 9; at += 1) {
    grid[8][at] ??= false;
    grid[at][8] ??= false;
  }
  for (let at = 0; at < 8; at += 1) {
    grid[8][size - 1 - at] = false;
    grid[size - 1 - at][8] = false;
  }
  grid[size - 8][8] = true;
  return grid;
}
function drawn(version, words, mask) {
  const grid = fixed(version);
  const empty = fixed(version);
  const size = grid.length;
  const bits = words.map((word) => bitsOf(word, 8)).join('');
  let n = 0;
  let up = true;
  for (const right of [...Array.from({ length: (size - 7) / 2 }, (_, at) => size - 1 - at * 2), 5, 3, 1]) {
    for (let step = 0; step < size; step += 1) {
      const r = up ? size - 1 - step : step;
      for (const c of [right, right - 1])
        if (empty[r][c] === null) {
          grid[r][c] = (bits[n] === '1') !== (MASKS[mask](r, c) === 0);
          n += 1;
        }
    }
    up = !up;
  }
  let rest = mask << 10;
  for (let shift = 4; shift >= 0; shift -= 1) if ((rest >> (shift + 10)) & 1) rest ^= 0x537 << shift;
  const form = ((mask << 10) | rest) ^ 0x5412;
  for (let at = 0; at < 15; at += 1) {
    const dark = Boolean((form >> at) & 1);
    grid[at < 6 ? at : at < 8 ? at + 1 : size - 15 + at][8] = dark;
    grid[8][at < 8 ? size - 1 - at : at === 8 ? 7 : 14 - at] = dark;
  }
  return grid;
}
function penalty(grid) {
  const size = grid.length;
  let score = 0;
  let dark = 0;
  for (const line of [...grid, ...grid.map((_, c) => grid.map((row) => row[c]))]) {
    let same = 1;
    for (let at = 1; at <= size; at += 1)
      if (at < size && line[at] === line[at - 1]) same += 1;
      else {
        if (same >= 5) score += same - 2;
        same = 1;
      }
    const text = line.map((cell) => (cell ? '1' : '0')).join('');
    for (let at = 0; at < size - 10; at += 1) if (['10111010000', '00001011101'].includes(text.slice(at, at + 11))) score += 40;
  }
  for (let r = 0; r < size - 1; r += 1)
    for (let c = 0; c < size - 1; c += 1)
      if (grid[r][c] === grid[r][c + 1] && grid[r][c] === grid[r + 1][c] && grid[r][c] === grid[r + 1][c + 1]) score += 3;
  for (const row of grid) for (const cell of row) dark += cell ? 1 : 0;
  return score + 10 * Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5);
}
/** The squares of the code, row by row; true is dark. Without the white edge it needs around it (4 squares). */
export function squares(text) {
  const [version, words] = codewords(Buffer.from(text, 'utf8'));
  let best = null;
  for (let mask = 0; mask < 8; mask += 1) {
    const grid = drawn(version, words, mask);
    const score = penalty(grid);
    if (!best || score < best.score) best = { score, grid };
  }
  return best.grid;
}
