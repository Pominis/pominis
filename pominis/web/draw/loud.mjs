/** How loud a sound is, as everybody measures it (ITU-R BS.1770-4, EBU R 128): integrated LUFS with its two gates, and the true peak between the points. Stereo at 48 kHz, piece after piece; a sound of one side is given as the same piece twice, and counts once. */

class Biquad {
  constructor(b, a) {
    Object.assign(this, { b, a, x1: 0, x2: 0, y1: 0, y2: 0 });
  }
  step(x) {
    const { b, a } = this;
    const y = b[0] * x + b[1] * this.x1 + b[2] * this.x2 - a[0] * this.y1 - a[1] * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}
/* the K filter at 48 kHz, from the standard's table */
const shelf = () => new Biquad([1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]);
const low = () => new Biquad([1, -2, 1], [-1.99004745483398, 0.99007225036621]);
const STEP = 4800;
export class Loud {
  constructor() {
    Object.assign(this, { filters: [0, 1].map(() => [shelf(), low()]), now: 0, count: 0, hundredths: [], top: 0 });
  }
  push([l, r]) {
    const [a, b] = this.filters;
    for (let i = 0; i < l.length; i++) {
      const x = a[1].step(a[0].step(l[i]));
      const y = r === l ? 0 : b[1].step(b[0].step(r[i]));
      this.now += x * x + y * y;
      if (++this.count === STEP) {
        this.hundredths.push(this.now / STEP);
        this.now = 0;
        this.count = 0;
      }
    }
    this.peak(l);
    if (r !== l) this.peak(r, 1);
  }
  peak(x, ch = 0) {
    const tail = (this.tails ??= [new Float32Array(11), new Float32Array(11)]);
    const all = new Float32Array(11 + x.length);
    all.set(tail[ch]);
    all.set(x, 11);
    let top = this.top;
    for (let i = 11; i < all.length; i++) {
      const v = Math.abs(all[i]);
      if (v > top) top = v;
      /* no point between them can be more than about twice what stands beside it */
      if (v * 2.1 < top && Math.abs(all[i - 5]) * 2.1 < top) continue;
      for (let p = 0; p < 4; p++) {
        let sum = 0;
        for (let j = 0; j < 12; j++) sum += PHASES[p * 12 + j] * all[i - j];
        if (sum < 0) sum = -sum;
        if (sum > top) top = sum;
      }
    }
    this.top = top;
    tail[ch] = all.slice(all.length - 11);
  }
  /** { lufs, peak (dBTP), range (LU) }; -Infinity for silence. */
  said() {
    const blocks = [];
    for (let i = 3; i < this.hundredths.length; i++)
      blocks.push((this.hundredths[i] + this.hundredths[i - 1] + this.hundredths[i - 2] + this.hundredths[i - 3]) / 4);
    const lufs = (power) => -0.691 + 10 * Math.log10(power);
    const mean = (all) => all.reduce((sum, one) => sum + one, 0) / all.length;
    const heard = blocks.filter((one) => one > 0 && lufs(one) > -70);
    const peak = this.top > 0 ? 20 * Math.log10(this.top) : -Infinity;
    if (!heard.length) return { lufs: -Infinity, peak, threshold: -70, range: 0 };
    const gate = lufs(mean(heard)) - 10;
    const loud = heard.filter((one) => lufs(one) > gate);
    /* the range: three seconds at a time, a gate at -20 */
    const long = [];
    for (let i = 29; i < this.hundredths.length; i += 1) long.push(mean(this.hundredths.slice(i - 29, i + 1)));
    const felt = long.filter((one) => one > 0 && lufs(one) > -70);
    const above = felt.length
      ? felt
          .filter((one) => lufs(one) > lufs(mean(felt)) - 20)
          .map(lufs)
          .sort((a, b) => a - b)
      : [];
    const part = (k) => above[Math.min(above.length - 1, Math.round(k * (above.length - 1)))];
    return { lufs: lufs(mean(loud)), peak, threshold: gate, range: above.length ? part(0.95) - part(0.1) : 0 };
  }
}
const PHASES = [
  0.001708984375, 0.010986328125, -0.0196533203125, 0.033203125, -0.0594482421875, 0.1373291015625, 0.97216796875, -0.102294921875,
  0.047607421875, -0.026611328125, 0.014892578125, -0.00830078125, -0.0291748046875, 0.029296875, -0.0517578125, 0.089111328125,
  -0.16650390625, 0.465087890625, 0.77978515625, -0.2003173828125, 0.1015625, -0.0582275390625, 0.0330810546875, -0.0189208984375,
  -0.0189208984375, 0.0330810546875, -0.0582275390625, 0.1015625, -0.2003173828125, 0.77978515625, 0.465087890625, -0.16650390625,
  0.089111328125, -0.0517578125, 0.029296875, -0.0291748046875, -0.00830078125, 0.014892578125, -0.026611328125, 0.047607421875,
  -0.102294921875, 0.97216796875, 0.1373291015625, -0.0594482421875, 0.033203125, -0.0196533203125, 0.010986328125, 0.001708984375,
];
