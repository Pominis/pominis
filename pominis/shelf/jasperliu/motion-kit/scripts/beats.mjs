#!/usr/bin/env node
/* ============================================================
   MotionKit · beats.mjs   音乐测量：BPM / 拍点 / 小节 / 落点 / 波形
   只用 ffmpeg + Node，无依赖。
   ------------------------------------------------------------
     node beats.mjs <音频> [--out beats/name.json] [--bpm 128] [--bars 4]
     node beats.mjs snap beats/name.json 12.34 18.2 --to beat|half|bar|drop
   ------------------------------------------------------------
   输出 JSON：
     { file, duration, bpm, beat, bar, offset, beats[], bars[], drop, peaks[] }
   peaks 是 0..1 的波形包络，给 MotionKit 的 mk.wave() 用。
   ============================================================ */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { homedir } from 'node:os';

const FFMPEG = ['ffmpeg', resolve(homedir(), '.local/bin/ffmpeg')].find(p => {
  try { return p === 'ffmpeg' ? true : existsSync(p); } catch { return false; }
}) || 'ffmpeg';

const argv = process.argv.slice(2);
const cmd = argv[0] === 'snap' ? 'snap' : 'analyze';
const flag = (name, def = null) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};

function readPCM(file, rate = 22050) {
  return new Promise((res, rej) => {
    const p = spawn(FFMPEG, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 's16le', '-']);
    const chunks = [];
    let err = '';
    p.stdout.on('data', d => chunks.push(d));
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => code === 0 ? res(Buffer.concat(chunks)) : rej(new Error('ffmpeg failed: ' + err.slice(0, 400))));
  });
}

const toFloats = (buf) => {
  const n = Math.floor(buf.length / 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(i * 2) / 32768;
  return out;
};

function analyze(samples, rate) {
  // 分析窗 23ms、步长 5.8ms：窗越短，拍点越准（长窗会把重音提前最多一个窗长）
  const frame = 512, hop = 128;
  const frames = Math.max(1, Math.floor((samples.length - frame) / hop));
  const energy = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let s = 0;
    const off = i * hop;
    for (let j = 0; j < frame; j++) { const v = samples[off + j] || 0; s += v * v; }
    energy[i] = Math.sqrt(s / frame);
  }
  // 对数域正向差分 = onset 强度
  const onset = new Float32Array(frames);
  for (let i = 1; i < frames; i++) {
    onset[i] = Math.max(0, Math.log(energy[i] + 1e-4) - Math.log(energy[i - 1] + 1e-4));
  }
  // 归一化
  let maxO = 0;
  for (let i = 0; i < frames; i++) maxO = Math.max(maxO, onset[i]);
  if (maxO > 0) for (let i = 0; i < frames; i++) onset[i] /= maxO;

  const fps = rate / hop;                       // 帧率 (≈86 Hz)
  const duration = samples.length / rate;

  // 1) 自相关求 BPM
  const minLag = Math.round(fps * 60 / 200), maxLag = Math.round(fps * 60 / 60);
  let best = { lag: minLag, score: -1 };
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i + lag < frames; i++) s += onset[i] * onset[i + lag];
    s /= (frames - lag);
    // 轻微偏好 90–150 BPM，避免半速/倍速误判
    const bpm = 60 * fps / lag;
    const bias = Math.exp(-Math.pow(Math.log(bpm / 120) / 0.55, 2));
    if (s * bias > best.score) best = { lag, score: s * bias };
  }
  let bpm = 60 * fps / best.lag;
  const forced = parseFloat(flag('bpm', '')) || 0;
  if (forced) { bpm = forced; best.lag = 60 * fps / bpm; }

  // 2) 相位：让拍点落在 onset 最强处
  const period = 60 * fps / bpm;
  let bestPhase = 0, bestScore = -1;
  for (let ph = 0; ph < period; ph += 0.5) {
    let s = 0;
    for (let k = 0; ; k++) {
      const idx = Math.round(ph + k * period);
      if (idx >= frames) break;
      s += onset[idx];
    }
    if (s > bestScore) { bestScore = s; bestPhase = ph; }
  }

  // 帧的中心才是它的时间：onset 记在窗口出现处，修正半窗
  const frameTime = f => (f * hop + frame / 2) / rate;
  const beats = [];
  for (let k = 0; ; k++) {
    const f = bestPhase + k * period;
    const t = frameTime(f);
    if (t > duration) break;
    beats.push(+t.toFixed(3));
  }
  const barsPer = parseInt(flag('bars', '4'), 10) || 4;
  const bars = beats.filter((_, i) => i % barsPer === 0);

  // 3) 落点：能量上升最快的 1 秒窗口（去掉前 10%）
  let drop = null, dropScore = -1;
  const win = Math.round(fps);
  for (let i = Math.round(frames * 0.1); i + win < frames; i += 2) {
    let a = 0, b = 0;
    for (let j = 0; j < win; j++) { a += energy[i - win + j] || 0; b += energy[i + j] || 0; }
    const sc = (b - a) / win;
    if (sc > dropScore) { dropScore = sc; drop = frameTime(i); }
  }

  // 4) 波形包络（600 段，取每段绝对值峰值）
  const peakCount = 600, peaks = [];
  const per = Math.max(1, Math.floor(samples.length / peakCount));
  for (let i = 0; i < peakCount; i++) {
    let m = 0;
    for (let j = 0; j < per; j++) m = Math.max(m, Math.abs(samples[i * per + j] || 0));
    peaks.push(+m.toFixed(3));
  }

  return { duration: +duration.toFixed(2), bpm: +bpm.toFixed(2), beat: +(60 / bpm).toFixed(4), bar: +(60 / bpm * barsPer).toFixed(4), offset: +frameTime(bestPhase).toFixed(3), beats, bars, drop: drop == null ? null : +drop.toFixed(2), peaks };
}

