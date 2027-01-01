/**
 * Sound at another rate and at another speed, piece after piece, without a joint: what ffmpeg does in OpenFilm's export (`aresample`, `atempo`), in plain
 * numbers, so that a long piece needs no more memory than a short one. Both take stereo pieces ([left, right]) and give what is ready.
 */

/** From one rate to another: a windowed sinc, 32 points to each side, read between 512 steps. */
export class Rate {
  constructor(from, to) {
    this.step = from / to;
    const cut = Math.min(1, to / from) * 0.955;
    const half = Math.ceil(32 / Math.min(1, to / from));
    this.half = half;
    this.fine = 512;
    const bessel = (x) => {
      let sum = 1;
      let term = 1;
      for (let k = 1; k < 40; k++) {
        term *= (x / (2 * k)) ** 2;
        sum += term;
      }
      return sum;
    };
    const beta = 10;
    const top = bessel(beta);
    this.table = new Float32Array(half * this.fine + 2);
    for (let i = 0; i < this.table.length; i++) {
      const x = i / this.fine;
      const sinc = x === 0 ? cut : Math.sin(Math.PI * x * cut) / (Math.PI * x);
      this.table[i] = x >= half ? 0 : (sinc * bessel(beta * Math.sqrt(1 - (x / half) ** 2))) / top;
    }
    this.kept = [new Float32Array(half), new Float32Array(half)]; // silence before the first
    this.at = half; // where the next point to be made stands in `kept`
  }
  push([l, r], last = false) {
    const { half, step, table, fine } = this;
    const tail = last ? half + 1 : 0;
    /* a sound of one side stays one */
    if (l.length) this.one = l === r;
    const { one: same } = this;
    const all = (same ? [l] : [l, r]).map((one, ch) => {
      const next = new Float32Array(this.kept[ch].length + one.length + tail);
      next.set(this.kept[ch]);
      next.set(one, this.kept[ch].length);
      return next;
    });
    const n = Math.max(0, Math.ceil((all[0].length - half - (last ? 1 : 0) - this.at) / step));
    const out = [new Float32Array(n), same ? null : new Float32Array(n)];
    let at = this.at;
    for (let i = 0; i < n; i++) {
      const base = Math.floor(at);
      const off = at - base;
      let a = 0;
      let b = 0;
      for (let k = 1 - half; k <= half; k++) {
        const x = Math.abs(k - off) * fine;
        const j = x | 0;
        const v = table[j] + (table[j + 1] - table[j]) * (x - j);
        a += all[0][base + k] * v;
        if (!same) b += all[1][base + k] * v;
      }
      out[0][i] = a;
      if (!same) out[1][i] = b;
      at += step;
    }
    const drop = Math.max(0, Math.floor(at) - half);
    this.kept = [0, 1].map((ch) => (all[ch] ?? all[0]).slice(drop));
    this.at = at - drop;
    return same ? [out[0], out[0]] : out;
  }
}

/** At another speed with its pitch kept: windows of the sound laid over one another where they fit best (WSOLA), as ffmpeg's `atempo` and a browser's own player do. */
export class Tempo {
  constructor(speed, rate = 48000) {
    this.speed = speed;
    this.hop = 1024 * Math.max(1, Math.round(rate / 48000));
    this.size = this.hop * 2;
    this.seek = this.hop >> 1;
    this.hann = Float32Array.from({ length: this.size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / this.size));
    this.pad = this.size;
    this.kept = [new Float32Array(this.pad), new Float32Array(this.pad)];
    this.from = -this.pad; // the place in the sound of the first point kept
    this.n = 0; // windows laid
    this.over = [new Float32Array(this.hop), new Float32Array(this.hop)];
    this.last = null; // where the window before was taken
  }
  /** How far it is from what would have followed the last window: the place where the next one fits. */
  fit(ideal) {
    const { hop, seek } = this;
    if (this.last === null) return ideal;
    const want = this.last + hop - this.from;
    const [l, r] = this.kept;
    const base = ideal - this.from;
    const like = (at, by) => {
      let sum = 0;
      let power = 1e-9;
      for (let i = 0; i < hop; i += by) {
        const x = l[at + i] + r[at + i];
        sum += x * (l[want + i] + r[want + i]);
        power += x * x;
      }
      return sum / Math.sqrt(power);
    };
    let best = 0;
    let most = -Infinity;
    const try_ = (off, by) => {
      if (base + off < 0) return;
      const v = like(base + off, by);
      if (v > most) {
        most = v;
        best = off;
      }
    };
    for (let off = -seek; off <= seek; off += 8) try_(off, 8);
    const near = best;
    most = -Infinity;
    for (let off = near - 8; off <= near + 8; off++) try_(off, 2);
    return ideal + best;
  }
  push([l, r], last = false) {
    const { hop, size, hann } = this;
    const tail = last ? size * 2 + this.seek * 2 : 0;
    this.kept = [l, r].map((one, ch) => {
      const next = new Float32Array(this.kept[ch].length + one.length + tail);
      next.set(this.kept[ch]);
      next.set(one, this.kept[ch].length);
      return next;
    });
    this.long = (this.long ?? 0) + l.length;
    const out = [[], []];
    for (;;) {
      const ideal = Math.round(this.n * hop * this.speed) - hop; // the first window begins half before the sound
      if (last && ideal > this.long) break;
      if (ideal + this.seek + size - this.from > this.kept[0].length || (this.last ?? 0) + hop + size - this.from > this.kept[0].length)
        break;
      const at = this.fit(ideal);
      const base = at - this.from;
      for (let ch = 0; ch < 2; ch++) {
        const piece = new Float32Array(hop);
        const next = new Float32Array(hop);
        for (let i = 0; i < hop; i++) {
          piece[i] = this.over[ch][i] + this.kept[ch][base + i] * hann[i];
          next[i] = this.kept[ch][base + hop + i] * hann[hop + i];
        }
        this.over[ch] = next;
        if (this.n > 0) out[ch].push(piece);
      }
      this.last = at;
      this.n += 1;
      const drop = Math.max(0, Math.min(this.last, Math.round(this.n * hop * this.speed) - hop - this.seek) - this.from - 8);
      if (drop > 1 << 16) {
        this.kept = this.kept.map((one) => one.slice(drop));
        this.from += drop;
      }
    }
    return out.map((all) => {
      const whole = new Float32Array(all.length * hop);
      all.forEach((one, i) => whole.set(one, i * hop));
      return whole;
    });
  }
}