if (cmd === 'analyze') {
  const file = argv[0];
  if (!file) { console.error('用法: node beats.mjs <音频> [--out beats/x.json] [--bpm 128] [--bars 4]'); process.exit(2); }
  const rate = 22050;
  const samples = toFloats(await readPCM(file, rate));
  const r = analyze(samples, rate);
  const out = flag('out') || resolve(dirname(resolve(file)), 'beats', 'beats.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ file: resolve(file), ...r }, null, 1));
  console.log(JSON.stringify({ ok: true, out, bpm: r.bpm, beat: r.beat, bar: r.bar, offset: r.offset, duration: r.duration, beats: r.beats.length, drop: r.drop }));
  if (!flag('bpm')) {
    const half = +(r.bpm / 2).toFixed(2), dbl = +(r.bpm * 2).toFixed(2);
    console.log('拍点间隔 ' + r.beat + 's · 每小节 ' + r.bar + 's · 第一个拍点 ' + r.offset + 's');
    console.log('若听感不对，用 --bpm ' + half + ' 或 --bpm ' + dbl + ' 再测一次');
  }
} else {
  const rest = argv.slice(1);
  const file = rest[0];
  const times = rest.slice(1).filter(a => !a.startsWith('--') && !isNaN(parseFloat(a)) && isFinite(parseFloat(a)));
  const data = JSON.parse(await import('node:fs').then(fs => fs.readFileSync(file, 'utf8')));
  const to = flag('to', 'beat');
  const marks = to === 'bar' ? data.bars : to === 'drop' ? (data.drop != null ? [data.drop] : []) : data.beats;
  const out = times.map(t => {
    const v = parseFloat(t);
    let best = marks[0], bd = Infinity;
    for (const m of marks) { const d = Math.abs(m - v); if (d < bd) { bd = d; best = m; } }
    return { from: v, to: best, moved: +(best - v).toFixed(3) };
  });
  console.log(JSON.stringify(out, null, 1));
}
