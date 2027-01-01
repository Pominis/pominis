#!/usr/bin/env node

// story-kit/src/cli.mjs
import { mkdtemp as mkdtemp2, rm as rm5, stat as stat10 } from "node:fs/promises";
import { tmpdir as tmpdir2 } from "node:os";
import { dirname as dirname9, join as join18, resolve as resolve7 } from "node:path";
import { fileURLToPath as fileURLToPath3 } from "node:url";

// story-kit/src/check.mjs
import { existsSync as existsSync3 } from "node:fs";
import { open as open4, stat as stat4 } from "node:fs/promises";
import { join as join7 } from "node:path";
import { isPackagePath } from "./core.mjs";

// plugins/story/pack/media.mjs
import { spawn } from "node:child_process";
import { appendFile, open, stat } from "node:fs/promises";
var LOUDNESS = -14;
var MUSIC_LOUDNESS = -20;
var PEAK = -1.5;
var RANGE = 20;
var MAX_GAIN = 20;
var RATE = 48e3;
var LOOP_FADE = 0.01;
var PICTURE_SIDE = 1600;
var FACE_SIDE = 320;
var MOVING_BYTES = 20 * 1024 * 1024;
var RECIPE = `3 jpeg ${PICTURE_SIDE}/${FACE_SIDE}, aac ${LOUDNESS}/${MUSIC_LOUDNESS} LUFS, h264 high 4.1`;
var PROFILES = ["Constrained Baseline", "Baseline", "Main", "High"];
var LEVEL = 41;
var PIXELS = 1920 * 1080;
var BLOCKS = 245760;
var MATRICES = { bt709: 1, fcc: 4, bt470bg: 5, smpte170m: 6, smpte240m: 7, bt2020nc: 9 };
var KEPT_TAGS = ["aigc", "copyright"];
var C2PA = "d8fec3d61b0e483c92975828877ec481";
var EXACT = ["-fflags", "+bitexact", "-flags:a", "+bitexact", "-map_metadata", "-1", "-map_chapters", "-1"];
var QUIET = ["-hide_banner", "-nostats", "-nostdin"];
var MediaError = class extends Error {
  constructor(code, detail) {
    super(detail);
    this.code = code;
  }
};
function run(program, args, signal) {
  return new Promise((resolve8, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const child = spawn(program, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const [out2, err] = [[], []];
    const stop = () => child.kill("SIGKILL");
    signal?.addEventListener("abort", stop, { once: true });
    child.stdout.on("data", (data) => out2.push(data));
    child.stderr.on("data", (data) => err.push(data));
    child.on("error", (error) => {
      signal?.removeEventListener("abort", stop);
      reject(new MediaError(error.code === "ENOENT" ? "no_ffmpeg" : "ffmpeg", `${program}: ${error.message}`));
    });
    child.on("close", (code) => {
      signal?.removeEventListener("abort", stop);
      if (signal?.aborted) return reject(signal.reason);
      const said2 = Buffer.concat(err).toString("utf8");
      if (code !== 0)
        return reject(
          new MediaError(
            "ffmpeg",
            said2.split("\n").filter((line) => line.trim()).at(-1)?.slice(0, 300) ?? `exit ${code}`
          )
        );
      resolve8({ out: Buffer.concat(out2), err: said2 });
    });
  });
}
var number = (value) => {
  const found = Number.parseFloat(value);
  return Number.isFinite(found) ? found : null;
};
var rate = (value) => {
  const [top, bottom = 1] = String(value ?? "").split("/").map(Number);
  return top && bottom ? top / bottom : null;
};
var two = (value) => value.toFixed(2);
var six = (value) => value.toFixed(6);
async function probe(path3, signal) {
  const { out: out2 } = await run("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", path3], signal);
  const said2 = JSON.parse(out2.toString("utf8"));
  const streams = said2.streams ?? [];
  const video = streams.find((one) => one.codec_type === "video" && !one.disposition?.attached_pic);
  const audio = streams.find((one) => one.codec_type === "audio");
  return {
    seconds: number(said2.format?.duration),
    tags: said2.format?.tags ?? {},
    video: video ? {
      codec: video.codec_name,
      width: video.width ?? 0,
      height: video.height ?? 0,
      seconds: number(video.duration),
      profile: video.profile,
      level: video.level ?? 0,
      pixels: video.pix_fmt,
      rate: rate(video.avg_frame_rate),
      matrix: video.color_space,
      transfer: video.color_transfer,
      turned: (video.side_data_list ?? []).some((one) => Number(one.rotation))
    } : null,
    audio: audio ? {
      channels: audio.channels,
      seconds: number(audio.duration),
      codec: audio.codec_name,
      profile: audio.profile,
      rate: number(audio.sample_rate)
    } : null
  };
}
async function boxes(path3) {
  const file = await open(path3, "r");
  const found = [];
  try {
    const { size: total } = await file.stat();
    const head = Buffer.alloc(24);
    for (let at = 0; at + 8 <= total && found.length < 64; ) {
      const { bytesRead } = await file.read(head, 0, 24, at);
      let size2 = head.readUInt32BE(0);
      const name = head.toString("latin1", 4, 8);
      if (size2 === 1 && bytesRead >= 16) size2 = Number(head.readBigUInt64BE(8));
      else if (size2 === 0) size2 = total - at;
      if (size2 < 8 || !/^[\x20-\x7e\xa9]{4}$/.test(name)) break;
      found.push([name, at, size2, name === "uuid" ? head.toString("hex", 8, 24) : ""]);
      at += size2;
    }
  } finally {
    await file.close();
  }
  return found;
}
async function secondsIn(path3) {
  const index = (await boxes(path3)).find(([name]) => name === "moov");
  if (!index) return null;
  const file = await open(path3, "r");
  try {
    const head = Buffer.alloc(48);
    for (let at = index[1] + 8; at + 8 < index[1] + index[2]; ) {
      await file.read(head, 0, 48, at);
      const size2 = head.readUInt32BE(0);
      if (head.toString("latin1", 4, 8) === "mvhd") {
        const [scale, long] = head[8] === 1 ? [head.readUInt32BE(28), Number(head.readBigUInt64BE(32))] : [head.readUInt32BE(20), head.readUInt32BE(24)];
        return scale > 0 && long > 0 ? Number((long / scale).toFixed(3)) : null;
      }
      if (size2 < 8) return null;
      at += size2;
    }
    return null;
  } finally {
    await file.close();
  }
}
async function marksOf(path3, tags) {
  const kept = Object.entries(tags).filter(
    ([name, value]) => KEPT_TAGS.includes(name.toLowerCase()) && typeof value === "string" && value && value.length <= 2e3
  );
  const signed2 = (await boxes(path3)).filter(([name, , size2, id]) => name === "uuid" && id === C2PA && size2 <= 16 * 1024 * 1024);
  const data = [];
  if (signed2.length) {
    const file = await open(path3, "r");
    try {
      for (const [, at, size2] of signed2) {
        const box = Buffer.alloc(size2);
        await file.read(box, 0, size2, at);
        data.push(box);
      }
    } finally {
      await file.close();
    }
  }
  return {
    args: [
      ...EXACT,
      ...kept.flatMap(([name, value]) => ["-metadata", `${name}=${value}`]),
      "-movflags",
      kept.length ? "+faststart+use_metadata_tags" : "+faststart"
    ],
    add: async (out2) => {
      if (data.length) await appendFile(out2, Buffer.concat(data));
    }
  };
}
var part = (area) => area ? `crop=w=iw*${area[2].toFixed(4)}:h=ih*${area[2].toFixed(4)}:x=iw*${area[0].toFixed(4)}:y=ih*${area[1].toFixed(4)}` : "";
async function still(from, to2, { at = null, side, first = "", colours = "lanczos", signal }) {
  const scale = `${first}scale=w='if(gte(iw,ih),min(${side},iw),-2)':h='if(gte(iw,ih),-2,min(${side},ih))':flags=${colours},format=yuvj420p`;
  await run(
    "ffmpeg",
    [
      ...QUIET,
      "-y",
      ...at === null ? [] : ["-ss", Math.max(at, 0).toFixed(3)],
      "-i",
      from,
      "-frames:v",
      "1",
      "-vf",
      scale,
      "-q:v",
      "3",
      "-fflags",
      "+bitexact",
      "-flags:v",
      "+bitexact",
      "-map_metadata",
      "-1",
      "-f",
      "image2",
      "-c:v",
      "mjpeg",
      to2
    ],
    signal
  );
  if (!(await stat(to2).catch(() => null))?.size) throw new MediaError("ffmpeg", "no picture came out");
}
var picture = (from, to2, { side = PICTURE_SIDE, area, signal } = {}) => still(from, to2, { side, first: area ? `${part(area)},` : "", signal });
var frameAt = (from, to2, at, signal) => still(from, to2, { at, side: 1280, signal });
var matrixOf = (video) => video.matrix in MATRICES ? video.matrix : video.height >= 720 ? "bt709" : "smpte170m";
function encoding(video, first = "", quality = null) {
  if (!first && quality === null && video.codec === "h264" && PROFILES.includes(video.profile) && video.level <= LEVEL && ["yuv420p", "yuvj420p"].includes(video.pixels))
    return ["-c:v", "copy"];
  const shrink = Math.min(1, Math.sqrt(PIXELS / Math.max(1, video.width * video.height)));
  const blocks = Math.ceil(video.width * shrink / 16) * Math.ceil(video.height * shrink / 16) * (video.rate ?? 30);
  const filters = [
    ...first ? [first] : [],
    `scale=trunc(iw*${six(shrink)}/2)*2:trunc(ih*${six(shrink)}/2)*2:flags=lanczos`,
    ...blocks > BLOCKS ? ["fps=30"] : [],
    "format=yuv420p"
  ];
  return [
    "-vf",
    filters.join(","),
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    String(quality ?? 18),
    "-profile:v",
    "high",
    "-level:v",
    "4.1",
    "-flags:v",
    "+bitexact"
  ];
}
async function moving(from, to2, { area, signal } = {}) {
  const { video, tags } = await probe(from, signal);
  if (!video) throw new MediaError("no_video", "the file has no video");
  const marks = await marksOf(from, tags);
  const said2 = `h264_metadata=colour_primaries=1:transfer_characteristics=13:matrix_coefficients=${MATRICES[matrixOf(video)]}`;
  const long = video.seconds ?? 0;
  const large = (await stat(from)).size > MOVING_BYTES;
  const steps = [...large ? [] : [[null]], ...long > 25 ? [] : [[20]], ...long > 60 ? [] : [[26]], [28, 1280], [32, 1280], [34, 960]];
  for (const [quality, side] of steps) {
    const smaller = side ? `scale=w='if(gte(iw,ih),min(${side},iw),-2)':h='if(gte(iw,ih),-2,min(${side},ih))'` : "";
    await run(
      "ffmpeg",
      [
        ...QUIET,
        "-y",
        "-i",
        from,
        "-map",
        "0:v:0",
        "-an",
        ...encoding(video, [part(area), smaller].filter(Boolean).join(","), quality),
        "-bsf:v",
        said2,
        ...marks.args,
        "-f",
        "mp4",
        to2
      ],
      signal
    );
    await marks.add(to2);
    if ((await stat(to2)).size <= MOVING_BYTES) return;
  }
  throw new MediaError("video_long", "a moving picture is short; this video is too large for one");
}
async function firstFrame(video, to2, { side = PICTURE_SIDE, signal } = {}) {
  const said2 = matrixOf((await probe(video, signal)).video ?? {});
  const matrix = { bt470bg: "bt470", bt2020nc: "bt2020" }[said2] ?? said2;
  await still(video, to2, {
    at: 0,
    side,
    signal,
    colours: `lanczos+accurate_rnd+full_chroma_int+full_chroma_inp:in_color_matrix=${matrix}:out_color_matrix=smpte170m:out_range=pc`
  });
}
var HDR = /^(?:arib-std-b67|smpte2084)$/;
var TONED = "zscale=t=linear:npl=203,tonemap=hable:desat=0,zscale=p=bt709:t=bt709:m=bt709:r=tv";
var isPlain = ({ video }) => Boolean(video) && !video.turned && !HDR.test(video.transfer ?? "") && encoding(video)?.[1] === "copy";
async function plainly(video, signal) {
  if (isPlain({ video })) return ["-c:v", "copy"];
  const toned = HDR.test(video.transfer ?? "") && (await run("ffmpeg", ["-hide_banner", "-filters"], signal)).out.toString().includes(" zscale ");
  return encoding(video.turned ? { ...video, width: video.height, height: video.width } : video, toned ? TONED : "", 18).map(
    (one) => one === "medium" ? "veryfast" : one
  );
}
var isAac = ({ codec, profile, rate: hertz, channels }) => codec === "aac" && profile === "LC" && hertz === RATE && channels <= 2;
var isFinished = ({ video, audio }) => isPlain({ video }) && Boolean(audio) && isAac(audio);
async function finished(from, to2, { filters = "", signal } = {}) {
  const { video, audio, seconds, tags } = await probe(from, signal);
  if (!video) throw new MediaError("no_video", "the file has no video");
  const marks = await marksOf(from, tags);
  const silence = `anullsrc=channel_layout=stereo:sample_rate=${RATE}`;
  const track = !audio ? ["-c:a", "aac", "-b:a", "64k"] : isAac(audio) && !filters ? ["-c:a", "copy"] : [
    ...filters ? ["-af", filters] : [],
    ...audio.channels > 2 ? ["-ac", "2"] : [],
    "-ar",
    String(RATE),
    "-c:a",
    "aac",
    "-b:a",
    "192k"
  ];
  await run(
    "ffmpeg",
    [
      ...QUIET,
      "-y",
      "-i",
      from,
      ...audio ? [] : ["-f", "lavfi", "-t", Math.max(video.seconds ?? seconds ?? 0, 0.04).toFixed(3), "-i", silence],
      "-map",
      "0:v:0",
      "-map",
      audio ? "0:a:0" : "1:a:0",
      ...await plainly(video, signal),
      ...track,
      ...marks.args,
      "-f",
      "mp4",
      to2
    ],
    signal
  );
  await marks.add(to2);
}
var loudnorm = (target, measured = "", peak = PEAK) => `loudnorm=I=${target}:TP=${two(peak)}:LRA=${RANGE}${measured}:print_format=json`;
var lastJson = (text3) => {
  const [from, to2] = [text3.lastIndexOf("{"), text3.lastIndexOf("}")];
  if (from < 0 || to2 < from) throw new MediaError("ffmpeg", "no measurement of the loudness");
  return JSON.parse(text3.slice(from, to2 + 1));
};
var measure = async (path3, target, signal) => lastJson((await run("ffmpeg", [...QUIET, "-i", path3, "-map", "0:a:0", "-af", loudnorm(target), "-f", "null", "-"], signal)).err);
var CEILING = -1;
var SQUEEZE = 9;
var loud = async (path3, signal) => {
  const said2 = (await run("ffmpeg", [...QUIET, "-i", path3, "-map", "0:a:0", "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"], signal)).err;
  const end = said2.slice(said2.lastIndexOf("Summary:"));
  const lufs = number(/\bI:\s+(-?[\d.]+) LUFS/.exec(end)?.[1]);
  return { lufs: lufs !== null && lufs > -69 ? lufs : null, peak: number(/\bPeak:\s+(-?[\d.]+) dBFS/.exec(end)?.[1]) };
};
async function evened(to2, write, { lufs, peak, target, most = MAX_GAIN, squeeze = false, signal }) {
  let ceiling = squeeze ? PEAK - 1 : PEAK;
  let gain = lufs === null ? Math.min(0, ceiling - (peak ?? 0)) : Math.min(target - lufs, most);
  let is = null;
  if (squeeze)
    gain = Math.min(
      gain + 0.3 * Math.max(0, Math.min(gain, ceiling - (peak ?? 0) + SQUEEZE) - (ceiling - (peak ?? 0))),
      Math.max(gain, most)
    );
  for (let round = 0; round < 7; round += 1) {
    const room = ceiling - (peak ?? 0);
    gain = Math.min(gain, room + (squeeze ? SQUEEZE : 0));
    const held2 = squeeze && gain > room + 0.05;
    await write([
      `volume=${two(gain)}dB`,
      ...held2 ? [
        `aresample=192000`,
        `alimiter=level=disabled:limit=${(10 ** (ceiling / 20)).toFixed(4)}:attack=2:release=50`,
        `aresample=${RATE}`
      ] : []
    ]);
    is = await loud(to2, signal);
    if (is.peak !== null && is.peak > CEILING) {
      ceiling -= is.peak - CEILING + 0.3;
      continue;
    }
    const lacks = held2 && is.lufs !== null ? target - is.lufs : 0;
    if (round > 2 || lacks < 0.7 || gain >= room + SQUEEZE - 0.1 || gain >= most) break;
    gain += lacks;
  }
  return { ...is, gain };
}
async function ends(path3, signal) {
  const read3 = async (...where) => {
    const { out: out2 } = await run(
      "ffmpeg",
      ["-v", "error", "-nostdin", ...where, "-i", path3, "-map", "0:a:0", "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"],
      signal
    );
    return Array.from({ length: out2.length >> 1 }, (_, at) => out2.readInt16LE(at * 2) / 32768);
  };
  return [(await read3("-t", "0.2")).slice(0, 480), (await read3("-sseof", "-0.2")).slice(-480)];
}
function loops(head, tail) {
  if (head.length < 2 || tail.length < 2) return false;
  let most = 0;
  for (const list2 of [tail, head]) for (let at = 1; at < list2.length; at += 1) most = Math.max(most, Math.abs(list2[at] - list2[at - 1]));
  return Math.abs(head[0] - tail.at(-1)) <= Math.max(2e-3, 1.5 * most);
}
async function sound(from, to2, { kind, quiet: quiet2 = false, signal }) {
  const music = kind === "music";
  const target = music ? MUSIC_LOUDNESS : LOUDNESS;
  const { audio, seconds: whole, tags } = await probe(from, signal);
  if (!audio) throw new MediaError("no_sound", "the file has no sound");
  const seconds = audio.seconds ?? whole;
  if (!seconds) throw new MediaError("no_sound", "the file has no length");
  const measured = await measure(from, target, signal);
  const [before, peak] = [number(measured.input_i), number(measured.input_tp)];
  const fades = music && !loops(...await ends(from, signal)) ? [`afade=t=in:d=${LOOP_FADE}`, `afade=t=out:st=${six(Math.max(0, seconds - LOOP_FADE))}:d=${LOOP_FADE}`] : [];
  const marks = await marksOf(from, tags);
  const write = (filters) => run(
    "ffmpeg",
    [
      ...QUIET,
      "-y",
      "-i",
      from,
      "-map",
      "0:a:0",
      "-vn",
      "-af",
      [...filters, ...fades].join(","),
      "-ar",
      String(RATE),
      "-c:a",
      "aac",
      "-b:a",
      kind === "voice" ? "96k" : "128k",
      ...kind === "voice" ? ["-ac", "1"] : [],
      "-movie_timescale",
      String(RATE),
      ...marks.args,
      "-f",
      "mp4",
      to2
    ],
    signal
  );
  await evened(to2, write, {
    lufs: before === null || before <= -70 ? null : before,
    peak,
    target,
    most: quiet2 ? 0 : MAX_GAIN,
    squeeze: kind === "voice" && !quiet2,
    signal
  });
  await marks.add(to2);
  return music ? { seconds: Number(((await probe(to2, signal)).audio?.seconds ?? seconds).toFixed(6)) } : kind === "voice" ? { seconds: Number(seconds.toFixed(6)) } : {};
}
async function clip(from, to2, { quiet: quiet2 = false, signal } = {}) {
  const { video, audio, seconds: whole, tags } = await probe(from, signal);
  if (!video) throw new MediaError("no_video", "the file has no video");
  const marks = await marksOf(from, tags);
  const end = [...marks.args, "-f", "mp4", to2];
  const start = [...QUIET, "-y", "-i", from];
  const bits = audio?.channels === 1 ? "96k" : "160k";
  if (!audio)
    await run(
      "ffmpeg",
      [
        ...start,
        "-f",
        "lavfi",
        "-t",
        Math.max(video.seconds ?? whole ?? 0, 0.04).toFixed(3),
        "-i",
        `anullsrc=channel_layout=stereo:sample_rate=${RATE}`,
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        ...encoding(video),
        "-c:a",
        "aac",
        "-b:a",
        "64k",
        ...end
      ],
      signal
    );
  else {
    let measured = await measure(from, LOUDNESS, signal);
    const before = number(measured.input_i);
    if (before === null || before <= -70)
      await run(
        "ffmpeg",
        [...start, "-map", "0:v:0", "-map", "0:a:0", ...encoding(video), "-ar", String(RATE), "-c:a", "aac", "-b:a", bits, ...end],
        signal
      );
    else {
      let target = LOUDNESS;
      if (quiet2 && before < target) target = Number(two(before));
      else if (target - before > MAX_GAIN) target = Number(two(before + MAX_GAIN));
      if (target !== LOUDNESS) measured = await measure(from, target, signal);
      const value = (key) => {
        const found = number(measured[key]);
        if (found === null) throw new MediaError("ffmpeg", `the loudness was not measured (${key})`);
        return two(found);
      };
      const told3 = `:measured_I=${value("input_i")}:measured_TP=${value("input_tp")}:measured_LRA=${value(
        "input_lra"
      )}:measured_thresh=${value("input_thresh")}:offset=${value("target_offset")}:linear=true`;
      const whole_ = audio.seconds > 0 ? `,aresample=${RATE},apad=whole_dur=${six(audio.seconds)},atrim=duration=${six(audio.seconds)}` : "";
      const how = encoding(video);
      for (let top = PEAK, round = 0; round < 3; round += 1) {
        await run(
          "ffmpeg",
          [
            ...start,
            "-map",
            "0:v:0",
            "-map",
            "0:a:0",
            ...how,
            "-af",
            loudnorm(target, told3, top) + whole_,
            "-ar",
            String(RATE),
            "-c:a",
            "aac",
            "-b:a",
            bits,
            ...end
          ],
          signal
        );
        const { peak } = how[1] === "copy" ? await loud(to2, signal) : {};
        if (!(peak > CEILING)) break;
        top -= peak - CEILING + 0.3;
      }
    }
  }
  await marks.add(to2);
  const made2 = await probe(to2, signal);
  return { seconds: Number((made2.seconds ?? whole ?? 0).toFixed(3)) };
}

// plugins/story/pack/pack.mjs
import { createHash as createHash2 } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, constants, mkdir as mkdir4, open as open3, readFile as readFile5, readdir as readdir2, rename as rename2, rm, stat as stat3, writeFile as writeFile4 } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join as join6, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import * as core from "./core.mjs";
import { checkShape as checkShape2, earlierVoices as earlierVoices2, isSeen as isSeen2, linesOf as linesOf3, reachable as reachable2 } from "./core.mjs";

// plugins/story/credits.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
var CAST = "story/cast.json";
var LIBRARY = "openfilm";
var inside = (language2) => /^zh/i.test(language2) ? "\u514D\u8D39\u7D20\u6750\u5E93" : "Free library";
var soundsIn = (story) => [
  .../* @__PURE__ */ new Set([
    ...Object.values(story?.nodes ?? {}).flatMap(
      (node2) => node2.kind === "scene" && node2.music && story.studio?.music?.[node2.music]?.item || []
    ),
    ...Object.values(story?.studio?.clips ?? {}).flatMap((clip2) => (clip2.sounds ?? []).map((one) => one.item))
  ])
];
function sourcesIn(story, cast) {
  const by2 = /* @__PURE__ */ new Map();
  for (const item of soundsIn(story)) {
    const one = Object.hasOwn(cast?.sources ?? {}, item) ? cast.sources[item] : null;
    if (one?.cid && !by2.has(one.cid)) by2.set(one.cid, one);
  }
  return [...by2.values()].sort((a, b) => a.cid.localeCompare(b.cid));
}
var maker = (one, language2 = "en") => one.by === LIBRARY ? inside(language2) : one.by;
var forPlayer = (sources, language2) => sources.map((one) => ({
  name: /^zh/i.test(language2) && one.name.zh || one.name.en,
  by: one.credit || maker(one, language2),
  license: one.license,
  ...one.by === LIBRARY ? {} : { url: one.url }
}));
function sourcesOf(root, story) {
  try {
    return sourcesIn(story, JSON.parse(readFileSync(join(root, CAST), "utf8")));
  } catch {
    return [];
  }
}

// plugins/story/again.mjs
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join as join2 } from "node:path";
import { narratorIn, pickText, upgradeManifest, voiceFromWords, voiceInWords } from "./core.mjs";
var LOOKS = "story/looks.json";
var CAST2 = "story/cast.json";
var OUTLINE = "story/outline.json";
var PLANS = "story/pictures";
var read = async (root, file) => {
  try {
    const one = JSON.parse(await readFile(join2(root, file), "utf8"));
    return one && typeof one === "object" ? one : null;
  } catch {
    return null;
  }
};
var text = (value, most = 2e3) => typeof value === "string" && value.trim() ? value.trim().slice(0, most) : void 0;
var plain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var NEARER = { zh: "\u8FD1\u770B\uFF1A", en: "Closer: " };
async function cardsOf(root) {
  const [outline, looks] = await Promise.all([read(root, OUTLINE), read(root, LOOKS)]);
  const people2 = [outline?.people, looks?.looks].flatMap((list2) => Array.isArray(list2) ? list2.filter(plain) : []);
  return {
    premise: text(outline?.premise ?? looks?.premise),
    truth: text(outline?.truth ?? looks?.truth),
    you: people2.find((one) => one.you)?.name ?? null,
    about: Object.fromEntries(
      people2.filter((one) => text(one.about)).map((one) => [one.name, text(one.about)]).reverse()
    )
  };
}
var noted = (x) => Object.keys(x).length ? { x } : {};
async function leaves(root, language2) {
  const [looks, cast, cards] = await Promise.all([read(root, LOOKS), read(root, CAST2), cardsOf(root)]);
  const list2 = (Array.isArray(looks?.looks) ? looks.looks : []).filter((one) => plain(one) && text(one.name));
  if (!list2.length || !cast) return null;
  const faces = {};
  for (const { name, kind } of list2)
    if (kind !== "voice") {
      const mine = cast.people?.[name];
      if (!mine?.agreed || !existsSync(join2(root, mine.picture))) return null;
      faces[name] = mine.picture;
    }
  const spoken = (name) => {
    const all = Object.entries(plain(cast.voices) ? cast.voices : {}).flatMap(([language3, voices]) => {
      const { via, id, name: called3, agreed } = voices?.[name] ?? {};
      return agreed ? [[language3, { service: via, id, ...called3 && called3 !== id ? { name: called3 } : {} }]] : [];
    });
    return all.length ? { voices: Object.fromEntries(all) } : {};
  };
  const manner = (name) => {
    const all = Object.entries(plain(cast.voices) ? cast.voices : {}).flatMap(
      ([language3, voices]) => voices?.[name]?.agreed && text(voices[name].manner) ? [[language3, text(voices[name].manner, 500)]] : []
    );
    return all.length ? { manner: Object.fromEntries(all) } : {};
  };
  const shows = {};
  for (const name of await readdir(join2(root, PLANS)).catch(() => []))
    for (const one of (await read(root, `${PLANS}/${name}`))?.pictures ?? [])
      if (text(one?.prompt)) shows[`${name.slice(0, -5)}.${one.id}`] = text(one.prompt.replaceAll("@", "").replace(/\s+/g, " "), 200);
  return {
    faces,
    shows,
    notes: {
      ...cards.truth ? { truth: cards.truth } : {},
      ...text(looks.style) ? { style: text(looks.style) } : {},
      cast: [
        ...list2.map(({ name, kind, look, voice, of }) => ({
          name,
          ...kind === "place" || kind === "thing" ? { kind } : {},
          ...cards.you === name ? { you: true } : {},
          ...cards.about[name] ? { about: cards.about[name] } : {},
          ...text(look) ? { look: text(look) } : {},
          ...plain(voice) ? { voice: voiceInWords(voice, language2) } : {},
          ...spoken(name),
          ...noted({
            ...faces[name] && (!cast.people[name].brought || cast.people[name].sheet) ? { sheet: true } : {},
            // a face and a whole figure on one picture
            ...text(of) ? { of: text(of, 40) } : {},
            // the same one as they are later
            ...manner(name)
          })
        })),
        ...plain(looks.narrator) ? [
          {
            name: narratorIn(language2),
            kind: "narrator",
            voice: voiceInWords(looks.narrator, language2),
            ...spoken(""),
            ...noted(manner(""))
          }
        ] : []
      ]
    }
  };
}

// plugins/story/made.mjs
import { readFile as readFile2 } from "node:fs/promises";
import { join as join3 } from "node:path";
var RECORDS = ".openfilm/media-made.json";
var KINDS = ["image", "video", "music", "sfx"];
var SETTINGS = ["ratio", "size", "resolution", "quality", "duration", "seconds"];
var plain2 = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var words = (value, most) => typeof value === "string" && value.trim() ? value.trim().slice(0, most) : void 0;
var short = (value) => typeof value === "number" && Number.isFinite(value) ? value : words(value, 40);
var filled = (thing2) => Object.fromEntries(Object.entries(thing2).filter(([, value]) => value !== void 0));
function recordOf(one, files = () => null) {
  if (!plain2(one) || !KINDS.includes(one.kind)) return null;
  const prompt = words(one.prompt, Infinity);
  if (!prompt) return null;
  const settings = filled(Object.fromEntries(SETTINGS.map((name) => [name, short(plain2(one.settings) ? one.settings[name] : void 0)])));
  const from = [
    ...new Set((Array.isArray(one.from) ? one.from : []).flatMap((file) => typeof file === "string" ? files(file) ?? [] : []))
  ].slice(0, 20);
  return {
    kind: one.kind,
    prompt,
    ...filled({ model: words(one.model, 120), via: words(one.via, 40) }),
    ...Object.keys(settings).length ? { settings } : {},
    ...from.length ? { from } : {}
  };
}
async function madeWith(root) {
  const { made: made2 } = await readFile2(join3(root, RECORDS), "utf8").then(JSON.parse).catch(() => ({}));
  const all = (plain2(made2) ? Object.values(made2) : []).filter((one) => plain2(one) && typeof one.path === "string" && plain2(one.args));
  return Object.fromEntries(
    all.toSorted((a, b) => (a.at ?? 0) - (b.at ?? 0)).map(({ path: path3, verb, model, via, args, refs }) => [
      path3,
      {
        kind: verb,
        prompt: args.prompt,
        model,
        via,
        settings: args,
        from: (Array.isArray(refs) ? refs : []).map((ref) => ref?.path)
      }
    ])
  );
}
var PICTURE = /\.(?:png|jpe?g|webp)$/i;
var stem = (path3) => path3.replace(PICTURE, "");
function recordFor(records, path3, file) {
  const exact = records[path3];
  const one = exact ?? (PICTURE.test(path3) ? Object.entries(records).find(([name]) => PICTURE.test(name) && stem(name) === stem(path3))?.[1] : void 0);
  return one && one.kind === "image" === PICTURE.test(file) ? one : void 0;
}
function madeIn(records, there3) {
  const named = new Map(there3);
  const all = there3.flatMap(([path3, file]) => {
    const one = recordOf(recordFor(records, path3, file), (from) => named.get(from));
    return one ? [[file, one]] : [];
  });
  return all.length ? Object.fromEntries(all) : void 0;
}

// plugins/story/leave.mjs
import { createHash, randomInt } from "node:crypto";
import { existsSync as existsSync2 } from "node:fs";
import { mkdir as mkdir2, readFile as readFile3, rename, writeFile as writeFile2 } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join as join4 } from "node:path";
import { clipSound, clipsIn, forFile, isFilm, pickText as pickText2, reachable } from "./core.mjs";
var plain3 = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var words2 = (value, most = 80) => typeof value === "string" ? value.trim().slice(0, most) : "";
var without = (thing2, ...names) => Object.fromEntries(Object.entries(thing2).filter(([name]) => !names.includes(name)));
var filled2 = (thing2) => Object.fromEntries(Object.entries(thing2).filter(([, value]) => value !== void 0 && value !== ""));
async function put(file, value) {
  await mkdir2(dirname(file), { recursive: true });
  const part2 = `${file}.${process.pid}`;
  await writeFile2(part2, `${JSON.stringify(value, null, 1)}
`);
  await rename(part2, file);
}
var MOST = 100;
var TOOL = { name: "Pominis Studio", url: "https://pominis.com" };
var FILE = () => join4(process.env.OPENFILM_HOME || join4(homedir(), ".pominis-studio"), "pominis", "maker.json");
async function maker2() {
  try {
    const { name, remix, tool } = JSON.parse(await readFile3(FILE(), "utf8"));
    return { name: words2(name), remix: remix !== false, tool: tool !== false };
  } catch {
    return { name: "", remix: true, tool: true };
  }
}
var LETTERS = "abcdefghijklmnopqrstuvwxyz234567";
var newId = () => Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
var NOTE = ".openfilm/share.json";
var noteOf = async (root) => {
  try {
    return JSON.parse(await readFile3(join4(root, NOTE), "utf8"));
  } catch {
    return {};
  }
};
async function keepNote(root, change) {
  await put(join4(root, NOTE), { ...await noteOf(root), ...change });
}
var placed = (story, { series, number: number2, next, begins }) => {
  const { episode, variables, language: language2 } = Object.keys(story.nodes ?? {}).length < 2 && begins || {};
  const own3 = language2 ?? story.languages.default;
  const { title } = series;
  return {
    ...story,
    ...language2 ? { languages: { default: language2 } } : {},
    series: { ...story.series, ...series, title: typeof title === "string" || Object.hasOwn(title, own3) ? title : pickText2(title, own3) },
    episode: { ...story.episode, ...episode, number: number2, ...next ? { next } : {} },
    ...variables ? { variables: { ...variables, ...story.variables } } : {}
  };
};
async function numbered(root, story) {
  const others = (story.parents ?? []).map((one) => one.storyId);
  const free = (id) => id && !others.includes(id);
  if (free(story.storyId)) return story;
  const { storyId: kept, episode } = await noteOf(root);
  const storyId = [kept, story.x?.came?.storyId].find(free) ?? newId();
  if (kept !== storyId) await keepNote(root, { storyId });
  const { format, formatVersion, storyId: _parent, ...rest2 } = story;
  return { format, formatVersion, storyId, ...episode ? placed(rest2, episode) : rest2 };
}
function markOf(story) {
  const clips = Object.entries(story.studio?.clips ?? {}).map(([id, clip2]) => [
    id,
    clip2.source?.item,
    (clip2.pictures ?? []).map(({ item, video }) => [item, video]),
    (clip2.sounds ?? []).map((one) => one.item),
    clip2.voices,
    ...clip2.source?.said ? [clip2.source.said] : [],
    ...clip2.source?.more?.length ? [clip2.source.more] : []
  ]);
  return createHash("sha256").update(JSON.stringify([story.episode.title, story.start, story.nodes, clips])).digest("hex").slice(0, 16);
}
var own = (story, text3) => words2(text3 === void 0 ? "" : pickText2(text3, story.languages.default));
var cameOf = (story) => plain3(story.x?.came) ? { ...story.x.came, author: story.x.came.author ?? story.x.came.by ?? "" } : null;
var ended = (story, came) => Boolean(story.parents?.length) && story.parents.at(-1).storyId === came.storyId;
function behind(story, option) {
  const [choice, id] = String(option ?? "").split(".");
  const node2 = story.nodes[choice];
  if (!node2?.options?.some((one) => one.id === id)) return [];
  const others = reachable({
    ...story,
    nodes: { ...story.nodes, [choice]: { ...node2, options: node2.options.filter((one) => one.id !== id) } }
  });
  return [...reachable(story)].filter((one) => !others.has(one));
}
function childOf(given, option = void 0) {
  const came = cameOf(given);
  if (!came) return given;
  if (ended(given, came)) {
    const last = given.parents.at(-1);
    return option && !last.options?.includes(option) ? { ...given, parents: [...given.parents.slice(0, -1), { ...last, options: [...last.options ?? [], option] }] } : given;
  }
  const mine = own(given, given.credits?.author) !== came.author;
  let story = given;
  if (came.author) {
    for (const id of (given.parents?.at(-1)?.options ?? []).flatMap((one) => behind(given, one)))
      if (story.nodes[id].kind === "ending" && !story.nodes[id].author)
        story = { ...story, nodes: { ...story.nodes, [id]: { ...story.nodes[id], author: came.author } } };
  }
  const line = [
    ...story.parents ?? [],
    filled2({ storyId: came.storyId, title: came.title, author: came.author, url: came.url, options: option && [option] })
  ];
  return {
    ...without(story, "storyId", ...story.url === came.url ? ["url"] : []),
    credits: without(story.credits ?? {}, "url", ...mine ? [] : ["author"]),
    parents: line.length > MOST ? [line[0], ...line.slice(1 - MOST)] : line
  };
}
var asksFirst = (story, me = null) => {
  const came = cameOf(story);
  return came?.remix === false && came.author && came.author !== me?.name ? came.author : null;
};
function signed(story, me = null) {
  const came = cameOf(story);
  const theirs = came?.author;
  let out2 = story;
  if (came?.mark && !ended(story, came)) {
    const said2 = own(story, story.credits?.author);
    const who = said2 && said2 !== theirs ? said2 : me?.name || theirs;
    const changed = came.mark !== markOf(story);
    if (theirs && who !== theirs && !changed)
      return { story: { ...story, credits: { ...story.credits, author: theirs } }, author: theirs, own: false, closed: null };
    if (who !== theirs && changed) out2 = childOf(story);
  }
  if (theirs && me?.name && ended(out2, came)) {
    if (me.name === theirs) {
      const { parents, ...rest2 } = out2;
      out2 = {
        ...rest2,
        storyId: came.storyId,
        ...parents.length > 1 ? { parents: parents.slice(0, -1) } : {},
        ...rest2.url || !came.url ? {} : { url: came.url }
      };
    } else if (own(out2, out2.credits?.author) === theirs) out2 = { ...out2, credits: without(out2.credits, "author") };
  }
  const author = own(out2, out2.credits?.author) || me?.name || "";
  const unsaid = Boolean(theirs) && came.remix === void 0 && author === theirs && me?.name !== theirs;
  const remix = out2.credits?.remix ?? (unsaid ? void 0 : me?.remix ?? true);
  return {
    story: {
      ...out2,
      credits: {
        ...me ? without(out2.credits ?? {}, "tool") : out2.credits,
        ...author ? { author: out2.credits?.author || author } : {},
        ...remix === void 0 ? {} : { remix },
        ...me?.tool ? { tool: TOOL } : {}
      }
    },
    author,
    own: true,
    closed: came && ended(out2, came) ? asksFirst(story, { name: author }) : null
  };
}
var open2 = (id) => `\u3014${id}\u3015`;
var OPEN = /^\s*〔[a-z][a-z0-9_]*〕\s*$/;
var isOpen = (story, id) => {
  const node2 = story.nodes[id];
  const text3 = typeof node2?.text === "string" ? node2.text : node2?.text?.[story.languages.default] ?? Object.values(node2?.text ?? {})[0] ?? "";
  return node2?.kind === "scene" && (OPEN.test(text3) || !text3.trim());
};
var OWN = /^assets\/(?:(?:images|videos|audios)\/)?[^/]+$/;
var isBrought = (item) => isFilm(item) && (OWN.test(item) || /^assets\/(?:story\/|video\/.+-plain\.mp4$)/.test(item));
function aiIn(root, story) {
  const items = Object.values(story.studio.clips).flatMap(
    (clip2) => [
      ...clipsIn(clip2.source),
      ...(clip2.pictures ?? []).flatMap(({ item, video }) => [item, video]),
      ...Object.values(clip2.voices ?? {}).flatMap((lines) => Object.values(lines))
    ].filter(Boolean)
  );
  const brought = items.filter(isBrought);
  const theirs = /* @__PURE__ */ new Set([...brought, ...brought.flatMap((item) => Object.values(clipSound(item)))]);
  const made2 = items.some((item) => !OWN.test(item) && !theirs.has(item));
  return existsSync2(join4(root, "story/outline.json")) ? "generated" : made2 ? "assisted" : null;
}
async function leaving(root, given, me = null) {
  const { story } = signed(given, me);
  let out2 = story;
  const still2 = Object.keys(story.nodes).filter((id) => isOpen(story, id) && own(story, story.nodes[id].text));
  if (still2.length)
    out2 = { ...out2, nodes: { ...out2.nodes, ...Object.fromEntries(still2.map((id) => [id, without(out2.nodes[id], "text")])) } };
  const kept = Object.entries(story.studio.clips);
  if (kept.some(([, clip2]) => clip2.aside))
    out2 = { ...out2, studio: { ...out2.studio, clips: Object.fromEntries(kept.map(([id, clip2]) => [id, without(clip2, "aside")])) } };
  const ai = aiIn(root, story);
  if (ai && [void 0, "none"].includes(out2.credits.ai)) out2 = { ...out2, credits: { ...out2.credits, ai } };
  return out2;
}

// plugins/story/speak.mjs
var TONGUES = ["en", "zh", "ja", "ko", "es"];
var tongueOf = (tag) => {
  const first = String(tag ?? "").toLowerCase().split(/[-_]/)[0];
  return TONGUES.find((one) => one === first) ?? "en";
};
var by = (tag, words5) => words5[tongueOf(tag)] ?? words5.en;

// plugins/story/names.mjs
var OURS = /^assets\/image\/([a-z][a-z0-9_]*)-p([0-9a-z][0-9a-z_-]*?)-([0-9a-f]{8})(?:-[0-9a-z-]+)?\.\w+$/;
function pictureOf(path3) {
  const found = OURS.exec(path3 ?? "");
  return found ? { key: `${found[1]}.${found[2]}`, scene: found[1], id: found[2], from: found[3] } : null;
}

// plugins/story/voices.mjs
import { SILENCE, earlierVoices, isDoubtful, isSeen, linesOf, namesIn, readingSeconds } from "./core.mjs";
var PIECE = /^assets\/audio\/(music|sfx|bed)\/\1-([a-z][a-z0-9_]*)-([0-9a-f]{8})\.\w+$/;
var pieceOf = (path3) => {
  const found = PIECE.exec(path3 ?? "");
  return found ? { kind: found[1], id: found[2], from: found[3] } : null;
};

// plugins/story/pack/came.mjs
import { mkdir as mkdir3, readFile as readFile4, stat as stat2, writeFile as writeFile3 } from "node:fs/promises";
import { join as join5 } from "node:path";
import { isDeepStrictEqual as alike } from "node:util";
import { checkShape } from "./core.mjs";

// plugins/story/package.mjs
import { cutMark, linesOf as linesOf2, parseVtt, pickText as pickText3, upgradeManifest as upgradeManifest2 } from "./core.mjs";
async function textsOf(manifest, read3) {
  const names = Object.values(manifest.clips ?? {}).flatMap(({ captions }) => Object.values(captions ?? {}));
  return new Map(await Promise.all([...new Set(names)].map(async (name) => [name, await read3(name)])));
}
function saidOf({ captions = {}, captionLook = {}, spoken }, texts, language2) {
  const cues = (file, own3) => (parseVtt(texts.get(file) ?? "") ?? []).map((cue, n) => own3?.[n + 1] ? { ...cue, look: own3[n + 1] } : cue);
  const said2 = Object.fromEntries(
    Object.entries(captions).flatMap(
      ([tag, file]) => texts.has(file) ? [[tag, cues(file, tag === (spoken ?? language2) ? captionLook.own : null)]] : []
    )
  );
  return { ...Object.keys(said2).length ? { said: said2 } : {}, ...captionLook.all ? { look: captionLook.all } : {} };
}

// plugins/story/pack/came.mjs
var CAME = "story/came.json";
var CARDS = "story/came/";
function placesOf(manifest, base) {
  const { files, notes: _n, ...rest2 } = manifest;
  const cards = new Set(Object.values(rest2.x?.fronts ?? {}).flatMap(list));
  const used = new Set(
    JSON.stringify({ ...rest2, x: void 0 }).match(/"(?:[^"\\]|\\.)*"/g)?.map((one) => JSON.parse(one))
  );
  const alone = files.map((one) => one.path).filter((path3) => cards.has(path3) && !used.has(path3));
  return [
    [base, files.map((one) => one.path).filter((path3) => !alone.includes(path3))],
    [CARDS, alone]
  ];
}
var list = (one) => typeof one === "string" ? [one] : Object.values(one ?? {});
var thing = (value) => value !== null && typeof value === "object";
function withWhatCame(now, was) {
  const strange2 = new Set(
    checkShape(was).filter(({ code }) => code === "shape_unknown_field").map(({ place }) => place)
  );
  const walk = (a, b, place) => {
    for (const [key, value] of Object.entries(b)) {
      const at = `${place}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;
      if (!Object.hasOwn(a, key)) {
        if (!Array.isArray(a) && (key === "x" || strange2.has(at) || place.endsWith("/x"))) a[key] = structuredClone(value);
      } else if (thing(value) && thing(a[key])) {
        const [one, other] = [a[key], value];
        if (!Array.isArray(b) || one.id === other.id && alike(one.file, other.file)) walk(one, other, at);
      }
    }
  };
  const { fronts: _cards, ...notes } = was.x ?? {};
  const out2 = structuredClone(now);
  walk(out2, { ...was, x: thing(was.x) && !Array.isArray(was.x) ? notes : was.x }, "");
  if (alike(out2.x, {}) || out2.x === void 0) delete out2.x;
  return out2;
}
async function cameIn(root, hash) {
  let base;
  let text3;
  let manifest;
  try {
    ({ base, manifest: text3 } = JSON.parse(await readFile4(join5(root, CAME), "utf8")));
    manifest = JSON.parse(text3);
  } catch {
    return null;
  }
  const [, [, cards]] = placesOf(manifest, base);
  const at = (path3) => (cards.includes(path3) ? CARDS : base) + path3;
  const files = new Map(manifest.files.map((one) => [at(one.path), one]));
  const long = /* @__PURE__ */ new Map();
  for (const one of [
    ...Object.values(manifest.clips ?? {}),
    ...Object.values(manifest.music ?? {}),
    ...Object.values(manifest.sounds ?? {}).flat()
  ])
    if (one.seconds) long.set(base + one.file, one.seconds);
  const known = /* @__PURE__ */ new Map();
  const same = (name) => {
    const one = files.get(name);
    if (!one) return Promise.resolve(false);
    if (!known.has(name))
      known.set(
        name,
        stat2(join5(root, name)).then(
          async ({ size: size2 }) => size2 === one.bytes && await hash(name) === one.sha256,
          () => false
        )
      );
    return known.get(name);
  };
  const own3 = manifest.languages.default;
  const first = /* @__PURE__ */ new Map();
  for (const { file, video } of Object.values(manifest.pictures ?? {}).flat())
    if (typeof video === "object")
      for (const [tag, name] of Object.entries(video))
        first.set(base + name, base + (typeof file === "string" ? file : file[tag] ?? file[own3]));
  const cover = manifest.cover && {
    item: base + (list(manifest.cover).length > 1 ? manifest.cover[own3] ?? list(manifest.cover)[0] : list(manifest.cover)[0])
  };
  const told3 = new Set(Object.values(manifest.pictures ?? {}).flatMap((all) => all.map(({ alt }) => JSON.stringify(alt))));
  return {
    told: (alt) => told3.has(JSON.stringify(alt)),
    /** It lies there as it came. */
    same,
    at,
    file: (name) => ({ path: files.get(name).path, ...long.has(name) ? { seconds: long.get(name) } : {} }),
    /** The picture this film of the project came with; undefined: it is another film, or the same in every language. */
    first: (name) => first.get(name),
    cover,
    fronts: manifest.x?.fronts ?? null,
    /** The manifest that goes out, with what of the one that came nobody here knows. */
    whole: (now) => withWhatCame(now, manifest),
    /** The caption file it came with, when these are its words; null: they are others. */
    async captions(id, tag, cues) {
      const { [id]: clip2 } = manifest.clips ?? {};
      const name = clip2?.captions?.[tag];
      if (!name || !await same(base + name)) return null;
      const data = await readFile4(join5(root, base + name));
      const words5 = saidOf({ captions: { [tag]: name } }, /* @__PURE__ */ new Map([[name, data.toString("utf8")]]), own3).said[tag];
      const bare2 = (all) => all.map(({ start, end, text: said2 }) => [start, end, said2]);
      return alike(bare2(words5), bare2(cues)) ? { name, data } : null;
    },
    /** The text it came with, when this one says the same; else null. How long a way through it is may have been counted another way. */
    unchanged(now) {
      const plain5 = ({ seconds: _long, files: all, ...rest2 }) => ({
        ...rest2,
        files: Object.fromEntries(all.map(({ path: path3, sha256 }) => [path3, sha256]))
      });
      return alike(plain5(now), plain5(manifest)) ? text3 : null;
    }
  };
}

// plugins/story/pack/pack.mjs
var MANIFEST = "manifest.json";
var own2 = (map, key) => map && Object.hasOwn(map, key) ? map[key] : void 0;
var PackError = class extends Error {
  constructor(code, detail = "", findings2 = []) {
    super(detail || code);
    this.code = code;
    this.findings = findings2;
  }
};
var without2 = (thing2, keep = null) => {
  if (!thing2 || typeof thing2 !== "object" || Array.isArray(thing2)) return thing2;
  const { x, ...rest2 } = thing2;
  const kept = keep?.(x);
  return kept ? { ...rest2, x: kept } : rest2;
};
var each = (map, change) => Object.fromEntries(Object.entries(map).map(([key, value]) => [key, change(value)]));
var condition = (one) => {
  const { all, any, not, ...rest2 } = without2(one);
  return {
    ...rest2,
    ...all ? { all: all.map(condition) } : {},
    ...any ? { any: any.map(condition) } : {},
    ...not ? { not: condition(not) } : {}
  };
};
var path = (one) => Object.fromEntries(
  Object.entries(without2(one)).map(([key, value]) => [
    key,
    key === "do" && Array.isArray(value) ? value.map((change) => without2(change)) : key === "if" ? condition(value) : value
  ])
);
var memory = (x) => {
  const name = typeof x?.name === "string" ? x.name : void 0;
  const values = x?.values && typeof x.values === "object" ? Object.fromEntries(Object.entries(x.values).filter(([, word]) => typeof word === "string")) : void 0;
  return name || values ? { ...name ? { name } : {}, ...values ? { values } : {} } : null;
};
var persons = (x) => Array.isArray(x?.people) && x.people.length ? { people: x.people.filter((name) => typeof name === "string") } : null;
function node(one) {
  const bare2 = path(one);
  const kept = persons(one.x);
  if (kept) bare2.x = kept;
  if (Array.isArray(bare2.options)) bare2.options = bare2.options.map(path);
  if (Array.isArray(bare2.cases)) bare2.cases = bare2.cases.map(path);
  if (Array.isArray(bare2.remarks)) bare2.remarks = bare2.remarks.map(path);
  if (bare2.timeout) bare2.timeout = path(bare2.timeout);
  if (bare2.outcomes) bare2.outcomes = each(bare2.outcomes, path);
  if (bare2.fallback) bare2.fallback = without2(bare2.fallback);
  return bare2;
}
var asked = (one, into) => {
  for (const part2 of [...one.all ?? [], ...one.any ?? [], ...one.not ? [one.not] : []]) asked(part2, into);
  for (const name of [one.visited, one.picked]) if (name !== void 0) into.add(name.split(".")[0]);
};
function shownNodes(story) {
  const keep = /* @__PURE__ */ new Set();
  const todo = [story.start];
  while (todo.length)
    for (const id of reachable2({ ...story, start: todo.pop() }))
      if (!keep.has(id)) {
        keep.add(id);
        const names = /* @__PURE__ */ new Set();
        const it = story.nodes[id];
        for (const part2 of [...it.options ?? [], ...it.cases ?? [], ...it.remarks ?? []]) if (part2.if) asked(part2.if, names);
        todo.push(...names);
      }
  return Object.fromEntries(Object.entries(story.nodes).filter(([id]) => keep.has(id)));
}
function published(story) {
  const {
    format: _f,
    formatVersion: _v,
    studio: _s,
    storyId: _i,
    cover: _c,
    clips: _l,
    files: _o,
    notes: _n,
    seconds: _t,
    x: _x,
    ...rest2
  } = story;
  const out2 = { format: "interactive-story", formatVersion: 1, ...rest2 };
  for (const field of ["series", "episode", "languages", "credits"]) if (out2[field]) out2[field] = without2(out2[field]);
  if (out2.parents) out2.parents = out2.parents.map((one) => without2(one));
  if (out2.variables) out2.variables = each(out2.variables, (one) => without2(one, memory));
  out2.nodes = each(shownNodes(story), node);
  return out2;
}
function looksOf(cut) {
  const own3 = Object.fromEntries(
    (cut.captions ?? []).flatMap(({ look }, n) => {
      const safe = core.safeLook(look);
      return safe ? [[n + 1, safe]] : [];
    })
  );
  const all = core.safeLook(cut.look);
  return all || Object.keys(own3).length ? { captionLook: { ...all ? { all } : {}, ...Object.keys(own3).length ? { own: own3 } : {} } } : {};
}
var heardIn = ({ language: language2, music }) => ({ ...language2 ? { spoken: language2 } : {}, ...music ? { music: true } : {} });
var withLength = async (one) => {
  const seconds = /\.(mp4|m4a)$/.test(one.name) ? await secondsIn(one.file) : null;
  return seconds ? { ...one, seconds } : one;
};
var listed = ({ name, bytes, sha256, seconds }) => ({ path: name, bytes, sha256, ...seconds ? { seconds } : {} });
var THINKS = 5;
function lengthOf(story, clips, voices) {
  const { routes } = core.enumerateRoutes(story, clips, voices);
  if (!routes.length || routes.some((one) => one.seconds === null)) return null;
  const all = routes.map(
    (one) => one.seconds - one.nodes.reduce((sum, id) => {
      const { kind, timer } = story.nodes[id];
      return sum + (kind === "choice" && timer > THINKS ? timer - THINKS : 0);
    }, 0)
  );
  return { seconds: [Math.min(...all), Math.max(...all)].map((n) => Math.max(1, Math.round(n))) };
}
var LOOK = 1024 * 1024;
function hashOf(file) {
  return new Promise((done, fail) => {
    const hash = createHash2("sha256");
    let bytes = 0;
    createReadStream(file, { highWaterMark: LOOK }).on("data", (data) => {
      hash.update(data);
      bytes += data.length;
    }).on("error", fail).on("end", () => done({ sha256: hash.digest("hex"), bytes }));
  });
}
var MADE = /(?:^|[-/\\])([0-9a-f]{12})\.(jpg|m4a|mp4)$/;
async function asItIs(file, kind, sha256, bytes) {
  const found = MADE.exec(file);
  if (!found || !sha256.startsWith(found[1]) || found[2] !== { picture: "jpg", face: "jpg", moving: "mp4", voice: "m4a", sound: "m4a", music: "m4a", quiet: "m4a" }[kind.split(" ")[0]])
    return false;
  if (found[2] === "jpg") {
    if (bytes > 3 * LOOK) return false;
    const data = await readFile5(file);
    if (data.readUInt16BE(0) !== 65496) return false;
    for (let at = 2; at + 4 < data.length; at += 2 + data.readUInt16BE(at + 2)) {
      if (data[at] !== 255) return false;
      const mark = data[at + 1];
      if (mark === 218) return true;
      if (mark === 225 || mark === 237 || mark === 254) return false;
    }
    return false;
  }
  const outer = await boxes(file);
  const index = outer.find(([name]) => name === "moov");
  const names = outer.map(([name]) => name);
  if (!index || names.includes("uuid") || names.indexOf("moov") > names.indexOf("mdat")) return false;
  const handle = await open3(file, "r");
  try {
    const data = Buffer.alloc(index[2]);
    await handle.read(data, 0, data.length, index[1]);
    const at = data.indexOf("udta");
    if (at < 0 || at === data.lastIndexOf("udta") && data.readUInt32BE(at - 4) === 61) return !data.includes("mdta");
  } finally {
    await handle.close();
  }
  return Object.keys((await probe(file)).tags).every(
    (name) => /^(major_brand|minor_version|compatible_brands|aigc|copyright)$/i.test(name)
  );
}
var Shelf = class {
  constructor(folder) {
    this.folder = folder;
    this.file = join6(folder, "made.json");
    this.made = {};
    this.seen = {};
    this.speed = null;
    this.used = /* @__PURE__ */ new Set();
  }
  async read() {
    try {
      const kept = JSON.parse(await readFile5(this.file, "utf8"));
      if (kept.recipe === RECIPE) {
        this.made = kept.made ?? {};
        this.seen = kept.seen ?? {};
      }
      this.speed = kept.speed ?? null;
    } catch {
    }
    return this;
  }
  /** What stands in a file, known again by its size and date. */
  async hash(root, name) {
    const at = join6(root, name);
    const { size: size2, mtimeMs } = await stat3(at);
    const known = this.seen[name];
    if (known?.[0] === size2 && known[1] === mtimeMs) return known[2];
    const { sha256 } = await hashOf(at);
    this.seen[name] = [size2, mtimeMs, sha256];
    return sha256;
  }
  async has(key) {
    const one = own2(this.made, key);
    if (!one) return null;
    const there3 = await stat3(join6(this.folder, one.file)).catch(() => null);
    if (there3?.size !== one.bytes || Math.abs(there3.mtimeMs - one.at) > 2) return null;
    this.used.add(key);
    return one;
  }
  async write() {
    await mkdir4(this.folder, { recursive: true });
    const part2 = `${this.file}.${process.pid}`;
    await writeFile4(part2, JSON.stringify({ recipe: RECIPE, speed: this.speed, made: this.made, seen: this.seen }));
    await rename2(part2, this.file);
  }
  /** What this story has not used this time goes. */
  async tidy() {
    this.made = Object.fromEntries(Object.entries(this.made).filter(([key]) => this.used.has(key)));
    const kept = new Set(Object.values(this.made).map((one) => one.file));
    for (const name of await readdir2(this.folder).catch(() => []))
      if (!kept.has(name) && name !== "made.json") await rm(join6(this.folder, name), { force: true });
  }
};
var EFFORT = { picture: 1, face: 1, moving: 4, voice: 2, sound: 2, music: 8, clip: 30, frame: 2 };
var stays = (one) => one.came || !one.area && !one.of && MADE.test(one.name);
var weight = (one) => EFFORT[one.kind.split(" ").at(-1)] * (stays(one) ? 0.05 : 1);
var PACE = 0.05;
var SIZE = { picture: 115e3, face: 25e3, moving: 9e5, voice: 45e3, sound: 45e3, music: 7e5 };
async function wishes(root, story, nodes, came) {
  const inside2 = resolve(root);
  const list2 = /* @__PURE__ */ new Map();
  const left = [];
  const there3 = /* @__PURE__ */ new Map();
  const file = async (name) => {
    if (typeof name !== "string") return false;
    if (!there3.has(name)) {
      const at = resolve(root, name);
      there3.set(name, at.startsWith(inside2 + sep) && Boolean((await stat3(at).catch(() => null))?.isFile()));
    }
    return there3.get(name);
  };
  const need = async (kind, name, more = {}) => {
    if (!await file(name)) return null;
    const role = kind.split(" ").at(-1);
    if (role !== "face" && !more.area && !more.of && await came?.same(name)) more = { ...more, came: came.file(name) };
    const key = JSON.stringify([kind, name, more.prefix ?? "", more.area ?? null]);
    if (!list2.has(key)) list2.set(key, { kind, name, ...more });
    return key;
  };
  const quiet2 = new Set(story.studio.quiet ?? []);
  const heard = (kind, name, prefix) => need(quiet2.has(name) ? `quiet ${kind}` : kind, name, { prefix });
  const language2 = story.languages.default;
  const pictured = async (one, face) => {
    const area = one.area;
    const moves = !face && one.video && await file(one.video);
    const entry = { still: {}, moves: {} };
    for (const [tag, name] of [[language2, moves ? one.video : one.item], ...Object.entries(one.items ?? {})]) {
      const video = /\.(mp4|mov|webm|m4v)$/i.test(name);
      const key = video ? await need("moving", name, { area }) : null;
      if (video) {
        if (key) {
          if (!face) entry.moves[tag] = key;
          const still2 = tag === language2 ? one.item : came?.first(name);
          entry.still[tag] = await need(face ? "face" : "picture", name, {
            of: key,
            area,
            instead: still2,
            ...still2 && !face && !area && still2 !== name && await came?.same(name) && await came.same(still2) ? { came: came.file(still2) } : {}
          });
        }
      } else {
        const drawn = await need(face ? "face" : "picture", name, { area });
        if (drawn) entry.still[tag] = drawn;
      }
    }
    if (!face && core.isFilm(one.item) && entry.moves[language2]) {
      const { video, seconds } = await probe(join6(root, one.item)).catch(() => ({}));
      const long = video?.seconds ?? seconds;
      if (long) entry.stays = Math.round(long * 1e3) / 1e3;
    }
    return entry.still[language2] ? entry : null;
  };
  const openly = story.credits?.remix !== false;
  const who = openly ? await leaves(root, story.languages.default) : null;
  const records = openly ? await madeWith(root) : {};
  const shows = (one) => {
    const known = one.alt ? null : pictureOf(one.item);
    const what2 = known && who?.shows[known.key];
    return what2 ? { alt: `${one.area ? NEARER[/^zh/i.test(language2) ? "zh" : "en"] : ""}${what2}`.slice(0, 200) } : {};
  };
  const scenes = {};
  for (const [id, one] of Object.entries(nodes)) {
    const bound = own2(story.studio.clips, id) ?? {};
    const made2 = {};
    if (one.kind === "choice" || one.kind === "branch" || one.kind === "ending") {
      const key = bound.source ? await need("quiet clip", bound.source.item, { prefix: `${id}-` }) : null;
      if (key) scenes[id] = { clip: key };
      else if (bound.source) left.push({ scene: id, what: "clip", count: 1 });
      continue;
    }
    const cut = one.kind === "scene" ? core.cutOf(story, id) : null;
    const film = cut && await need(bound.source && !quiet2.has(bound.source.item) ? "clip" : "quiet clip", cut.item, { prefix: `${id}-` });
    if (cut && !film) left.push({ scene: id, what: "clip", count: 1 });
    if (one.kind === "scene" && bound.source && !film) {
      const key = await need(quiet2.has(bound.source.item) ? "quiet clip" : "clip", bound.source.item, { prefix: `${id}-` });
      const rest2 = bound.source.more?.length ?? 0;
      if (key) scenes[id] = { clip: key };
      if (!key || rest2) left.push({ scene: id, what: "clip", count: rest2 + (key ? 0 : 1) });
      if (key) continue;
    }
    if (film) {
      scenes[id] = { clip: film, cut };
      if (!Object.entries(bound.voices ?? {}).some(([tag, lines]) => tag !== cut.language && Object.keys(lines).length)) continue;
    }
    const pictures = [];
    let missing = 0;
    let moment = null;
    for (const said2 of (bound.pictures ?? []).slice(0, one.kind === "scene" ? void 0 : 1)) {
      const { item: _i, items: _o, video: _v, area: _a, ...when } = said2;
      if (!openly && !came?.told(when.alt)) delete when.alt;
      const drawn = await pictured(said2, one.kind !== "scene");
      if (drawn) {
        if (!pictures.length && missing) moment = true;
        const { stays: stays2, ...files } = drawn;
        pictures.push({ ...files, when: { ...when, ...shows(said2), ...stays2 ? { stays: Math.min(stays2, core.LIMITS.stays) } : {} } });
      } else missing += 1;
    }
    if (pictures.length) {
      delete pictures[0].when.from;
      if (moment) delete pictures[0].when.at;
    }
    if (one.kind !== "scene") {
      if (pictures.length) scenes[id] = { pictures };
      continue;
    }
    if (missing) left.push({ scene: id, what: "picture", count: missing });
    else if (!pictures.length) left.push({ scene: id, what: "pictures", count: 0 });
    if (!pictures.length) continue;
    made2.pictures = pictures;
    const sounds = [];
    for (const { item, ...when } of bound.sounds ?? []) {
      const key = when.loop ? await need("quiet music", item, { prefix: "place-" }) : await heard("sound", item, `${id}-`);
      if (key) sounds.push({ key, when });
      else left.push({ scene: id, what: "sound", count: 1 });
    }
    if (sounds.length) made2.sounds = sounds;
    const voices = {};
    let silent = 0;
    for (const [tag, lines] of Object.entries(bound.voices ?? {})) {
      if (film && tag === cut.language) continue;
      const text3 = typeof one.text === "object" && one.text ? own2(one.text, tag) : tag === language2 ? one.text : void 0;
      const before = earlierVoices2(story, id, tag);
      const list_ = [];
      for (const { whole } of linesOf3(text3 ?? "")) {
        const name = own2(lines, whole) ?? (isSeen2(whole) ? void 0 : own2(lines, own2(before, whole)));
        const key = name === void 0 ? null : await heard("voice", name, `${id}-`);
        if (name !== void 0 && !key) silent += 1;
        list_.push(key);
      }
      if (list_.some(Boolean)) voices[tag] = list_;
    }
    if (silent) left.push({ scene: id, what: "voice", count: silent });
    if (Object.keys(voices).length) made2.voices = voices;
    scenes[id] = { ...scenes[id], ...made2 };
  }
  const music = {};
  for (const name of new Set(
    Object.values(nodes).flatMap((one) => one.kind === "scene" && one.music && one.music !== "silence" ? [one.music] : [])
  )) {
    const item = own2(story.studio.music, name)?.item;
    const key = item ? await need(quiet2.has(item) || !pieceOf(item) ? "quiet music" : "music", item, { prefix: `${name}-` }) : null;
    if (key) music[name] = key;
    else if (item) left.push({ scene: null, what: "music", count: 1 });
  }
  const chosen = story.studio.cover;
  let cover = chosen?.item ? await pictured(chosen, false) : null;
  const from = !cover && (chosen?.node && scenes[chosen.node] ? chosen.node : scenes[story.start] ? story.start : Object.keys(scenes).find((id) => nodes[id].kind === "scene"));
  if (!cover && from) {
    if (scenes[from].pictures) cover = scenes[from].pictures[0];
    else {
      const name = list2.get(scenes[from].clip).name;
      list2.set("cover", { kind: "frame", name });
      cover = { still: { [language2]: "cover" } };
    }
  }
  const faces = {};
  for (const [name, file_] of Object.entries(who?.faces ?? {})) faces[name] = await need("picture", file_);
  const front = came && !from && came.fronts && isDeepStrictEqual({ item: chosen?.item }, came.cover) ? came.fronts : null;
  const fronts = {};
  for (const [name, file_] of Object.entries(front ?? {})) {
    const keys = {};
    for (const [tag, one] of typeof file_ === "string" ? [["", file_]] : Object.entries(file_)) {
      const item = came.at(one);
      const key = await came.same(item) && await need(/\.mp4$/.test(one) ? "quiet clip" : "picture", item);
      if (key) keys[tag] = key;
    }
    if (Object.keys(keys).length) fronts[name] = typeof file_ === "string" ? keys[""] : keys;
  }
  return {
    list: list2,
    scenes,
    music,
    cover,
    fronts,
    left,
    notes: who && Object.values(faces).every(Boolean) ? { ...who.notes, faces } : null,
    records
  };
}
async function planned(root, story, keep) {
  const shelf = await new Shelf(keep).read();
  const body = published(story);
  const came = await cameIn(root, (name) => shelf.hash(root, name));
  const wish = await wishes(root, story, body.nodes, came);
  for (const one of wish.list.values())
    one.key = [
      one.kind,
      one.prefix ?? "",
      await shelf.hash(root, one.name),
      one.area ? one.area.map((share) => share.toFixed(4)).join() : "",
      one.of ? "first" : "",
      ...one.came ? [one.came.path] : []
    ].join("|");
  const todo = [];
  let bytes = 0;
  let effort = 0;
  const met = /* @__PURE__ */ new Set();
  for (const [key, one] of wish.list) {
    if (met.has(one.key)) continue;
    met.add(one.key);
    one.had = await shelf.has(one.key);
    const { size: size2 } = await stat3(join6(root, one.name));
    bytes += one.had?.bytes ?? (stays(one) || one.kind.endsWith("clip") ? size2 : Math.min(SIZE[one.kind.split(" ").at(-1)] ?? 115e3, size2));
    if (!one.had) {
      todo.push(key);
      effort += weight(one);
    }
  }
  const count3 = (kinds) => new Set([...wish.list.values()].filter((one) => kinds.includes(one.kind.split(" ").at(-1))).map((one) => one.key)).size;
  return {
    shelf,
    body,
    came,
    wish,
    todo,
    effort,
    plan: {
      bytes: Math.round(bytes + 9e5),
      seconds: Math.ceil(effort * (shelf.speed ?? PACE) + 1),
      left: wish.left,
      counts: { pictures: count3(["picture"]), moving: count3(["moving"]), voices: count3(["voice"]), music: count3(["music"]) }
    }
  };
}
function problems(story) {
  return checkShape2({ ...published(story), storyId: "aaaa", clips: {}, files: [] }, { published: true }).filter(
    (one) => one.level === "error" && one.code !== "shape_text_length"
  );
}
async function pack({
  root,
  story: given,
  me = null,
  keep,
  signal,
  progress = () => {
  },
  jobs = Math.max(2, Math.min(6, availableParallelism() - 2)),
  again = true
}) {
  const story = await numbered(root, await leaving(root, given, me));
  const wrong2 = problems(story);
  if (wrong2.length) throw new PackError("story_open", wrong2[0].code, wrong2);
  const { closed } = signed(given, me);
  if (closed) throw new PackError("closed", `${closed} has not agreed to changes`);
  await mkdir4(keep, { recursive: true });
  const { shelf, body, came, wish, todo, effort, plan } = await planned(root, story, keep);
  const { list: list2, scenes, music, cover, fronts, left } = wish;
  await run("ffmpeg", ["-hide_banner", "-version"], signal);
  const began = performance.now();
  let done = 0;
  const speed = shelf.speed ?? PACE;
  const result = /* @__PURE__ */ new Map();
  let count3 = 0;
  const tell = () => {
    const gone = (performance.now() - began) / 1e3;
    const pace = done > Math.min(40, effort / 4) ? gone / done : speed;
    progress({ done, of: effort, seconds: Math.max(0, Math.ceil((effort - done) * pace)) });
  };
  const make = async (one) => {
    const kind = one.kind.split(" ").at(-1);
    const quiet2 = one.kind.startsWith("quiet ");
    const from = join6(root, one.name);
    const out2 = join6(keep, `.part-${process.pid}-${count3 += 1}`);
    let more = {};
    try {
      const { size: size2 } = await stat3(from);
      const sha256 = await shelf.hash(root, one.name);
      const first = one.of ? list2.get(one.of) : null;
      const still2 = first && again && one.instead && /^images\//.test(one.instead.split("/").slice(-2).join("/")) ? join6(root, one.instead) : null;
      if (one.came) {
        await copyFile(join6(root, came.at(one.came.path)), out2, constants.COPYFILE_FICLONE);
        if (["music", "voice", "clip"].includes(kind))
          more = { seconds: one.came.seconds ?? Number((await probe(from, signal)).seconds.toFixed(3)) };
      } else if (still2 && await asItIs(from, "moving", sha256, size2) && await stat3(still2).catch(() => null) && await asItIs(still2, "picture", await shelf.hash(root, one.instead), (await stat3(still2)).size))
        await copyFile(still2, out2, constants.COPYFILE_FICLONE);
      else if (again && !one.area && !first && kind !== "face" && await asItIs(from, one.kind, sha256, size2)) {
        await copyFile(from, out2, constants.COPYFILE_FICLONE);
        if (kind === "music" || kind === "voice") more = { seconds: Number((await probe(from, signal)).audio.seconds.toFixed(6)) };
      } else if (first)
        await firstFrame(join6(keep, (await result.get(first.key)).file), out2, { side: kind === "face" ? FACE_SIDE : void 0, signal });
      else if (kind === "picture" || kind === "face")
        await picture(from, out2, { side: kind === "face" ? FACE_SIDE : void 0, area: one.area, signal });
      else if (kind === "moving") await moving(from, out2, { area: one.area, signal });
      else if (kind === "frame") {
        const { seconds } = await probe(from, signal);
        await frameAt(from, out2, Math.min(1, (seconds ?? 0) / 2), signal);
      } else if (kind === "clip") more = await clip(from, out2, { quiet: quiet2, signal });
      else more = await sound(from, out2, { kind, quiet: quiet2, signal });
      const { sha256: hash, bytes } = await hashOf(out2);
      const [folder, ending2] = kind === "picture" || kind === "face" || kind === "frame" ? ["images", "jpg"] : kind === "moving" || kind === "clip" ? ["clips", "mp4"] : ["audio", "m4a"];
      const name = one.came?.path ?? `${folder}/${kind === "frame" ? "cover" : `${one.prefix ?? ""}${hash.slice(0, 12)}`}.${ending2}`;
      const file = name.replace(/\//g, "-");
      await rename2(out2, join6(keep, file));
      const made3 = { path: name, file, bytes, sha256: hash, at: (await stat3(join6(keep, file))).mtimeMs, ...more };
      shelf.made[one.key] = made3;
      shelf.used.add(one.key);
      done += weight(one);
      tell();
      return made3;
    } catch (error) {
      await rm(out2, { force: true });
      if (error instanceof MediaError && error.code !== "no_ffmpeg") throw Object.assign(error, { name: "MediaError", source: one.name });
      throw error;
    }
  };
  const firstOnes = [...list2.values()].sort(
    (a, b) => Number(Boolean(a.of)) - Number(Boolean(b.of)) || EFFORT[b.kind.split(" ").at(-1)] - EFFORT[a.kind.split(" ").at(-1)]
  );
  const stop = new AbortController();
  const both = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  signal = both;
  tell();
  const waiting = [];
  for (const one of firstOnes)
    if (!result.has(one.key)) {
      if (one.had) result.set(one.key, Promise.resolve(one.had));
      else {
        let settle;
        result.set(
          one.key,
          new Promise((yes, no) => {
            settle = [yes, no];
          })
        );
        result.get(one.key).catch(() => {
        });
        waiting.push([one, settle]);
      }
    }
  const worker = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [one, [yes, no]] = next;
      try {
        both.throwIfAborted();
        yes(await make(one));
      } catch (error) {
        no(error);
        throw error;
      }
    }
  };
  try {
    await Promise.all(
      Array.from(
        { length: jobs },
        () => worker().catch((error) => {
          waiting.length = 0;
          if (!stop.signal.aborted) stop.abort(error);
          throw error;
        })
      )
    );
  } catch (error) {
    await shelf.write().catch(() => {
    });
    throw stop.signal.reason ?? error;
  }
  if (effort > 30) shelf.speed = Number(((performance.now() - began) / 1e3 / effort).toFixed(4));
  const files = /* @__PURE__ */ new Map();
  const used = async (key) => {
    const one = await result.get(list2.get(key).key);
    files.set(one.path, one);
    return one;
  };
  const named = async (keys) => {
    const out2 = {};
    for (const [tag, key] of Object.entries(keys)) out2[tag] = (await used(key)).path;
    return Object.keys(out2).length > 1 ? out2 : Object.values(out2)[0];
  };
  const each_ = async (keys) => {
    const out2 = {};
    for (const [tag, key] of Object.entries(keys)) out2[tag] = (await used(key)).path;
    return out2;
  };
  const language2 = story.languages.default;
  const parts = { clips: {}, pictures: {}, music: {}, sounds: {}, voices: {} };
  const texts = [];
  for (const [id, one] of Object.entries(scenes)) {
    if (one.clip) {
      const made3 = await used(one.clip);
      const captions = {};
      const { source } = own2(story.studio.clips, id) ?? {};
      const brought = one.cut ? null : source?.said && { captions: source.said[source.language ?? language2], look: source.look };
      for (const [tag, cues] of Object.entries(
        brought || one.cut ? core.clipCaptions(story, id) : core.saidCaptions(body.nodes[id].text, language2, { seconds: made3.seconds, names: core.namesIn?.(body) })
      )) {
        const kept = await came?.captions(id, tag, cues);
        if (!kept && !cues.length) continue;
        const { name, data } = kept ?? { name: `subs/${id}-${tag}.vtt`, data: Buffer.from(vtt(cues)) };
        if (!texts.some((one2) => one2.name === name)) texts.push({ name, data });
        captions[tag] = name;
      }
      parts.clips[id] = {
        file: made3.path,
        seconds: made3.seconds,
        ...Object.keys(captions).length ? { captions } : {},
        ...one.cut || source ? heardIn(core.clipHeard(story, id)) : {},
        ...one.cut || brought ? looksOf(one.cut ?? brought) : {}
      };
    }
    if (one.pictures) {
      const shown = [];
      for (const { still: still2, moves, when } of one.pictures) {
        const video = Object.keys(moves).length ? await named(moves) : null;
        shown.push({
          file: await named(still2),
          ...video && (typeof video === "object" || own2(moves, language2)) ? { video } : {},
          ...when
        });
      }
      parts.pictures[id] = shown;
    }
    if (one.sounds)
      parts.sounds[id] = await Promise.all(
        one.sounds.map(async ({ key, when }) => {
          const made3 = await used(key);
          return { file: made3.path, ...when, ...when.loop ? { seconds: made3.seconds } : {} };
        })
      );
    if (one.voices) {
      parts.voices[id] = {};
      for (const [tag, keys] of Object.entries(one.voices))
        parts.voices[id][tag] = await Promise.all(keys.map(async (key) => key && (await used(key)).path));
    }
  }
  for (const [name, key] of Object.entries(music)) {
    const made3 = await used(key);
    parts.music[name] = { file: made3.path, seconds: made3.seconds };
  }
  const front = cover ? await named(cover.still) : null;
  const cards = {};
  for (const [name, keys] of Object.entries(fronts)) cards[name] = typeof keys === "string" ? (await used(keys)).path : await each_(keys);
  const { faces, ...told3 } = wish.notes ?? {};
  const cast = faces && await Promise.all(told3.cast.map(async (one) => faces[one.name] ? { ...one, picture: (await used(faces[one.name])).path } : one));
  const there3 = [];
  for (const { name, instead, key } of [...list2.values()].toSorted((a, b) => Boolean(b.area) - Boolean(a.area))) {
    const one = name && key ? await result.get(key) : null;
    if (one && files.has(one.path)) there3.push([/^images\//.test(one.path) ? instead ?? name : name, one.path]);
  }
  const how = madeIn(wish.records, there3);
  const notes = faces || how ? { ...told3, ...cast ? { cast } : {}, ...how ? { x: { made: how } } : {} } : null;
  const all = [
    ...await Promise.all(
      [...files.values()].map(({ path: name, file, bytes, sha256 }) => withLength({ name, file: join6(keep, file), bytes, sha256 }))
    ),
    ...texts.map(({ name, data }) => ({ name, data, bytes: data.length, sha256: createHash2("sha256").update(data).digest("hex") }))
  ].sort((a, b) => a.name < b.name ? -1 : 1);
  const spoken = {};
  for (const [id, one] of Object.entries(scenes))
    for (const [tag, keys] of Object.entries(one.voices ?? {})) {
      const text4 = body.nodes[id].text;
      const lines = linesOf3((typeof text4 === "string" ? text4 : text4?.[tag]) ?? "");
      for (const [n, key] of keys.entries())
        if (key && lines[n])
          ((spoken[id] ??= {})[tag] ??= {})[lines[n].whole] = (await used(key)).seconds ?? core.readingSeconds(lines[n].whole);
    }
  for (const [id, one] of Object.entries(scenes)) {
    const text4 = body.nodes[id].text;
    const lines = linesOf3((typeof text4 === "string" ? text4 : text4?.[language2]) ?? "");
    for (const { when } of one.pictures ?? []) {
      const line = when.stays && lines[(when.from ?? 1) - 1];
      if (line) {
        const mine = (spoken[id] ??= {})[language2] ??= {};
        mine[line.whole] = Math.max(mine[line.whole] ?? 0, when.stays - core.AFTER_VOICE_SECONDS);
      }
    }
  }
  const long = lengthOf(
    body,
    Object.fromEntries(
      await Promise.all(
        Object.entries(scenes).filter(([, one]) => one.clip).map(async ([id, one]) => [id, { seconds: (await used(one.clip)).seconds }])
      )
    ),
    spoken
  );
  const names = [...body.credits?.sources ?? [], ...forPlayer(sourcesOf(root, story), body.languages.default)].filter(
    (one, n, list3) => list3.findIndex((other) => other.url === one.url && other.name === one.name) === n
  );
  const made2 = {
    ...body,
    ...names.length ? { credits: { ...body.credits, sources: names } } : {},
    ...notes ? { notes } : {},
    ...long,
    storyId: story.storyId,
    clips: parts.clips,
    ...Object.fromEntries(
      ["pictures", "music", "sounds", "voices"].flatMap((what2) => Object.keys(parts[what2]).length ? [[what2, parts[what2]]] : [])
    ),
    files: all.map(listed),
    ...front ? { cover: front } : {},
    ...Object.keys(cards).length ? { x: { fronts: cards } } : {}
  };
  const manifest = came?.whole(made2) ?? made2;
  const text3 = came?.unchanged(manifest) ?? `${JSON.stringify(manifest, null, 1)}
`;
  const bad = checkShape2(manifest, { published: true, bytes: Buffer.byteLength(text3) }).filter((one) => one.level === "error");
  if (bad.length) throw new PackError("package_wrong", `${bad[0].code} ${bad[0].place ?? bad[0].path ?? ""}`, bad);
  await shelf.tidy();
  await shelf.write();
  return {
    manifest,
    text: text3,
    files: all,
    left,
    made: todo.length,
    plan,
    seconds: (performance.now() - began) / 1e3,
    bytes: all.reduce((sum, one) => sum + one.bytes, Buffer.byteLength(text3))
  };
}
var stamp = (seconds) => {
  const ms = Math.round(seconds * 1e3);
  const two2 = (value) => String(value).padStart(2, "0");
  return `${two2(Math.floor(ms / 36e5))}:${two2(Math.floor(ms / 6e4) % 60)}:${two2(Math.floor(ms / 1e3) % 60)}.${String(
    ms % 1e3
  ).padStart(3, "0")}`;
};
var vtt = (cues) => `${[
  "WEBVTT",
  ...cues.map(
    (cue, at) => [
      at + 1,
      `${stamp(cue.start)} --> ${stamp(cue.end)}`,
      ...cue.text.split("\n").filter(Boolean).map((line) => line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"))
    ].join("\n")
  )
].join("\n\n")}
`;

// story-kit/src/complete.mjs
function usedFiles(story) {
  const found = /* @__PURE__ */ new Set();
  const add = (file) => {
    if (typeof file === "string") found.add(file);
    else if (file && typeof file === "object") Object.values(file).forEach(add);
  };
  const each3 = (map, visit) => Object.values(map && typeof map === "object" ? map : {}).forEach(visit);
  add(story.cover);
  each3(story.clips, (clip2) => {
    add(clip2?.file);
    add(clip2?.captions);
  });
  each3(
    story.pictures,
    (list2) => Array.isArray(list2) && list2.forEach((one) => {
      add(one?.file);
      add(one?.video);
    })
  );
  each3(story.music, (loop) => add(loop?.file));
  each3(story.sounds, (list2) => Array.isArray(list2) && list2.forEach((one) => add(one?.file)));
  if (Array.isArray(story.notes?.cast)) story.notes.cast.forEach((one) => add(one?.picture));
  each3(story.voices, (languages) => each3(languages, (lines) => Array.isArray(lines) && lines.forEach(add)));
  return [...found];
}
function idFrom(place) {
  let hash = 0xcbf29ce484222325n;
  for (const sign of place) hash = BigInt.asUintN(64, (hash ^ BigInt(sign.codePointAt(0))) * 0x100000001b3n);
  return Array.from({ length: 10 }, (_, at) => "abcdefghijklmnopqrstuvwxyz234567"[Number(hash >> BigInt(at * 5) & 31n)]).join("");
}
function completed(story, place, sizes = usedFiles(story).map((path3) => ({ path: path3, bytes: 1, sha256: "0".repeat(64) }))) {
  return { ...story, storyId: story.storyId ?? idFrom(place), clips: story.clips ?? {}, files: story.files ?? sizes };
}
function leaving2(story) {
  const { notes, ...rest2 } = story;
  return rest2.credits?.remix === true && notes ? story : rest2;
}
var inPage = (code) => code.replace(/<(?=\/script|!--)/gi, "\\u003c");

// story-kit/src/judge.mjs
import {
  AFTER_VOICE_SECONDS as AFTER_VOICE_SECONDS2,
  checkShape as checkShape3,
  linesOf as linesOf4,
  packageGaps,
  storyStats,
  unknownSpeakers,
  walkStory,
  weigh,
  whoSpeaks
} from "./core.mjs";

// story-kit/src/lines.mjs
function readPlaces(text3) {
  const found = /* @__PURE__ */ new Map();
  const twice = [];
  let at = 0;
  let line = 1;
  const skip = () => {
    while (at < text3.length && /[\s,:]/.test(text3[at])) {
      if (text3[at] === "\n") line += 1;
      at += 1;
    }
  };
  const word = () => {
    const from = at;
    at += 1;
    while (text3[at] !== '"') at += text3[at] === "\\" ? 2 : 1;
    at += 1;
    return JSON.parse(text3.slice(from, at));
  };
  const value = (place) => {
    skip();
    if (!found.has(place)) found.set(place, line);
    if (text3[at] === '"') word();
    else if (text3[at] === "{") {
      at += 1;
      for (skip(); text3[at] !== "}"; skip()) {
        const here = line;
        const inner = `${place}/${word().replaceAll("~", "~0").replaceAll("/", "~1")}`;
        if (found.has(inner)) {
          twice.push({ place: inner, line: here, first: found.get(inner) });
          for (const below of [...found.keys()]) if (below.startsWith(`${inner}/`)) found.delete(below);
        }
        found.set(inner, here);
        value(inner);
      }
      at += 1;
    } else if (text3[at] === "[") {
      at += 1;
      let n = 0;
      for (skip(); text3[at] !== "]"; skip()) {
        value(`${place}/${n}`);
        n += 1;
      }
      at += 1;
    } else while (at < text3.length && !/[\s,\]}]/.test(text3[at])) at += 1;
  };
  value("");
  const lineOf = (place) => {
    for (let up = place; ; up = up.slice(0, up.lastIndexOf("/"))) {
      if (found.has(up)) return found.get(up);
      if (!up) return 1;
    }
  };
  return { lineOf, twice };
}

// story-kit/src/say.mjs
import { findingText, isNewer, pickText as pickText4 } from "./core.mjs";
var KIT = {
  en: {
    newer: "This story is written in version {version} of the format; this kit reads version 1. A newer kit reads it.",
    shape_name_twice: "\u201C{name}\u201D stands here twice, first on line {first}. A program that reads the file sees only one of the two: give one another name, or take it out.",
    near: " Did you mean \u201C{near}\u201D?",
    missing: "{path} is not there",
    kind: "{path} is not {what}",
    late: "{path} has its index at the end, so it starts late on the web. ffmpeg can move it: ffmpeg -i yours -c copy -movflags +faststart new.mp4",
    changed: "{path} has changed since `files` was written: take `files` out, or pack the story again",
    jpg: "a JPEG picture",
    png: "a PNG picture",
    webp: "a WebP picture",
    mp4: "an MP4 video; ffmpeg makes one: ffmpeg -i yours -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart new.mp4",
    m4a: "an M4A sound; ffmpeg makes one: ffmpeg -i yours -c:a aac new.m4a",
    vtt: "WebVTT captions",
    error: "error  ",
    warning: "warning",
    line: "line {n}  ",
    guessed: "Who speaks, judging by the form of the names (`people` would settle it): {names}",
    paste: "Who speaks, for you to paste into the story; leave out anyone who is not a person:",
    good: "Every path through it reaches an ending",
    partly: "So far as it was looked at, every path reaches an ending. It is too large for all of it"
  },
  zh: {
    newer: "\u6B64\u6545\u4E8B\u4F7F\u7528\u683C\u5F0F\u7684\u7B2C {version} \u7248\uFF0C\u672C\u5DE5\u5177\u53EA\u80FD\u8BFB\u53D6\u7B2C 1 \u7248\u3002\u8BF7\u4F7F\u7528\u66F4\u65B0\u7684\u7248\u672C\u3002",
    shape_name_twice: "\u201C{name}\u201D \u5728\u6B64\u51FA\u73B0\u4E24\u6B21\uFF0C\u7B2C\u4E00\u6B21\u5728\u7B2C {first} \u884C\u3002\u7A0B\u5E8F\u8BFB\u53D6\u65F6\u53EA\u4F1A\u770B\u5230\u5176\u4E2D\u4E00\u4E2A\uFF1A\u8BF7\u5C06\u5176\u4E2D\u4E00\u4E2A\u6539\u540D\u6216\u5220\u9664\u3002",
    near: "\u662F\u5426\u5E94\u4E3A \u201C{near}\u201D\uFF1F",
    missing: "\u627E\u4E0D\u5230 {path}",
    kind: "{path} \u4E0D\u662F{what}",
    late: "{path} \u7684\u7D22\u5F15\u4F4D\u4E8E\u6587\u4EF6\u672B\u5C3E\uFF0C\u5728\u7F51\u4E0A\u64AD\u653E\u65F6\u5F00\u59CB\u8F83\u6162\u3002\u53EF\u7528 ffmpeg \u79FB\u52A8\uFF1Affmpeg -i \u539F\u6587\u4EF6 -c copy -movflags +faststart new.mp4",
    changed: "{path} \u5728\u5199\u5165 `files` \u4E4B\u540E\u6709\u6539\u52A8\uFF1A\u8BF7\u5220\u9664 `files`\uFF0C\u6216\u91CD\u65B0\u6253\u5305",
    jpg: " JPEG \u56FE\u7247",
    png: " PNG \u56FE\u7247",
    webp: " WebP \u56FE\u7247",
    mp4: " MP4 \u89C6\u9891\uFF0C\u53EF\u7528 ffmpeg \u8F6C\u6362\uFF1Affmpeg -i \u539F\u6587\u4EF6 -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart new.mp4",
    m4a: " M4A \u58F0\u97F3\uFF0C\u53EF\u7528 ffmpeg \u8F6C\u6362\uFF1Affmpeg -i \u539F\u6587\u4EF6 -c:a aac new.m4a",
    vtt: " WebVTT \u5B57\u5E55",
    error: "\u9519\u8BEF",
    warning: "\u63D0\u9192",
    line: "\u7B2C {n} \u884C  ",
    guessed: "\u6839\u636E\u5199\u6CD5\u5224\u65AD\u7684\u8BF4\u8BDD\u8005\uFF08\u53EF\u7528 `people` \u5199\u660E\uFF09\uFF1A{names}",
    paste: "\u4EE5\u4E0B\u4E3A\u8BF4\u8BDD\u8005\uFF0C\u53EF\u76F4\u63A5\u7C98\u8D34\u5230\u6545\u4E8B\u4E2D\uFF1B\u8BF7\u53BB\u6389\u4E0D\u662F\u4EBA\u7269\u7684\u6761\u76EE\uFF1A",
    good: "\u6BCF\u6761\u8DEF\u7EBF\u90FD\u80FD\u5230\u8FBE\u7ED3\u5C40",
    partly: "\u5DF2\u68C0\u67E5\u7684\u90E8\u5206\u4E2D\uFF0C\u6BCF\u6761\u8DEF\u7EBF\u90FD\u80FD\u5230\u8FBE\u7ED3\u5C40\u3002\u6545\u4E8B\u8FC7\u5927\uFF0C\u672A\u80FD\u5168\u90E8\u68C0\u67E5"
  }
};
var tongue = (language2) => /^zh(?![a-z])/i.test(language2 ?? "") ? "zh" : "en";
var fill = (text3, values = {}) => text3.replace(/\{(\w+)\}/g, (whole, name) => String(values[name] ?? whole));
function sentence({ code, params = {} }, language2 = "en", story = null) {
  const kit2 = KIT[tongue(language2)];
  if (code === "shape_format" && isNewer(story)) return fill(kit2.newer, { version: story.formatVersion });
  if (code === "file") return fill(kit2[params.wrong], { ...params, what: kit2[params.what] });
  return (kit2[code] ? fill(kit2[code], params) : findingText({ code, params }, tongue(language2))) + (params.near ? fill(kit2.near, params) : "");
}
var count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
var span = (least, most, language2 = "en") => {
  const zh = language2 === "zh";
  const [seconds_, minutes] = zh ? ["\u79D2", "\u5206\u949F"] : ["seconds", "minutes"];
  const [a, b] = [least, most].map((seconds) => seconds < 90 ? [Math.round(seconds), seconds_] : [Math.round(seconds / 60), minutes]);
  return a.join() === b.join() ? b.join(" ") : `${a[1] === b[1] ? a[0] : a.join(" ")} ${zh ? "\u5230" : "to"} ${b.join(" ")}`;
};
var size = (title, stats, language2) => {
  const { scenes, choices: choices2, endings, routes: paths, routesCapped: more, minSeconds, maxSeconds } = stats;
  return language2 === "zh" ? `\u300A${title}\u300B\uFF1A${scenes} \u573A\uFF0C${choices2} \u4E2A\u9009\u62E9\uFF0C${endings} \u4E2A\u7ED3\u5C40\uFF0C${more ? "\u8D85\u8FC7 " : ""}${paths} \u6761\u8DEF\u7EBF${minSeconds ? `\uFF0C\u65F6\u957F ${span(minSeconds, maxSeconds, "zh")}` : ""}` : `${title}: ${count(scenes, "scene")}, ${count(choices2, "choice")}, ${count(endings, "ending")}, ${more ? "more than " : ""}${count(
    paths,
    "path"
  )}${minSeconds ? `, ${span(minSeconds, maxSeconds)}` : ""}`;
};
function report({ story, path: path3 }, { findings: findings2, stats, speaks }, language2 = "en") {
  const zh = tongue(language2) === "zh";
  const kit2 = KIT[tongue(language2)];
  const title = pickText4(story?.episode?.title, story?.languages?.default ?? "en", zh ? "zh-Hans" : "en") || path3;
  const [wrong2, doubtful] = ["error", "warning"].map((level) => findings2.filter((one) => one.level === level));
  const rows = [...wrong2, ...doubtful].map(
    (one) => `${kit2[one.level]}  ${one.line ? fill(kit2.line, { n: one.line }) : ""}${one.text}${one.code === "file" ? "" : `  [${[one.code, one.place].filter(Boolean).join(" ")}]`}`
  );
  const unknown = findings2.find((one) => one.code === "speaker_unknown");
  const whole = !findings2.some((one) => one.code === "not_fully_checked");
  const rest2 = doubtful.length && (zh ? `${doubtful.length} \u4E2A\u63D0\u9192` : count(doubtful.length, "warning"));
  return [
    stats ? size(title, stats, tongue(language2)) : title,
    ...speaks.length && !story.people ? [fill(kit2.guessed, { names: speaks.join(zh ? "\u3001" : ", ") })] : [],
    ...rows,
    ...unknown ? [`${kit2.paste}
  "people": ${JSON.stringify(unknown.fix[0].value)}`] : [],
    wrong2.length ? `${zh ? `${wrong2.length} \u4E2A\u9519\u8BEF` : count(wrong2.length, "error")}${rest2 ? (zh ? "\uFF0C" : ", ") + rest2 : ""}` : `${whole ? kit2.good : kit2.partly}${rest2 ? (zh ? "\uFF1B" : "; ") + rest2 : ""}${zh ? "\u3002" : "."}`
  ].join("\n");
}

// story-kit/src/judge.mjs
function voicesOf({ nodes, voices = {}, pictures = {}, files = [], languages }) {
  const long = new Map(files.map(({ path: path3, seconds }) => [path3, seconds]));
  const out2 = {};
  const hold = (id, tag, line, seconds) => {
    const text3 = nodes[id]?.text;
    const { whole } = linesOf4((typeof text3 === "object" ? text3[tag] : text3) ?? "")[line] ?? {};
    if (whole === void 0 || !(seconds > 0)) return;
    const own3 = (out2[id] ??= {})[tag] ??= {};
    own3[whole] = Math.max(own3[whole] ?? 0, seconds);
  };
  for (const [id, tags] of Object.entries(voices))
    for (const [tag, list2] of Object.entries(tags)) list2.forEach((path3, line) => hold(id, tag, line, long.get(path3)));
  for (const [id, list2] of Object.entries(pictures))
    for (const { stays: stays2, from = 1 } of list2) hold(id, languages.default, from - 1, stays2 - AFTER_VOICE_SECONDS2);
  return out2;
}
async function judge({ story, text: text3, draft = true, lines = true }, language2 = "en", more = async () => []) {
  const shape = checkShape3(story, { published: !draft, bytes: new TextEncoder().encode(text3).length });
  const whole = !shape.some((one) => one.level === "error");
  const { lineOf, twice } = lines ? readPlaces(text3) : { lineOf: null, twice: [] };
  const found = [
    ...twice.map(({ place, line, first }) => ({
      code: "shape_name_twice",
      level: "error",
      place,
      params: { name: place.split("/").at(-1).replaceAll("~1", "/").replaceAll("~0", "~"), first },
      line
    })),
    ...shape,
    ...whole ? [...walkStory(story).findings, ...packageGaps(story), ...unknownSpeakers(story), ...await more()] : []
  ];
  const findings2 = found.map(({ code, level, place, params, fix, line = code === "file" ? void 0 : lineOf?.(place) }) => ({
    code,
    level,
    place,
    text: sentence({ code, params }, language2, story),
    ...params && { params },
    ...fix && { fix },
    ...line && { line }
  }));
  return {
    findings: findings2,
    stats: whole ? storyStats(story, story.clips ?? {}) : null,
    speaks: whole ? [...whoSpeaks(story).keys()] : [],
    ...whole ? weigh(story, story.clips ?? {}, voicesOf(story)) : { choices: [], sameLast: [] }
  };
}

// story-kit/src/check.mjs
var MOVIE = (head) => head.toString("latin1", 4, 8) === "ftyp";
var KINDS2 = {
  jpg: (head) => head.readUInt16BE(0) === 65496,
  png: (head) => head.readUInt32BE(0) === 2303741511,
  webp: (head) => head.toString("latin1", 0, 4) === "RIFF" && head.toString("latin1", 8, 12) === "WEBP",
  mp4: MOVIE,
  m4a: MOVIE,
  vtt: (head) => /^(\ufeff)?WEBVTT/.test(head.toString("utf8"))
};
async function wrongKind(path3, ending2) {
  const file = await open4(path3, "r");
  const head = Buffer.alloc(16);
  try {
    await file.read(head, 0, 16, 0);
  } finally {
    await file.close();
  }
  if (!KINDS2[ending2]?.(head)) return { wrong: "kind", what: ending2 };
  if (ending2 !== "mp4") return null;
  const names = (await boxes(path3)).map(([name]) => name);
  return names.indexOf("moov") > names.indexOf("mdat") ? { wrong: "late" } : null;
}
async function filesOf({ story, folder }) {
  const found = [];
  const listed4 = new Map((story.files ?? []).map((one) => [one.path, one]));
  const say4 = (level, path3, params) => found.push({ code: "file", level, place: "/files", params: { path: path3, ...params } });
  for (const path3 of /* @__PURE__ */ new Set([...usedFiles(story), ...listed4.keys()])) {
    if (!isPackagePath(path3)) continue;
    const at = join7(folder, path3);
    const facts = await stat4(at).catch(() => null);
    if (!facts?.isFile()) {
      say4("error", path3, { wrong: "missing" });
      continue;
    }
    const wrong2 = await wrongKind(at, path3.split(".").at(-1));
    if (wrong2) say4(wrong2.wrong === "late" ? "warning" : "error", path3, wrong2);
    const one = listed4.get(path3);
    if (one && (one.bytes !== facts.size || one.sha256 !== (await hashOf(at)).sha256)) say4("error", path3, { wrong: "changed" });
  }
  return found;
}
async function check(source, language2 = "en") {
  const { story, text: text3, draft, file, folder } = source;
  const found = await judge({ story, text: text3, draft, lines: Boolean(file) && !/\.html?$/i.test(file) }, language2, () => filesOf(source));
  if (file && existsSync3(join7(folder, "draft/outline.json")) && story.credits?.remix === void 0)
    found.findings = found.findings.filter((one) => one.code !== "notes_closed");
  return found;
}

// story-kit/src/ending.mjs
import { copyFile as copyFile2, mkdir as mkdir6, readFile as readFile8, readdir as readdir3, writeFile as writeFile5 } from "node:fs/promises";
import { dirname as dirname5, join as join11, resolve as resolve3 } from "node:path";
import { isDeepStrictEqual as isDeepStrictEqual2 } from "node:util";
import { isSeen as isSeen3, linesOf as linesOf5, pickText as pickText5 } from "./core.mjs";

// story-kit/src/next.mjs
import { existsSync as existsSync4 } from "node:fs";
import { dirname as dirname2, join as join8, relative, sep as sep2 } from "node:path";
import { fileURLToPath } from "node:url";
var kit = fileURLToPath(import.meta.url);
var typed = (path3) => {
  const near = relative(process.cwd(), path3) || ".";
  return (near.startsWith("..") || near.length > path3.length ? path3 : near).split(sep2).join("/");
};
var quoted = (word) => /^[\w./:@%+=,-]+$/.test(word) ? word : `"${word}"`;
var called = () => process.env.POMINIS_CALLED ? [process.env.POMINIS_CALLED] : /[\\/]node_modules[\\/]/.test(kit) ? ["npx", "pominis-story"] : ["node", typed(kit)];
var command = (what2, ...words5) => [...called(), what2, ...words5].map(quoted).join(" ");
var asCalled = (text3) => called()[0] === "node" ? text3 : text3.replaceAll("node kit.mjs", called().join(" "));
var playerWords = (language2) => {
  const at = (tag2) => join8(dirname2(kit), "player/words", `${tag2}.json`);
  const tag = language2.toLowerCase().split("-")[0];
  return { there: existsSync4(at(tag)), from: typed(at("en")), to: typed(at(tag)) };
};
var page = (name) => {
  const path3 = join8(dirname2(kit), "../references", `${name}.md`);
  return existsSync4(path3) ? typed(path3) : null;
};

// story-kit/src/read.mjs
import { mkdtemp, readFile as readFile7, rm as rm2, stat as stat6 } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname as dirname4, join as join10, resolve as resolve2 } from "node:path";
import { forFile as forFile2, isNewer as isNewer3, upgradeManifest as upgradeManifest3 } from "./core.mjs";

// plugins/story/pack/open.mjs
import { createHash as createHash3 } from "node:crypto";
import { createReadStream as createReadStream2, createWriteStream, existsSync as existsSync5 } from "node:fs";
import { mkdir as mkdir5, open as open5, readFile as readFile6, stat as stat5 } from "node:fs/promises";
import { dirname as dirname3, join as join9 } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createInflateRaw, inflateRawSync } from "node:zlib";
import * as core2 from "./core.mjs";
import { checkShape as checkShape4 } from "./core.mjs";
var MANIFEST2 = "manifest.json";
var TEXT = 8 * 1024 * 1024;
var LOOK2 = 1024 * 1024;
var ENTRIES = 6e4;
var FULL = 4294967295;
var SWELLS = 20;
var OpenError = class extends Error {
  constructor(code, detail = "") {
    super(detail || code);
    this.code = code;
  }
};
var wrong = (detail) => new OpenError("damaged", detail);
async function onDisk(path3) {
  const file = await open5(path3, "r");
  return {
    size: (await file.stat()).size,
    read: async (from, length) => {
      const data = Buffer.alloc(length);
      await file.read(data, 0, length, from);
      return data;
    },
    stream: (from, to2) => createReadStream2(path3, { start: from, end: to2 }),
    close: () => file.close()
  };
}
async function directory(file) {
  const { size: size2 } = file;
  const before = Math.min(size2, 65557);
  const tail = await file.read(size2 - before, before);
  const end = tail.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  if (end < 0) throw new OpenError("no_zip");
  const [count3, bytes, from] = [tail.readUInt16LE(end + 10), tail.readUInt32LE(end + 12), tail.readUInt32LE(end + 16)];
  if (from === FULL || count3 === 65535) throw new OpenError("too_large");
  if (count3 > ENTRIES || bytes > 32 * TEXT || from + bytes > size2) throw wrong("its list of files");
  const list2 = await file.read(from, bytes);
  const entries = [];
  for (let at = 0, n = 0; n < count3; n += 1) {
    if (at + 46 > bytes || list2.readUInt32LE(at) !== 33639248) throw wrong("its list of files");
    const [name, extra, words5] = [list2.readUInt16LE(at + 28), list2.readUInt16LE(at + 30), list2.readUInt16LE(at + 32)];
    entries.push({
      name: list2.toString("utf8", at + 46, at + 46 + name),
      locked: Boolean(list2.readUInt16LE(at + 8) & 1),
      method: list2.readUInt16LE(at + 10),
      packed: list2.readUInt32LE(at + 20),
      size: list2.readUInt32LE(at + 24),
      link: (list2.readUInt32LE(at + 38) >>> 16 & 61440) === 40960,
      at: list2.readUInt32LE(at + 42)
    });
    at += 46 + name + extra + words5;
  }
  return { size: size2, entries };
}
async function openText(path3) {
  if ((await stat5(path3)).size > TEXT) return null;
  let raw;
  try {
    raw = JSON.parse(await readFile6(path3, "utf8"));
  } catch {
    return null;
  }
  if (core2.isNewer(raw) && /story/.test(raw.format)) throw new OpenError("newer");
  const opened = core2.openStory(raw);
  if (!opened.ok)
    throw opened.findings[0].code === "shape_format" ? new OpenError("no_story") : wrong(`story.json: ${opened.findings[0].code}`);
  const { studio, x: _x, cover: _c, pictures, clips, music, sounds, voices, ...story } = opened.story;
  const manifest = { ...story, format: "interactive-story", formatVersion: 1, clips: {}, files: [] };
  const named = Object.keys({ ...pictures, ...clips, ...music, ...sounds, ...voices, ...studio.clips }).length > 0;
  return { manifest, credits: null, bare: named, verify: async () => manifest, extract: async () => manifest, close: async () => {
  } };
}
async function openPackage(path3, which = 0) {
  const file = typeof path3 === "string" ? await onDisk(path3) : path3;
  try {
    const head = await file.read(0, 2);
    if (head.toString() !== "PK" && typeof path3 === "string") {
      const alone = await openText(path3);
      if (alone) await file.close();
      if (alone) return alone;
    }
    const { size: size2, entries: all } = await directory(file);
    const entries = all.filter(({ name }) => !name.endsWith("/") && !name.startsWith("__MACOSX/") && !/(^|\/)\._/.test(name));
    const depth = ({ name }) => name.split("/").length;
    const found = entries.filter(({ name }) => name.split("/").at(-1) === MANIFEST2).sort((a, b) => depth(a) - depth(b) || (a.name < b.name ? -1 : 1));
    if (!found[which] || found[1] && depth(found[1]) === depth(found[0])) throw new OpenError("no_story");
    const home = found[which].name.slice(0, -MANIFEST2.length);
    const names = /* @__PURE__ */ new Set();
    const inside2 = /* @__PURE__ */ new Map();
    for (const one of entries) {
      const low = one.name.toLowerCase();
      if (names.has(low) || one.name.startsWith("/") || one.name.split(/[\\/]/).includes("..")) throw wrong(one.name);
      names.add(low);
      if (one.name.startsWith(home)) {
        if (one.locked || one.link || one.method !== 0 && one.method !== 8) throw wrong(one.name);
        inside2.set(one.name.slice(home.length), one);
      }
    }
    const where = async (one) => {
      const head2 = await file.read(one.at, 30);
      if (head2.readUInt32LE(0) !== 67324752) throw wrong(one.name);
      const from = one.at + 30 + head2.readUInt16LE(26) + head2.readUInt16LE(28);
      if (from + one.packed > size2) throw wrong(one.name);
      return from;
    };
    const small = async (one, most) => {
      if (one.size > most || one.packed > most) throw wrong(one.name);
      const data2 = await file.read(await where(one), one.packed);
      const plain5 = one.method ? inflateRawSync(data2, { maxOutputLength: most }) : data2;
      if (plain5.length !== one.size) throw wrong(one.name);
      return plain5;
    };
    const data = await small(inside2.get(MANIFEST2), TEXT);
    let manifest;
    try {
      manifest = JSON.parse(data.toString("utf8"));
    } catch {
      throw wrong(MANIFEST2);
    }
    if (manifest?.format !== "interactive-story") throw new OpenError("no_story");
    if (manifest.formatVersion > 1) throw new OpenError("newer");
    const bad = checkShape4(manifest, { published: true, bytes: data.length }).filter(
      (one) => one.level === "error" && !["shape_text_length", "shape_own_parent"].includes(one.code)
    );
    if (bad.length) throw wrong(`${MANIFEST2}: ${bad[0].code}`);
    const named = entries.find((one) => home && one.name === `${home.replace(/[^/]+\/$/, "")}CREDITS.md`);
    const credits = named && !named.locked && !named.link ? await small(named, 256 * 1024) : null;
    const read3 = async (folder, only = null) => {
      for (const { path: name, bytes, sha256 } of manifest.files) {
        if (only && !only.includes(name)) continue;
        const one = inside2.get(name);
        if (!one || one.size !== bytes || !core2.isPackagePath(name)) throw wrong(name);
        const text3 = name.endsWith(".vtt");
        if (one.method && !text3 && one.size > SWELLS * one.packed) throw wrong(name);
        const hash = createHash3("sha256");
        const to2 = folder && !(only && existsSync5(join9(folder, name))) && join9(folder, name);
        if (to2) await mkdir5(dirname3(to2), { recursive: true });
        if (text3) {
          const plain5 = await small(one, LOOK2);
          hash.update(plain5);
          if (to2) {
            const out2 = await open5(to2, "wx");
            try {
              await out2.writeFile(plain5);
            } finally {
              await out2.close();
            }
          }
        } else {
          const from = await where(one);
          let left = bytes;
          const look = new Transform({
            transform(piece, _how, next) {
              left -= piece.length;
              if (left < 0) return next(wrong(name));
              hash.update(piece);
              next(null, to2 ? piece : void 0);
            }
          });
          const source = one.packed ? file.stream(from, from + one.packed - 1) : null;
          const sink = to2 ? createWriteStream(to2, { flags: "wx" }) : async (rest2) => {
            for await (const _ of rest2) ;
          };
          if (source)
            await pipeline([source, ...one.method ? [createInflateRaw()] : [], look, sink]).catch((error) => {
              throw /^Z_/.test(error.code ?? "") ? wrong(name) : error;
            });
        }
        if (hash.digest("hex") !== sha256) throw wrong(name);
      }
      return manifest;
    };
    const texts = await textsOf(manifest, async (name) => {
      const one = inside2.get(name);
      return one ? (await small(one, LOOK2)).toString("utf8") : "";
    });
    return {
      manifest,
      text: data.toString("utf8"),
      texts,
      credits,
      further: found.length - 1,
      verify: () => read3(null),
      extract: read3,
      close: () => file.close()
    };
  } catch (error) {
    await file.close();
    throw error;
  }
}

// story-kit/src/read.mjs
var KitError = class extends Error {
};
var there = (path3) => stat6(path3).catch(() => null);
var owed = async (folder) => {
  for (const one of [folder, ...basename(folder) === "episode" ? [dirname4(folder)] : []])
    if (await there(join10(one, "CREDITS.md"))) return readFile7(join10(one, "CREDITS.md"));
  return null;
};
var NAMES = ["manifest.json", "story.json", "episode/manifest.json"];
async function readStory(path3) {
  const at = resolve2(path3);
  const found = await there(at);
  if (!found) throw new KitError(`${path3}: there is no such file or folder`);
  if (found.isDirectory()) {
    if (await there(join10(at, "story/story.json"))) return { project: at, path: path3, credits: await owed(at) };
    for (const name of NAMES) if (await there(join10(at, name))) return readStory(join10(path3, name));
    if (await there(join10(at, "outline.json")))
      throw new KitError(`${path3}: this story is not written yet. \`check\` says what comes next.`);
    throw new KitError(`${path3}: no story in this folder (looked for ${NAMES.join(", ")})`);
  }
  if (/\.zip$/i.test(at)) return fromZip(at, path3);
  const written3 = await textOf(at, path3);
  const text3 = /\.html?$/i.test(at) ? inPage2(written3, path3) : written3;
  let story;
  try {
    const raw = JSON.parse(text3);
    story = isNewer3(raw) ? raw : upgradeManifest3(forFile2(raw));
  } catch (error) {
    throw new KitError(`${path3}: this is not JSON yet. ${error.message}`);
  }
  if (story?.x?.studio && basename(dirname4(at)) === "story")
    return { project: dirname4(dirname4(at)), path: path3, credits: await owed(dirname4(dirname4(at))) };
  return {
    path: path3,
    file: at,
    folder: dirname4(at),
    text: text3,
    story,
    draft: story?.files === void 0,
    credits: await owed(dirname4(at)),
    close: async () => {
    }
  };
}
async function textOf(at, path3) {
  const data = await readFile7(at);
  if (data[0] + data[1] === 255 + 254 && data[0] !== data[1])
    throw new KitError(`${path3}: this file is written in UTF-16. Save it as UTF-8.`);
  return data.toString("utf8").replace(/^\ufeff/, "");
}
function inPage2(page3, path3) {
  try {
    return JSON.parse(/<script>window\.pominisEpisode=(\{.*\});\n/.exec(page3)[1]).manifest;
  } catch {
    throw new KitError(`${path3}: there is no story in this page`);
  }
}
var WHY = {
  no_zip: "this is not a ZIP",
  no_story: "there is no story in this ZIP",
  newer: "this story is written in a newer version of the format; a newer kit reads it",
  too_large: "this ZIP is too large",
  damaged: "a file in this ZIP is missing, damaged or not allowed"
};
async function fromZip(at, path3) {
  const folder = await mkdtemp(join10(tmpdir(), "story-"));
  const close = () => rm2(folder, { recursive: true, force: true });
  try {
    const opened = await openPackage(at);
    try {
      const story = upgradeManifest3(await opened.extract(folder));
      return { path: path3, file: null, folder, text: JSON.stringify(story), story, draft: false, credits: opened.credits, close };
    } finally {
      await opened.close();
    }
  } catch (error) {
    await close();
    throw WHY[error.code] ? new KitError(`${path3}: ${WHY[error.code]}${error.message !== error.code ? ` (${error.message})` : ""}`) : error;
  }
}

// story-kit/src/ending.mjs
var ORIGINAL = "draft/original.json";
var without3 = (thing2, ...names) => Object.fromEntries(Object.entries(thing2).filter(([name]) => !names.includes(name)));
var text2 = (story) => `${JSON.stringify(story, null, 1)}
`;
function childOf2(story) {
  const { storyId, url, credits } = story;
  const { author } = credits;
  const parent = { ...storyId && { storyId }, title: story.episode.title, ...author && { author }, ...url && { url } };
  return {
    ...without3(story, "storyId", "files", "seconds", "url"),
    credits: { ...without3(credits, "author", "url"), ...credits.ai === "none" ? { ai: "assisted" } : {} },
    parents: [...story.parents ?? [], parent]
  };
}
function told(story) {
  const own3 = story.languages.default;
  const say4 = (value) => value === void 0 ? "" : pickText5(value, own3);
  const to2 = (id) => story.nodes[id] ? `${id} "${say4(story.nodes[id].title) || say4(story.nodes[id].prompt)}"` : "nothing";
  return Object.entries(story.nodes).flatMap(
    ([id, node2]) => node2.kind === "scene" ? [`${id} "${say4(node2.title)}"`, ...linesOf5(say4(node2.text)).map((line) => `  ${line.whole}`), `  \u2192 ${to2(node2.next)}`] : node2.kind === "choice" ? [
      `${id} asks: ${say4(node2.prompt)}`,
      ...node2.options.map((one) => `  ${id}.${one.id} ${say4(one.label)} \u2192 ${to2(one.to)}`),
      ...node2.timeout ? [`  nobody picks \u2192 ${to2(node2.timeout.to)}`] : []
    ] : node2.kind === "branch" ? [`${id} decides by itself: ${[...node2.cases.map((one) => one.to), node2.else].map(to2).join(" or ")}`] : node2.kind === "ending" ? [`${id} ending "${say4(node2.title)}": ${say4(node2.summary)}`] : []
  );
}
async function ending(source, path3) {
  const { story, folder: from } = source;
  const own3 = story.languages.default;
  const say4 = (value) => value === void 0 ? "" : pickText5(value, own3);
  const title = `"${say4(story.episode.title)}"${story.credits?.author ? ` by ${say4(story.credits.author)}` : ""}`;
  if (story.credits?.remix !== true)
    throw new KitError(`${title}: its author has not said that others may write on in it (\`remix\`). Ask them first.`);
  const folder = resolve3(path3);
  if ((await readdir3(folder).catch(() => [])).length) throw new KitError(`${typed(folder)} is not empty: name a new folder.`);
  await mkdir6(join11(folder, dirname5(ORIGINAL)), { recursive: true });
  for (const name of usedFiles(story)) {
    await mkdir6(dirname5(join11(folder, name)), { recursive: true });
    await copyFile2(join11(from, name), join11(folder, name));
  }
  const mine = childOf2(story);
  await writeFile5(join11(folder, ORIGINAL), text2(story));
  await writeFile5(join11(folder, "story.json"), text2(mine));
  const cast = story.notes?.cast ?? [];
  const languages = [.../* @__PURE__ */ new Set([own3, ...story.languages.text ?? []])];
  const pictures = Object.entries(story.pictures ?? {}).flatMap(([id, list2]) => list2.map((one) => [id, one]));
  const seen = new Map(pictures.map(([id, one]) => [say4(one.file), `${say4(one.file)} (${id})${one.alt ? `: ${say4(one.alt)}` : ""}`]));
  const brackets = Object.values(story.nodes).some(
    (node2) => node2.kind === "scene" && linesOf5(say4(node2.text)).some((one) => isSeen3(one.whole))
  );
  return [
    `${title} lies open in ${typed(folder)}. It is another story now, made from that one, and says so.`,
    "",
    ...story.notes?.truth ? [`THE TRUTH BEHIND IT, which no viewer is told: use it, and do not give it away for nothing. ${say4(story.notes.truth)}`] : [],
    ...cast.length ? [
      "WHO",
      ...cast.map(
        (one) => `- ${typeof one.name === "string" ? one.name : Object.values(one.name).join(" / ")}${one.you ? ", whom the viewer plays" : ""}: ${[one.about, one.look].filter(Boolean).map(say4).join(" ")}${one.picture ? ` (${one.picture})` : ""}`
      )
    ] : [],
    "",
    "THE STORY, each part once",
    ...told(story),
    "",
    `WRITE, by small edits in ${typed(join11(folder, "story.json"))}. What stands there stays, word for word.`,
    '1. What the person wants to happen begins at one of the choices: the one they name, else the one their sentence is about. Put one more option at its end, short as the others: { "id": "d", "label": "\u2026", "to": "n1" }. At most six.',
    '2. Behind it, among the nodes, one to three scenes and an ending: "n1": { "kind": "scene", "title": "\u2026", "text": "\u2026\\n\u2026", "next": "n2" }, "n2": { "kind": "ending", "title": "\u2026", "summary": "\u2026" }. It really happens, at once, and it has its price: these people still want what they want. It leads where none of the paths here leads. Nobody in it knows or holds what one of the paths to that choice never gave them, and they talk as they do above.',
    `3. A line of a text is \`NAME: words\`, by somebody who is named above${brackets ? "; `(what one sees)`, in brackets, which stands over a picture without words" : ""}; or what is told, short.`,
    ...languages.length > 1 ? [
      `4. Every text in each of its languages, line by line the same, with names and places as they are called there: { ${languages.map((one) => `"${one}": "\u2026"`).join(", ")} }.`
    ] : [],
    ...seen.size ? [
      `${languages.length > 1 ? 5 : 4}. It is told in pictures, so your scenes show some, too: "n1": [ { "file": "\u2026" }, { "file": "\u2026", "from": 3 } ] in \`pictures\`, \`from\` the third line on. There are:`,
      ...[...seen.values()].map((one) => `   ${one}`)
    ] : [],
    `Last, the person's name, as it is to stand at this ending: \`author\` in \`credits\`. Ask them. Then: ${command("check", path3)}`
  ];
}
async function held({ story, folder, file }, path3) {
  const was = folder && await readFile8(join11(folder, ORIGINAL), "utf8").catch(() => null);
  if (!was || !file) return null;
  const { nodes } = JSON.parse(was);
  const options = [];
  const touched = Object.keys(nodes).filter((id) => {
    const [old, now] = [nodes[id], story.nodes[id]];
    if (old.kind !== "choice" || !Array.isArray(now?.options)) return !isDeepStrictEqual2(old, now);
    options.push(...now.options.slice(old.options.length).map((one) => `${id}.${one.id}`));
    return !isDeepStrictEqual2(old, { ...now, options: now.options.slice(0, old.options.length) });
  });
  if (touched.length)
    return {
      wrong: true,
      lines: [
        `Not as the author has written it: ${touched.join(
          ", "
        )}. Only a new option at the end of a choice, and what lies behind it, is yours. Put the rest back as it stands in ${typed(
          join11(folder, ORIGINAL)
        )}.`
      ]
    };
  if (!options.length) return { wrong: true, lines: [`Nothing is new yet: no choice has one more option.`] };
  const parent = story.parents?.at(-1) ?? {};
  if (!isDeepStrictEqual2(parent.options, options)) {
    story.parents = [...(story.parents ?? []).slice(0, -1), { ...parent, options }];
    await writeFile5(file, text2(story));
  }
  const named = Boolean(story.credits?.author);
  return {
    wrong: false,
    lines: [
      `New in it: ${options.join(", ")}, and what lies behind.`,
      ...named ? [] : ["It does not say yet by whom: ask the person for the name, and put it into `credits` as `author`."],
      `NEXT play it, in the background, because it keeps running: ${command("play", path3)}`,
      `THEN make the file: ${command("pack", path3)}`
    ]
  };
}

// story-kit/src/import.mjs
import { copyFile as copyFile3, mkdir as mkdir7, readFile as readFile9, readdir as readdir4, rename as rename3, rm as rm3, stat as stat7, writeFile as writeFile6 } from "node:fs/promises";
import { basename as basename2, dirname as dirname6, extname, join as join12, relative as relative2, resolve as resolve4, sep as sep3 } from "node:path";
import { isPackagePath as isPackagePath3, storyStats as storyStats2, walkStory as walkStory2 } from "./core.mjs";

// story-kit/src/film.mjs
var STAGES = { "16:9": 16 / 9, "9:16": 9 / 16 };
var LOOKS2 = 9;
var GRID = 180;
var BLACK = 24;
var SEEN = 48;
function barred(most) {
  const lit = most.findIndex((value) => value > BLACK);
  const unlit = most.length - 1 - most.findLastIndex((value) => value > BLACK);
  if (lit < 4 || unlit < 4 || Math.abs(lit - unlit) > 4) return 0;
  return Math.max(most[lit], most[lit + 1]) > SEEN || Math.max(most.at(-1 - unlit), most.at(-2 - unlit)) > SEEN ? Math.round(50 * (lit + unlit) / most.length) : 0;
}
async function barsOf(path3, seconds) {
  const [rows, columns] = [new Array(GRID).fill(0), new Array(GRID).fill(0)];
  for (let n = 0; n < LOOKS2; n += 1) {
    const at = (seconds * (n + 0.5) / LOOKS2).toFixed(3);
    const how = ["-frames:v", "1", "-vf", `scale=${GRID}:${GRID}:flags=area,format=gray`, "-f", "rawvideo", "-"];
    const { out: out2 } = await run("ffmpeg", ["-v", "error", "-nostdin", "-ss", at, "-i", path3, "-map", "0:v:0", ...how]);
    for (let y = 0; y < GRID && out2.length >= GRID * GRID; y += 1)
      for (let x = 0; x < GRID; x += 1) {
        const value = out2[y * GRID + x];
        if (value > rows[y]) rows[y] = value;
        if (value > columns[x]) columns[x] = value;
      }
  }
  return { top: barred(rows), side: barred(columns) };
}
async function lookedAt(path3, bytes) {
  const facts = await probe(path3);
  const { video, audio, seconds } = facts;
  if (!video) throw new MediaError("no_video", path3);
  const long = seconds ?? video.seconds;
  if (!long || !video.width) throw new MediaError("ffmpeg", path3);
  const outer = (await boxes(path3)).map(([name]) => name);
  const quarter = video.turned;
  return {
    seconds: long,
    width: quarter ? video.height : video.width,
    height: quarter ? video.width : video.height,
    // as it is: every player takes it, its index stands at the front, and it says nothing of where and with what it was made
    ready: isFinished(facts) && outer.includes("moov") && outer.indexOf("moov") < outer.indexOf("mdat") && Object.keys(facts.tags).every(
      (tag) => /^(major_brand|minor_version|compatible_brands|encoder|creation_time|aigc|copyright)$/i.test(tag)
    ),
    sound: audio ? await loud(path3) : null,
    bars: await barsOf(path3, long),
    rate: bytes * 8 / long / 1e6
  };
}
function stageOf(clips) {
  const upright = clips.reduce((sum, { width: width2, height, seconds }) => sum + (height > width2 ? seconds : -seconds), 0);
  return upright > 0 ? "9:16" : "16:9";
}
function shapeOf({ width: width2, height, bars }, stage) {
  const size2 = `${width2}\xD7${height}`;
  const shape = width2 / height / STAGES[stage];
  const fits = Math.min(shape, 1 / shape);
  const share = Math.round((1 - fits) * 50);
  return [
    ...fits < 0.7 ? [{ key: "other_way", size: size2, stage }] : share >= 1 ? [{ key: shape > 1 ? "wide" : "tall", size: size2, stage, share }] : [],
    ...bars.top ? [{ key: "bars_top", share: bars.top }] : [],
    ...bars.side ? [{ key: "bars_side", share: bars.side }] : []
  ];
}
var TARGET = -14;
var NEAR = 1.5;
var ROOM = -1.5;
var HELD = 3;
var MOST2 = 20;
function gainOf(clips) {
  const heard = clips.filter(({ sound: sound2 }) => sound2 && sound2.lufs !== null);
  if (!heard.length) return { gain: 0 };
  const long = heard.reduce((sum, { seconds }) => sum + seconds, 0);
  const was = 10 * Math.log10(heard.reduce((sum, { seconds, sound: sound2 }) => sum + seconds * 10 ** (sound2.lufs / 10), 0) / long);
  const peak = Math.max(...heard.map(({ sound: sound2 }) => sound2.peak ?? 0));
  const gain = Math.min(TARGET - was, Math.max(0, ROOM - peak + HELD), MOST2);
  if (Math.abs(gain) < NEAR) return { gain: 0 };
  return { gain: Number(gain.toFixed(1)), was: Number(was.toFixed(1)), held: Math.max(0, Math.round(peak + gain - ROOM)) };
}
var written = (from, to2, { sound: sound2 }, gain) => {
  const high = sound2 && (sound2.peak ?? 0) + gain > ROOM;
  const hold = `,aresample=192000,alimiter=level=disabled:limit=${(10 ** ((ROOM - 0.5) / 20)).toFixed(
    4
  )}:attack=2:release=50,aresample=48000`;
  return finished(from, to2, { filters: gain && sound2 ? `volume=${gain}dB${high ? hold : ""}` : "" });
};
var TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;
var secondsOf = ([h, m, s, ms]) => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1e3;
function linesOfCaptions(text3) {
  const blocks = text3.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/);
  const cues = blocks.flatMap((block) => {
    const rows = block.split("\n");
    const at = rows.findIndex((row) => TIME.test(row));
    if (at < 0) return [];
    const found = TIME.exec(rows[at]).slice(1);
    const words5 = rows.slice(at + 1).map(
      (row) => row.replace(/\{\\[^}]*\}|<\/?[a-z][^>]*>/gi, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim()
    ).filter(Boolean).join("\n");
    const [start, end] = [secondsOf(found.slice(0, 4)), secondsOf(found.slice(4))];
    return words5 && end > start ? [{ start, end, text: words5 }] : [];
  });
  return cues.sort((a, b) => a.start - b.start);
}

// story-kit/src/import-words.mjs
var SAYS = {
  no_folder: ["error", "\u672A\u627E\u5230\u6587\u4EF6\u5939 {path}\u3002", "There is no folder {path}."],
  no_table: [
    "error",
    "\u6587\u4EF6\u5939 {path} \u4E2D\u6CA1\u6709\u8868\u683C\u3002\u8BF7\u653E\u5165\u4E00\u5F20 CSV \u683C\u5F0F\u7684\u8868\u683C\uFF0C\u6BCF\u4E2A\u7247\u6BB5\u5360\u4E00\u884C\uFF0C\u8868\u5934\u4E3A\uFF1A\u7247\u6BB5\u3001\u95EE\u9898\u3001\u9009\u9879 1\u3001\u53BB\u5411 1 \u2026\u2026 \u7ED3\u5C40\u3002\u793A\u4F8B\u89C1\u5DE5\u5177\u5305\u4E2D\u7684 template/\u6545\u4E8B\u8868.csv\u3002",
    "There is no table in the folder {path}. It needs one, saved as CSV, with a row for each clip and the head: Clip, Question, Option 1, Goes to 1 \u2026 Ending. One with an example lies in the kit: template/story-table.csv."
  ],
  not_csv: [
    "error",
    "\u8BF7\u5148\u5C06\u300A{file}\u300B\u4FDD\u5B58\u4E3A CSV\u3002Excel\uFF1A\u6587\u4EF6 \u2192 \u53E6\u5B58\u4E3A \u2192 CSV UTF-8\uFF1BNumbers\uFF1A\u6587\u4EF6 \u2192 \u5BFC\u51FA\u4E3A \u2192 CSV\u3002\u4FDD\u5B58\u5230\u540C\u4E00\u6587\u4EF6\u5939\u540E\u91CD\u65B0\u8FD0\u884C\u3002",
    "\u201C{file}\u201D has to be saved as CSV first. Excel: File \u2192 Save As \u2192 CSV UTF-8. Numbers: File \u2192 Export To \u2192 CSV. Save it in the same folder and run this again."
  ],
  no_head: [
    "error",
    "\u300A{file}\u300B\u4E2D\u6CA1\u6709\u8868\u5934\u3002\u8BF7\u6DFB\u52A0\u4E00\u884C\uFF1A\u7247\u6BB5\u3001\u95EE\u9898\u3001\u9009\u9879 1\u3001\u53BB\u5411 1 \u2026\u2026 \u7ED3\u5C40\uFF0C\u683C\u5F0F\u53C2\u8003 template/\u6545\u4E8B\u8868.csv\u3002",
    "\u201C{file}\u201D has no head row. One row has to say: Clip, Question, Option 1, Goes to 1 \u2026 Ending. Take it from template/story-table.csv."
  ],
  tables_many: [
    "error",
    "\u6587\u4EF6\u5939\u4E2D\u6709\u591A\u5F20\u8868\u683C\uFF1A{files}\u3002\u8BF7\u53EA\u4FDD\u7559\u4E00\u5F20\u3002",
    "There is more than one table in the folder: {files}. Leave only one."
  ],
  no_rows: ["error", "\u8868\u683C\u4E2D\u6CA1\u6709\u7247\u6BB5\u3002", "The table has no clips yet."],
  out_taken: [
    "error",
    "\u8F93\u51FA\u6587\u4EF6\u5939 {path} \u4E2D\u5DF2\u6709\u5176\u4ED6\u6587\u4EF6\uFF0C\u672A\u4F5C\u66F4\u6539\u3002\u8BF7\u7528 --out \u6307\u5B9A\u65B0\u7684\u6587\u4EF6\u5939\u3002",
    "The folder for the story, {path}, holds something else already, and was left alone. Name a new one with --out."
  ],
  no_clip: ["error", "\u7F3A\u5C11\u7247\u6BB5\u7684\u6587\u4EF6\u540D\u3002", "The name of the clip is missing."],
  clip_missing: ["error", "\u6587\u4EF6\u5939\u4E2D\u6CA1\u6709\u7247\u6BB5 {clip}\u3002", "the clip {clip} is not in the folder."],
  twice: [
    "error",
    "\u7247\u6BB5 {clip} \u91CD\u590D\u3002\u6BCF\u4E2A\u7247\u6BB5\u53EA\u5360\u4E00\u884C\uFF1B\u5982\u9700\u5728\u4E24\u5904\u4F7F\u7528\uFF0C\u8BF7\u5728\u6587\u4EF6\u540D\u540E\u6DFB\u52A0\u6807\u8BB0\uFF1A{clip} #1 \u548C {clip} #2\u3002",
    "both are {clip}. A clip has one row. To use it at two places of the story, put a mark behind its name: {clip} #1 and {clip} #2."
  ],
  to_missing: ["error", "{what} {clip} \u4E0D\u5728\u6587\u4EF6\u5939\u4E2D\u3002", "{what} {clip}, which is not in the folder."],
  to_no_row: [
    "error",
    "{what} {clip} \u5728\u6587\u4EF6\u5939\u4E2D\uFF0C\u4F46\u8868\u683C\u4E2D\u6CA1\u6709\u5BF9\u5E94\u7684\u884C\u3002",
    "{what} {clip}, which is in the folder but has no row in the table."
  ],
  which: [
    "error",
    "{what} {clip} \u5728\u8868\u683C\u4E2D\u6709\u591A\u884C\uFF1A{same}\u3002\u8BF7\u6CE8\u660E\u5177\u4F53\u662F\u54EA\u4E00\u884C\u3002",
    "{what} {clip}, which has several rows: {same}. Say which one."
  ],
  by_option: ["", "\u9009\u9879\u300C{label}\u300D\u6307\u5411\u7684\u7247\u6BB5", "the option \u201C{label}\u201D leads to"],
  by_itself: ["", "\u540E\u7EED\u7247\u6BB5", "the film goes on with"],
  by_nobody: ["", "\u8D85\u65F6\u540E\u7684\u7247\u6BB5", "without a pick it goes on with"],
  no_target: ["error", "\u9009\u9879\u300C{label}\u300D\u672A\u586B\u5199\u53BB\u5411\u3002", "the option \u201C{label}\u201D does not say which clip it leads to."],
  no_label: ["error", "\u201C\u53BB\u5411 {n}\u201D\u4E3A {clip}\uFF0C\u4F46\u9009\u9879 {n} \u6CA1\u6709\u6587\u5B57\u3002", "\u201CGoes to {n}\u201D says {clip}, but option {n} has no words."],
  no_options: ["error", "\u95EE\u9898\u300C{ask}\u300D\u6CA1\u6709\u9009\u9879\u3002", "it asks \u201C{ask}\u201D, but there are no options."],
  options_many: ["error", "\u6700\u591A\u652F\u6301 {most} \u4E2A\u9009\u9879\u3002", "there can be up to {most} options."],
  label_long: ["error", "\u9009\u9879\u300C{label}\u300D\u8FC7\u957F\uFF0C\u6700\u591A {most} \u4E2A\u5B57\u3002", "the option \u201C{label}\u201D is too long: up to {most} characters."],
  ask_long: ["error", "\u95EE\u9898\u8FC7\u957F\uFF0C\u6700\u591A {most} \u4E2A\u5B57\u3002", "the question is too long: up to {most} characters."],
  both: [
    "error",
    "\u540C\u65F6\u586B\u5199\u4E86\u7ED3\u5C40\u300C{title}\u300D\u548C\u540E\u7EED\u7247\u6BB5\u3002\u7247\u6BB5\u64AD\u653E\u7ED3\u675F\u540E\u53EA\u80FD\u8FDB\u5165\u7ED3\u5C40\u6216\u4E0B\u4E00\u4E2A\u7247\u6BB5\u3002",
    "it has the ending \u201C{title}\u201D and also leads on. After a clip comes either an ending or another clip."
  ],
  no_end: ["error", "{clip} \u4E4B\u540E\u6CA1\u6709\u7247\u6BB5\uFF0C\u4E5F\u6CA1\u6709\u7ED3\u5C40\u3002", "after {clip} nothing follows, and no ending is written either."],
  timer_wrong: [
    "error",
    "\u9650\u65F6\u4E3A\u300C{value}\u300D\uFF0C\u5E94\u4E3A {least} \u81F3 {most} \u4E4B\u95F4\u7684\u6574\u6570\uFF0C\u5355\u4F4D\u4E3A\u79D2\u3002",
    "the time limit says \u201C{value}\u201D; it has to be a whole number of seconds from {least} to {most}."
  ],
  no_other: ["error", "\u8BBE\u7F6E\u4E86\u9650\u65F6\uFF0C\u4F46\u672A\u586B\u5199\u8D85\u65F6\u53BB\u5411\u3002", "there is a time limit, but not which clip comes if nobody picks."],
  dead_end: [
    "error",
    "\u4ECE\u6B64\u5904\u5F00\u59CB\uFF0C\u4EFB\u4F55\u9009\u62E9\u90FD\u65E0\u6CD5\u5230\u8FBE\u7ED3\u5C40\u3002\u8BF7\u4E3A\u5176\u4E2D\u4E00\u4E2A\u7247\u6BB5\u6DFB\u52A0\u7ED3\u5C40\uFF0C\u6216\u6DFB\u52A0\u901A\u5411\u7ED3\u5C40\u7684\u9009\u9879\u3002",
    "from here on no ending can be reached, whatever one picks: it goes round and round. Give one of these clips an ending, or an option that leads out."
  ],
  dead_option: [
    "error",
    "\u9009\u62E9\u300C{label}\u300D\u540E\u65E0\u6CD5\u5230\u8FBE\u7ED3\u5C40\u3002\u8BF7\u4E3A\u540E\u7EED\u7247\u6BB5\u6DFB\u52A0\u7ED3\u5C40\uFF0C\u6216\u6DFB\u52A0\u901A\u5411\u7ED3\u5C40\u7684\u9009\u9879\u3002",
    "after \u201C{label}\u201D no ending can be reached, whatever one picks: it goes round and round. Give one of the clips behind it an ending, or an option that leads out."
  ],
  never_ends: [
    "error",
    "\u89C2\u4F17\u4E0D\u4F5C\u9009\u62E9\u65F6\uFF0C\u5F71\u7247\u4F1A\u4ECE\u6B64\u5904\u5F00\u59CB\u5FAA\u73AF\uFF0C\u65E0\u6CD5\u5230\u8FBE\u7ED3\u5C40\u3002\u8BF7\u4FEE\u6539\u201C\u8D85\u65F6\u53BB\u5411\u201D\u3002",
    "a viewer who presses nothing goes round from here for ever and never reaches an ending. Change what comes if nobody picks."
  ],
  unreadable: [
    "error",
    "\u65E0\u6CD5\u6253\u5F00 {clip}\uFF1A\u6587\u4EF6\u53EF\u80FD\u4E0D\u5B8C\u6574\uFF0C\u6216\u4E0D\u662F\u89C6\u9891\u3002",
    "{clip} cannot be opened: perhaps it was not exported to its end, or it is not a video."
  ],
  no_picture: ["error", "{clip} \u53EA\u6709\u58F0\u97F3\uFF0C\u6CA1\u6709\u753B\u9762\u3002", "{clip} has only sound and no picture."],
  language_wrong: [
    "error",
    "\u65E0\u6CD5\u8BC6\u522B\u8BED\u8A00\u300C{value}\u300D\u3002\u8BF7\u586B\u5199\u8BED\u8A00\u540D\u79F0\uFF08\u4E2D\u6587\u3001English\u3001\u65E5\u672C\u8A9E\uFF09\u6216\u4EE3\u7801\uFF08zh\u3001en\u3001ja\uFF09\u3002",
    "the language \u201C{value}\u201D is not known. Please write a name such as English or \u4E2D\u6587, or a code such as en or zh."
  ],
  address_wrong: [
    "error",
    "\u7F51\u5740 {value} \u65E0\u6548\uFF1A\u987B\u4EE5 https:// \u5F00\u5934\uFF0C\u4E14\u4E0D\u542B\u7A7A\u683C\u548C\u6C49\u5B57\u3002\u5EFA\u8BAE\u4ECE\u6D4F\u89C8\u5668\u5730\u5740\u680F\u590D\u5236\u3002",
    "the address {value} has to begin with https:// and have no spaces in it. It is safest to copy it from the browser."
  ],
  unreached: [
    "note",
    "\u6CA1\u6709\u7247\u6BB5\u901A\u5411 {clip}\uFF0C\u6545\u4E8B\u4E2D\u4E0D\u5305\u542B\u8BE5\u7247\u6BB5\u3002",
    "nothing leads to {clip}, so no viewer would see it. It is left out of the story."
  ],
  not_in_table: [
    "note",
    "\u8868\u683C\u4E2D\u6CA1\u6709 {files}\uFF0C\u6545\u4E8B\u4E2D\u4E0D\u5305\u542B\u8FD9\u4E9B\u6587\u4EF6\u3002",
    "The folder also has {files}, not named in the table. They are left out of the story."
  ],
  column_unknown: ["note", "\u65E0\u6CD5\u8BC6\u522B\u201C{name}\u201D\u5217\uFF0C\u5DF2\u5FFD\u7565\u3002", "The column \u201C{name}\u201D is not known and was not used."],
  fact_unknown: ["note", "\u65E0\u6CD5\u8BC6\u522B\u201C{name}\u201D\uFF0C\u5DF2\u5FFD\u7565\u3002", "\u201C{name}\u201D is not known and was not used."],
  timer_unused: [
    "note",
    "\u8BE5\u7247\u6BB5\u6CA1\u6709\u9009\u9879\uFF0C\u9650\u65F6\u548C\u201C\u8D85\u65F6\u53BB\u5411\u201D\u5DF2\u5FFD\u7565\u3002",
    "there are no options here, so the time limit and what comes without a pick were not used."
  ],
  other_unused: [
    "note",
    "\u586B\u5199\u4E86\u201C\u8D85\u65F6\u53BB\u5411\u201D\uFF0C\u4F46\u6CA1\u6709\u9650\u65F6\uFF1A\u5F71\u7247\u5C06\u7B49\u5F85\u89C2\u4F17\u9009\u62E9\u3002",
    "it says what comes if nobody picks, but has no time limit: it waits until the viewer picks."
  ],
  only_one: [
    "note",
    "\u53EA\u6709\u4E00\u4E2A\u9009\u9879\uFF0C\u4E14\u8D85\u65F6\u540E\u8FDB\u5165\u540C\u4E00\u7247\u6BB5\uFF1A\u4E0D\u663E\u793A\u95EE\u9898\uFF0C\u76F4\u63A5\u64AD\u653E\u4E0B\u4E00\u4E2A\u7247\u6BB5\u3002",
    "there is one option, a time limit, and the same clip without a pick: the viewer will not see the question, the film simply goes on."
  ],
  wide: [
    "note",
    "\u753B\u9762\u4E3A {size}\uFF0C\u5BBD\u4E8E {stage}\uFF1A\u64AD\u653E\u65F6\u5DE6\u53F3\u5404\u88C1\u53BB {share}%\u3002",
    "the picture is {size}, wider than {stage}: {share}% are cut off on the left and on the right when it plays."
  ],
  tall: [
    "note",
    "\u753B\u9762\u4E3A {size}\uFF0C\u9AD8\u4E8E {stage}\uFF1A\u64AD\u653E\u65F6\u4E0A\u4E0B\u5404\u88C1\u53BB {share}%\u3002",
    "the picture is {size}, taller than {stage}: {share}% are cut off at the top and at the bottom when it plays."
  ],
  other_way: [
    "note",
    "\u753B\u9762\u4E3A {size}\uFF0C\u4E0E\u5176\u4ED6\u7247\u6BB5\uFF08{stage}\uFF09\u7684\u65B9\u5411\u4E0D\u540C\uFF1A\u64AD\u653E\u65F6\u5C06\u7F29\u5C0F\u663E\u793A\uFF0C\u4E24\u4FA7\u4E3A\u9ED1\u8272\u3002",
    "the picture is {size}, not upright or not wide as the others ({stage}): it plays smaller, with black beside it."
  ],
  bars_top: [
    "note",
    "\u753B\u9762\u4E0A\u4E0B\u5E26\u6709\u9ED1\u8FB9\uFF0C\u5404\u5360 {share}%\uFF0C\u672A\u88C1\u526A\u3002",
    "black bars are burnt into the picture, {share}% each at the top and at the bottom. They were not cut."
  ],
  bars_side: [
    "note",
    "\u753B\u9762\u5DE6\u53F3\u5E26\u6709\u9ED1\u8FB9\uFF0C\u5404\u5360 {share}%\uFF0C\u672A\u88C1\u526A\u3002",
    "black bars are burnt into the picture, {share}% each on the left and on the right. They were not cut."
  ],
  no_sound: ["note", "{clip} \u6CA1\u6709\u58F0\u97F3\u3002\u5982\u975E\u6709\u610F\uFF0C\u8BF7\u91CD\u65B0\u5BFC\u51FA\u3002", "{clip} has no sound. If that is not meant, export it again."],
  heavy: [
    "note",
    "{clip} \u7801\u7387\u8FC7\u9AD8\uFF08{rate} Mbps\uFF09\uFF0C\u79FB\u52A8\u7F51\u7EDC\u4E0B\u53EF\u80FD\u5361\u987F\u3002\u5EFA\u8BAE\u4EE5 8 \u81F3 12 Mbps \u5BFC\u51FA\u3002",
    "{clip} is heavy, {rate} Mbit a second, and will stall on a phone. 8 to 12 Mbit a second is enough when you export it."
  ],
  sound_up: [
    "note",
    "\u5168\u7247\u97F3\u91CF\u63D0\u9AD8 {gain} dB\uFF08\u539F\u5E73\u5747\u54CD\u5EA6 {was} LUFS\uFF0C\u7F51\u7EDC\u5E38\u7528 \u221214\uFF09\u3002\u5404\u7247\u6BB5\u8C03\u6574\u5E45\u5EA6\u76F8\u540C\uFF0C\u76F8\u5BF9\u97F3\u91CF\u4E0D\u53D8\u3002",
    "The sound of the whole film was raised by {gain} dB (it was {was} LUFS on average; on the web \u221214 is usual). Every clip by the same, so they are as loud beside each other as you made them."
  ],
  sound_down: [
    "note",
    "\u5168\u7247\u97F3\u91CF\u964D\u4F4E {gain} dB\uFF08\u539F\u5E73\u5747\u54CD\u5EA6 {was} LUFS\uFF0C\u7F51\u7EDC\u5E38\u7528 \u221214\uFF09\u3002\u5404\u7247\u6BB5\u8C03\u6574\u5E45\u5EA6\u76F8\u540C\uFF0C\u76F8\u5BF9\u97F3\u91CF\u4E0D\u53D8\u3002",
    "The sound of the whole film was lowered by {gain} dB (it was {was} LUFS on average; on the web \u221214 is usual). Every clip by the same, so they are as loud beside each other as you made them."
  ],
  sound_held: [
    "note",
    "\u63D0\u9AD8\u97F3\u91CF\u540E\uFF0C\u8D85\u51FA\u4E0A\u9650\u7684\u5CF0\u503C\u5DF2\u538B\u4F4E\uFF08\u6700\u591A {held} dB\uFF09\u3002",
    "After that the loudest moments would have been above the limit; they were held down a little ({held} dB at most)."
  ],
  caption_alone: [
    "note",
    "\u672A\u4F7F\u7528\u5B57\u5E55 {files}\uFF1A\u6587\u4EF6\u540D\u987B\u4E0E\u7247\u6BB5\u4E00\u81F4\uFF0C\u53EF\u9644\u52A0\u8BED\u8A00\u4EE3\u7801\uFF0C\u4F8B\u5982 01.srt\u300101.en.srt\u3002",
    "The captions {files} were not used: they need the name of their clip, and may have a language behind it, such as 01.srt or 01.en.srt."
  ],
  caption_kind: ["note", "\u672A\u4F7F\u7528\u5B57\u5E55 {files}\uFF1A\u4EC5\u652F\u6301 .srt \u548C .vtt\u3002", "The captions {files} were not used: they have to be .srt or .vtt."],
  caption_empty: ["note", "\u5B57\u5E55 {file} \u4E2D\u6CA1\u6709\u5185\u5BB9\uFF0C\u672A\u4F7F\u7528\u3002", "No line could be read in the captions {file}. They were not used."],
  caption_late: [
    "note",
    "\u5B57\u5E55 {file} \u7684\u7B2C\u4E00\u53E5\u5728 {at} \u79D2\uFF0C\u800C\u7247\u6BB5\u65F6\u957F\u4E3A {seconds} \u79D2\u3002\u6BCF\u4E2A\u7247\u6BB5\u7684\u5B57\u5E55\u987B\u4ECE 0 \u5F00\u59CB\u8BA1\u65F6\u3002\u672A\u4F7F\u7528\u3002",
    "The first line of the captions {file} comes at {at} s, but the clip lasts {seconds} s. The time of each clip\u2019s captions begins at 0. They were not used."
  ],
  cover_none: [
    "note",
    "\u672A\u63D0\u4F9B\u5C01\u9762\uFF0C\u5DF2\u4F7F\u7528\u7B2C\u4E00\u4E2A\u7247\u6BB5\u4E2D\u7684\u4E00\u5E27\u3002\u5982\u9700\u66F4\u6362\uFF0C\u8BF7\u5728\u6587\u4EF6\u5939\u4E2D\u653E\u5165 \u5C01\u9762.jpg\u3002",
    "There is no cover, so a picture of the first clip is taken. For your own, put a cover.jpg into the folder."
  ],
  cover_many: ["note", "\u6709\u591A\u5F20\u5C01\u9762\uFF0C\u5DF2\u4F7F\u7528 {file}\u3002", "There are several covers; {file} was taken."],
  cover_unreadable: ["error", "\u65E0\u6CD5\u6253\u5F00\u5C01\u9762 {file}\u3002", "The cover {file} cannot be opened."],
  no_title: ["note", "\u672A\u586B\u5199\u7247\u540D\uFF0C\u5DF2\u4F7F\u7528\u6587\u4EF6\u5939\u540D\u79F0\u300C{name}\u300D\u3002", "No title is written, so it has the name of the folder, \u201C{name}\u201D."],
  no_author: [
    "note",
    "\u672A\u586B\u5199\u4F5C\u8005\u3002\u7247\u5C3E\u5C06\u663E\u793A\u4F5C\u8005\u59D3\u540D\uFF0C\u5EFA\u8BAE\u8865\u5145\u3002",
    "It does not say who made it. The player names the maker at the end: please add it."
  ]
};
var isError = ({ key }) => SAYS[key][0] === "error";
function said({ key, row, ...params }, language2) {
  const zh = language2 === "zh";
  const text3 = SAYS[key][zh ? 1 : 2].replace(/\{(\w+)\}/g, (_, name) => {
    const value = params[name];
    return value?.key ? said(value, language2) : Array.isArray(value) ? value.join(zh ? "\u3001" : ", ") : String(value);
  });
  if (row === void 0) return text3;
  const rows = [row].flat();
  return zh ? `\u7B2C ${rows.join("\u3001")} \u884C\uFF1A${text3}` : `Row${rows.length > 1 ? "s" : ""} ${rows.join(", ")}: ${text3}`;
}
function listed2(all, language2) {
  const met = /* @__PURE__ */ new Map();
  for (const { row, ...one } of all) {
    const name = JSON.stringify(one);
    if (met.has(name) && row !== void 0) met.get(name).row = [...new Set([met.get(name).row, row].flat())];
    else if (!met.has(name)) met.set(name, row === void 0 ? one : { ...one, row });
  }
  const first = ({ row }) => row === void 0 ? 0 : [row].flat()[0];
  const sorted = [...met.values()].sort((a, b) => first(a) - first(b));
  const [errors, notes] = [sorted.filter(isError), sorted.filter((one) => !isError(one))];
  const list2 = (some2) => some2.map((one) => `  ${said(one, language2)}`);
  const zh = language2 === "zh";
  return [
    ...errors.length ? [
      zh ? `\u6709 ${errors.length} \u5904\u9700\u8981\u4FEE\u6539\u3002\u4FDD\u5B58\u8868\u683C\u540E\u91CD\u65B0\u8FD0\u884C\uFF1A` : `${errors.length} to change. Save the table and run this again:`,
      ...list2(errors)
    ] : [],
    ...notes.length ? [zh ? "\u5EFA\u8BAE\u68C0\u67E5\uFF1A" : "Worth a look:", ...list2(notes)] : []
  ];
}

// story-kit/src/table.mjs
var MOST3 = { options: 6, label: 80, ask: 200, timer: [2, 60] };
function wordsOf(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("gb18030").decode(bytes);
  }
}
function cellsOf(text3, sign) {
  const all = text3.replace(/\r\n?/g, "\n");
  const rows = [[]];
  for (let at = 0; at < all.length; at += 1) {
    let cell = "";
    if (all[at] === '"')
      for (at += 1; at < all.length; at += 1) {
        if (all[at] !== '"') cell += all[at];
        else if (all[at + 1] === '"') cell += all[at += 1];
        else {
          at += 1;
          break;
        }
      }
    while (at < all.length && all[at] !== sign && all[at] !== "\n") cell += all[at++];
    rows.at(-1).push(cell.trim());
    if (all[at] === "\n") rows.push([]);
  }
  return rows;
}
var nameOf = (name) => name.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
var bare = (cell) => cell.normalize("NFKC").toLowerCase().replace(/[\s:_()?.'’–—-]+/g, "");
var COLUMNS = {
  clip: /^(片段|视频|文件|文件名|clip|video|file|filename)$/,
  ask: /^(问什么|问题|问|question|ask)$/,
  label: /^(?:选项|选择|option|choice|answer)(\d+)$/,
  to: /^(?:去向|去哪|去|跳到|goesto|goto|leadsto|to)(\d*)$/,
  timer: /^(限时|限时秒|限时几秒|倒计时|秒|seconds|timer|timelimit)$/,
  other: /^(超时去向|不选的话|不选|没选|ifnobodypicks|nopick|withoutapick|default)$/,
  ending: /^(结局|ending)$/,
  nothing: /^(备注|说明|notes?|comments?|)$/
};
var FACTS = {
  title: /^(片名|标题|title)$/,
  author: /^(作者|出品|author|by)$/,
  about: /^(简介|一句话|about|synopsis)$/,
  language: /^(语言|language)$/,
  source: /^(素材来源|来源|sources?)$/
};
var kindOf = (kinds, cell) => Object.entries(kinds).find(([, form]) => form.test(bare(cell)))?.[0];
function headOf(row) {
  const at = { label: {}, to: {} };
  const strange2 = [];
  let last = "";
  row.forEach((cell, n) => {
    const kind = kindOf(COLUMNS, cell);
    const number2 = COLUMNS[kind]?.exec(bare(cell))[1];
    if (kind === "label") at.label[last = String(Number(number2))] = n;
    else if (kind === "to") at.to[number2 ? String(Number(number2)) : last] = n;
    else if (!kind) strange2.push(cell);
    else at[kind] ??= n;
  });
  return at.clip === void 0 || at.ending === void 0 && !Object.keys(at.to).length ? null : { at, strange: strange2 };
}
var HAN = /\p{Script=Han}/u;
function readTable(text3) {
  const found = [",", ";", "	"].flatMap((sign) => {
    const rows2 = cellsOf(text3, sign);
    const top2 = rows2.findIndex(headOf);
    return top2 < 0 ? [] : [{ rows: rows2, top: top2, ...headOf(rows2[top2]) }];
  });
  if (!found.length) return null;
  const { rows, top, at, strange: strange2 } = found[0];
  const numbered2 = rows.map((cells, n) => ({ row: n + 1, cells })).filter(({ cells }) => cells.some(Boolean));
  return {
    language: rows[top].some((cell) => HAN.test(cell)) ? "zh" : "en",
    facts: numbered2.filter(({ row, cells }) => row <= top && cells[0]).map((one) => ({ ...one, key: kindOf(FACTS, one.cells[0]) })),
    at,
    strange: strange2,
    rows: numbered2.filter(({ row }) => row > top + 1)
  };
}
var TONGUES2 = {
  zh: "cn chs sc \u4E2D\u6587 \u7B80\u4F53 \u7B80\u4E2D \u7B80\u4F53\u4E2D\u6587 chinese",
  "zh-Hant": "cht tc \u7E41\u4F53 \u7E41\u9AD4 \u7E41\u4E2D \u7E41\u4F53\u4E2D\u6587 \u7E41\u9AD4\u4E2D\u6587",
  yue: "\u7CA4\u8BED \u7CB5\u8A9E cantonese",
  en: "eng \u82F1\u6587 \u82F1\u8BED english",
  ja: "jp jpn \u65E5\u6587 \u65E5\u8BED \u65E5\u672C\u8A9E japanese",
  ko: "kr kor \u97E9\u6587 \u97E9\u8BED \uD55C\uAD6D\uC5B4 korean",
  es: "spa \u897F\u73ED\u7259\u8BED espa\xF1ol spanish",
  fr: "fra \u6CD5\u8BED fran\xE7ais french",
  de: "ger deu \u5FB7\u8BED deutsch german"
};
function tongueOf2(word) {
  const said2 = word.normalize("NFKC").trim().toLowerCase().replaceAll("_", "-");
  const known = Object.entries(TONGUES2).find(([, names]) => names.split(" ").includes(said2));
  if (known) return known[0];
  if (!/^[a-z]{2,3}(-[a-z]{4})?(-[a-z]{2})?$/.test(said2)) return void 0;
  const [tag] = Intl.getCanonicalLocales(said2);
  return new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(tag.split("-")[0]) ? tag : void 0;
}
function factsOf({ facts }) {
  const out2 = { sources: [] };
  const wrong2 = [];
  for (const { row, key, cells } of facts) {
    const [name, value = "", ...more] = cells;
    if (!value) continue;
    if (!key) wrong2.push({ key: "fact_unknown", row, name });
    else if (key === "language") {
      out2.language = tongueOf2(value);
      if (!out2.language) wrong2.push({ key: "language_wrong", row, value });
    } else if (key === "source") {
      const [by2, url, license] = more;
      if (url && !/^https:\/\/[\x21-\x7e]+$/.test(url)) wrong2.push({ key: "address_wrong", row, value: url });
      else out2.sources.push({ name: value, ...by2 && { by: by2 }, ...license && { license }, ...url && { url } });
    } else out2[key] = value;
  }
  return { facts: out2, wrong: wrong2 };
}
function scenesOf({ at, rows, strange: strange2 }, find) {
  const wrong2 = strange2.map((name) => ({ key: "column_unknown", name }));
  const scenes = /* @__PURE__ */ new Map();
  const called3 = (cell) => {
    const whole = find(cell);
    const [, name, mark = ""] = whole ? [null, cell] : /^(.*?)\s*(?:[#＃]\s*(.*))?$/s.exec(cell);
    const file = whole ?? find(name);
    return { id: `${file ?? nameOf(name)}#${nameOf(mark)}`, name: cell, clip: name, file };
  };
  for (const { row, cells } of rows) {
    const cell = (n) => n === void 0 ? "" : cells[n] ?? "";
    if (!cell(at.clip)) {
      wrong2.push({ key: "no_clip", row });
      continue;
    }
    const one = called3(cell(at.clip));
    if (scenes.has(one.id)) wrong2.push({ key: "twice", row: [scenes.get(one.id).row, row], clip: one.name });
    else {
      if (!one.file) wrong2.push({ key: "clip_missing", row, clip: one.clip });
      scenes.set(one.id, { ...one, row, cell });
    }
  }
  for (const one of scenes.values()) {
    const { row, cell } = one;
    const say4 = (key, more) => wrong2.push({ key, row, ...more });
    const go = (name, what2) => {
      const to2 = called3(name);
      if (scenes.has(to2.id)) return to2.id;
      const same = to2.file ? [...scenes.values()].filter(({ file }) => file === to2.file).map((other2) => other2.name) : [];
      say4(same.length ? "which" : to2.file ? "to_no_row" : "to_missing", { what: what2, clip: to2.name, ...same.length && { same } });
      return void 0;
    };
    const line = (n) => cell(n).replace(/\s*\n\s*/g, " ");
    const ask = line(at.ask);
    const numbers = [.../* @__PURE__ */ new Set([...Object.keys(at.label), ...Object.keys(at.to)])].sort((a, b) => a - b);
    const filled3 = numbers.map((n) => ({ n, label: line(at.label[n]), to: cell(at.to[n]) })).filter(({ label, to: to2 }) => label || to2);
    const on = !ask && filled3.length === 1 && !filled3[0].label;
    one.options = [];
    for (const { n, label, to: to2 } of on ? [] : filled3) {
      if (Number(n) > MOST3.options) say4("options_many", { most: MOST3.options });
      else if (!label) say4("no_label", { n, clip: to2 });
      else if (!to2) say4("no_target", { label });
      else {
        if (label.length > MOST3.label) say4("label_long", { label: `${label.slice(0, 12)}\u2026`, most: MOST3.label });
        one.options.push({ label, cell: to2, to: go(to2, { key: "by_option", label }) });
      }
    }
    if (on) one.next = go(filled3[0].to, { key: "by_itself" });
    if (ask.length > MOST3.ask) say4("ask_long", { most: MOST3.ask });
    if (ask && !filled3.length) say4("no_options", { ask });
    const [title, ...summary] = cell(at.ending).split("\n");
    if (title) one.ending = { title, ...summary.length && { summary: summary.join(" ").trim() } };
    if (title && filled3.length) say4("both", { title });
    if (!title && !filled3.length && !ask) say4("no_end", { clip: one.name });
    const [timer, other] = [cell(at.timer), cell(at.other)];
    if (ask) one.ask = ask;
    if (!filled3.length || on) {
      if (timer || other) say4("timer_unused");
      continue;
    }
    if (timer) {
      const seconds = Number(timer.normalize("NFKC").replace(/\s*(秒|s|sec|seconds)$/i, ""));
      if (!Number.isInteger(seconds) || seconds < MOST3.timer[0] || seconds > MOST3.timer[1])
        say4("timer_wrong", { value: timer, least: MOST3.timer[0], most: MOST3.timer[1] });
      else one.timer = seconds;
      if (!other) say4("no_other");
      else if (one.options.length === 1 && one.options[0].cell === other) say4("only_one");
    } else if (other) say4("other_unused");
    if (timer && other) {
      const said2 = one.options.findIndex(({ label }) => label === other);
      const to2 = said2 < 0 ? go(other, { key: "by_nobody" }) : void 0;
      const option = said2 < 0 ? one.options.findIndex((each3) => to2 && each3.to === to2) : said2;
      one.other = option < 0 ? { to: to2 } : { option };
    }
  }
  for (const one of scenes.values()) delete one.cell;
  return { scenes: [...scenes.values()], wrong: wrong2 };
}

// story-kit/src/import.mjs
var CLIP = /\.(mp4|mov|m4v|webm|mkv|avi|mpe?g|mts|m2ts|wmv|flv)$/i;
var CAPTION = /\.(srt|vtt)$/i;
var NOT_CAPTION = /\.(ass|ssa|sub|stl|itt|lrc)$/i;
var SHEET = /\.(xlsx?|numbers|ods)$/i;
var COVER = /^(封面|cover|poster|海报).*\.(jpe?g|png|webp)$/i;
var DEEP = 4;
var HEAVY = 16;
var TOGETHER = 2;
var RECIPE2 = 1;
var OURS2 = /^(manifest\.json|images\/cover\.jpg|(clips|subs)\/[a-z0-9_]+-[0-9a-f]{12}-[\d.-]+[A-Za-z-]*\.(mp4|mp4\.part|vtt)|(.*\/)?\.[^/]*)$/;
async function filesIn(folder, deep = 0) {
  const all = await readdir4(folder, { withFileTypes: true });
  if (deep && all.some(({ name }) => name === "manifest.json")) return [];
  const found = all.filter((one) => one.isFile() && !/^(\.|~\$)/.test(one.name)).map((one) => join12(folder, one.name));
  for (const one of all)
    if (one.isDirectory() && !one.name.startsWith(".") && deep < DEEP) found.push(...await filesIn(join12(folder, one.name), deep + 1));
  return found.sort();
}
var stem2 = (file) => basename2(file, extname(file));
var finder = (clips) => (cell) => {
  const name = nameOf(cell.split(/[\\/]/).at(-1));
  if (!name) return void 0;
  const same = clips.filter((one) => nameOf(basename2(one)) === name);
  const near = same.length ? same : clips.filter((one) => nameOf(stem2(one)) === name);
  return near[0];
};
var LINKS = /* @__PURE__ */ new Set(["to_missing", "to_no_row", "which", "no_target", "no_label", "twice", "no_clip"]);
async function each2(list2, make) {
  const waiting = [...list2.entries()];
  const out2 = [];
  const work = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) out2[next[0]] = await make(next[1], next[0]);
  };
  await Promise.all(Array.from({ length: TOGETHER }, work));
  return out2;
}
async function tableIn(files, folder) {
  const sheets = files.filter((one) => /\.csv$/i.test(one));
  if (!sheets.length) {
    const other = files.find((one) => SHEET.test(one));
    return { wrong: other ? { key: "not_csv", file: basename2(other) } : { key: "no_table", path: typed(folder) } };
  }
  const read3 = await Promise.all(sheets.map(async (file) => ({ file, table: readTable(wordsOf(await readFile9(file))) })));
  const good = read3.filter(({ table }) => table);
  if (!good.length) return { wrong: { key: "no_head", file: basename2(sheets[0]) } };
  return good.length > 1 ? { wrong: { key: "tables_many", files: good.map(({ file }) => basename2(file)) } } : good[0];
}
var HAN2 = /\p{Script=Han}/u;
var languageOf = (words5) => /[\u3040-\u30ff]/.test(words5) ? "ja" : /[\uac00-\ud7af]/.test(words5) ? "ko" : HAN2.test(words5) ? "zh" : "en";
var titleOf = (file) => stem2(file).replace(/^\d+[a-z]?[\s._、）)-]+|^\d+(?=\p{Script=Han})/iu, "").replaceAll("_", " ").trim() || stem2(file);
var plainName = (name) => name.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 20);
function nodesOf(scenes) {
  const idOf = /* @__PURE__ */ new Map();
  const taken = /* @__PURE__ */ new Set();
  for (const { id, row, file, name } of scenes) {
    const [, mark = ""] = /[#＃]\s*(.*)$/.exec(file ? name : "") ?? [];
    const plain5 = plainName(`${file ? stem2(file) : ""} ${mark}`);
    const own3 = !plain5 ? `s${row}` : /^\d/.test(plain5) ? `s${plain5}` : plain5;
    const is = taken.has(own3) ? `${own3}_${row}` : own3;
    idOf.set(id, is);
    for (const one of [is, `${is}_q`, `${is}_end`]) taken.add(one);
  }
  const nodes = {};
  const rowOf = {};
  const ends2 = /* @__PURE__ */ new Map();
  for (const one of scenes) {
    if (one.ending && !ends2.has(one.ending.title)) ends2.set(one.ending.title, `${idOf.get(one.id)}_end`);
    const id = idOf.get(one.id);
    const to2 = (scene) => idOf.get(scene) ?? "nowhere";
    const next = one.options.length ? `${id}_q` : one.ending ? ends2.get(one.ending.title) : to2(one.next);
    nodes[id] = { kind: "scene", title: titleOf(one.file ?? one.clip), next, ...one.options.length ? { choiceAt: "end" } : {} };
    rowOf[id] = rowOf[`${id}_q`] = rowOf[`${id}_end`] = one;
    if (one.options.length)
      nodes[next] = {
        kind: "choice",
        ...one.ask ? { prompt: one.ask } : {},
        ...one.timer ? { timer: one.timer } : {},
        ...one.timer && one.other?.option !== void 0 ? { default: "abcdef"[one.other.option] } : {},
        ...one.timer && one.other && one.other.option === void 0 ? { timeout: { to: to2(one.other.to) } } : {},
        options: one.options.map(({ label, to: scene }, n) => ({ id: "abcdef"[n], label, to: to2(scene) }))
      };
    else if (one.ending) nodes[next] = { kind: "ending", ...one.ending, ...nodes[next] };
  }
  return { start: scenes.length ? idOf.get(scenes[0].id) : void 0, nodes, rowOf };
}
function walked(story, rowOf) {
  const lost = /* @__PURE__ */ new Set();
  const wrong2 = walkStory2(story).findings.flatMap(({ code, place }) => {
    const [, , id, , at] = place.split("/");
    const one = rowOf[id] ?? rowOf[story.start];
    if (code === "dead_end") {
      const label = one.options[at]?.label;
      return [{ row: one.row, ...label ? { key: "dead_option", label } : { key: "dead_end" } }];
    }
    if (code === "never_ends") return [{ key: "never_ends", row: one.row }];
    if (code === "never_shown" || code === "ending_unreachable") lost.add(id);
    if (code !== "never_shown" || story.nodes[id].kind !== "scene") return [];
    return [{ key: "unreached", row: one.row, clip: one.name }];
  });
  return { wrong: wrong2, lost };
}
function captionsOf(files, clips, own3) {
  const wrong2 = [];
  const found = /* @__PURE__ */ new Map();
  const alone = [];
  for (const file of files.filter((one) => CAPTION.test(one))) {
    const [name, words5] = [nameOf(stem2(file)), stem2(file).normalize("NFKC")];
    const same = clips.find((clip3) => nameOf(stem2(clip3)) === name);
    const [, last] = /[\s._(-]([^\s._()-]+(?:-[A-Za-z]{2,4})?)\)?$/u.exec(words5) ?? [];
    const tag = same ? own3 : last && tongueOf2(last);
    const clip2 = same ?? (tag && clips.find((one) => nameOf(stem2(one)) === nameOf(words5.slice(0, words5.lastIndexOf(last)).replace(/[\s._(-]+$/, ""))));
    if (clip2) found.set(clip2, { ...found.get(clip2), [tag]: file });
    else alone.push(basename2(file));
  }
  if (alone.length) wrong2.push({ key: "caption_alone", files: alone });
  const others = files.filter((one) => NOT_CAPTION.test(one)).map((one) => basename2(one));
  if (others.length) wrong2.push({ key: "caption_kind", files: others });
  return { found, wrong: wrong2 };
}
async function looked(folder, files, table) {
  const clips = files.filter((one) => CLIP.test(one));
  const { facts, wrong: above } = factsOf(table);
  const { scenes, wrong: inTable } = scenesOf(table, finder(clips));
  const wrong2 = [...above, ...inTable];
  if (!scenes.length) return { wrong: [...wrong2, { key: "no_rows" }] };
  const { start, nodes, rowOf } = nodesOf(scenes);
  const words5 = [facts.title, ...scenes.flatMap(({ ask, options, ending: ending2 }) => [ask, ending2?.title, ...options.map(({ label }) => label)])];
  const language2 = facts.language ?? languageOf(words5.join(" "));
  const story = {
    format: "interactive-story",
    formatVersion: 1,
    episode: { title: facts.title ?? basename2(folder), aspect: "16:9", ...facts.about ? { synopsis: facts.about } : {} },
    languages: { default: language2 },
    people: [],
    credits: {
      ...facts.author ? { author: facts.author } : {},
      ...facts.sources.length ? { sources: facts.sources } : {}
    },
    start,
    nodes
  };
  const ways = walked(story, rowOf);
  const open9 = inTable.some(({ key }) => LINKS.has(key));
  wrong2.push(...ways.wrong.filter(({ key }) => !open9 || key !== "unreached"));
  for (const id of ways.lost) delete nodes[id];
  const used = /* @__PURE__ */ new Map();
  for (const { file, row } of scenes) if (file) used.set(file, [...used.get(file) ?? [], row]);
  const seen = /* @__PURE__ */ new Map();
  await each2([...used], async ([file, row]) => {
    const clip2 = basename2(file);
    try {
      const { size: size2 } = await stat7(file);
      const one = await lookedAt(file, size2);
      seen.set(file, one);
      if (!one.sound) wrong2.push({ key: "no_sound", row, clip: clip2 });
      if (one.rate > HEAVY) wrong2.push({ key: "heavy", row, clip: clip2, rate: Math.round(one.rate) });
    } catch (error) {
      if (!(error instanceof MediaError) || error.code === "no_ffmpeg") throw error;
      wrong2.push({ key: error.code === "no_video" ? "no_picture" : "unreadable", row, clip: clip2 });
    }
  });
  story.episode.aspect = stageOf([...seen.values()]);
  for (const [file, one] of seen) for (const what2 of shapeOf(one, story.episode.aspect)) wrong2.push({ ...what2, row: used.get(file) });
  const captions = captionsOf(files, clips, language2);
  wrong2.push(...captions.wrong);
  const said_ = /* @__PURE__ */ new Map();
  for (const [clip2, tongues] of captions.found)
    for (const [tag, file] of Object.entries(seen.has(clip2) ? tongues : {})) {
      const cues = linesOfCaptions(wordsOf(await readFile9(file)));
      const { seconds } = seen.get(clip2);
      if (!cues.length) wrong2.push({ key: "caption_empty", file: basename2(file) });
      else if (cues[0].start >= seconds)
        wrong2.push({ key: "caption_late", file: basename2(file), at: Math.round(cues[0].start), seconds: Math.round(seconds) });
      else said_.set(clip2, { ...said_.get(clip2), [tag]: cues });
    }
  const covers = files.filter((one) => COVER.test(basename2(one))).sort((a, b) => stem2(a).length - stem2(b).length);
  if (covers.length > 1) wrong2.push({ key: "cover_many", file: basename2(covers[0]) });
  if (!covers.length) wrong2.push({ key: "cover_none" });
  else if (!(await probe(covers[0]).catch(() => null))?.video?.width) wrong2.push({ key: "cover_unreadable", file: basename2(covers[0]) });
  const left = clips.filter((one) => !used.has(one)).map((one) => basename2(one));
  if (left.length) wrong2.push({ key: "not_in_table", files: left });
  if (!facts.title) wrong2.push({ key: "no_title", name: basename2(folder) });
  if (!facts.author) wrong2.push({ key: "no_author" });
  return { wrong: wrong2, story, rowOf, seen, captions: said_, cover: covers[0] };
}
async function made(out2, { story, rowOf, seen, captions, cover }, tell) {
  const before = await readFile9(join12(out2, "manifest.json"), "utf8").then(JSON.parse, () => null);
  for (const name of ["clips", "images", ...captions.size ? ["subs"] : []]) await mkdir7(join12(out2, name), { recursive: true });
  const shown = Object.keys(story.nodes).filter((id) => story.nodes[id].kind === "scene");
  const wanted = [...new Set(shown.map((id) => rowOf[id].file))];
  const sound2 = gainOf(wanted.map((file) => seen.get(file)));
  const { gain } = sound2;
  const clips = /* @__PURE__ */ new Map();
  await each2(wanted, async (file, n) => {
    const { sha256 } = await hashOf(file);
    const asIs = seen.get(file).ready && !gain;
    const name = `clips/${plainName(stem2(file)) || `clip${n + 1}`}-${sha256.slice(0, 12)}-${asIs ? 0 : `${RECIPE2}${gain ? `.${Math.round(gain * 10)}` : ""}`}.mp4`;
    const to2 = join12(out2, name);
    if (!(await stat7(to2).catch(() => null))?.size) {
      tell(basename2(file), n + 1, wanted.length);
      const part2 = `${to2}.part`;
      await (asIs ? copyFile3(file, part2) : written(file, part2, seen.get(file), gain));
      await rename3(part2, to2);
    }
    const { seconds } = await withLength({ name, file: to2 });
    const subs = {};
    for (const [tag, cues] of Object.entries(captions.get(file) ?? {})) {
      subs[tag] = name.replace(/^clips\/(.*)\.mp4$/, `subs/$1.${tag}.vtt`);
      await writeFile6(join12(out2, subs[tag]), vtt(cues));
    }
    clips.set(file, { file: name, seconds, ...Object.keys(subs).length ? { captions: subs } : {} });
  });
  const front = "images/cover.jpg";
  if (cover) await picture(cover, join12(out2, front));
  else await frameAt(rowOf[story.start].file, join12(out2, front), seen.get(rowOf[story.start].file).seconds / 3);
  const whole = { ...story, cover: front, clips: Object.fromEntries(shown.map((id) => [id, clips.get(rowOf[id].file)])) };
  const names = [front, ...[...clips.values()].flatMap(({ file, captions: subs = {} }) => [file, ...Object.values(subs)])];
  const files = await Promise.all(
    [...new Set(names)].sort().map(async (name) => withLength({ name, file: join12(out2, name), ...await hashOf(join12(out2, name)) }))
  );
  const { format, formatVersion, ...rest2 } = whole;
  const manifest = {
    format,
    formatVersion,
    storyId: before?.storyId ?? newId(),
    // a table that was changed is the same story
    ...rest2,
    ...lengthOf(whole, whole.clips, {}),
    files: files.map(listed)
  };
  await writeFile6(join12(out2, "manifest.json"), `${JSON.stringify(manifest, null, 1)}
`);
  for (const { path: path3 } of before?.files ?? [])
    if (isPackagePath3(path3) && !files.some(({ name }) => name === path3)) await rm3(join12(out2, path3), { force: true });
  return { manifest, sound: sound2 };
}
async function importFilm(path3, given, tell = () => {
}) {
  const folder = resolve4(path3);
  const both = (one) => ({ lines: ["zh", "en"].map((language3) => said(one, language3)), wrong: true });
  if (!(await stat7(folder).catch(() => null))?.isDirectory()) return both({ key: "no_folder", path: path3 });
  const files = await filesIn(folder);
  const { table, wrong: none } = await tableIn(files, folder);
  if (none) return both(none);
  const { language: language2 } = table;
  const out2 = resolve4(given ?? join12(dirname6(folder), `${basename2(folder)}-story`));
  const there3 = (await readdir4(out2, { recursive: true, withFileTypes: true }).catch(() => [])).filter((one) => !one.isDirectory()).map((one) => relative2(out2, join12(one.parentPath, one.name)).split(sep3).join("/"));
  const found = await looked(folder, files, table);
  if (out2 === folder || there3.some((name) => !OURS2.test(name))) found.wrong.push({ key: "out_taken", path: typed(out2) });
  if (found.wrong.some(isError)) return { lines: listed2(found.wrong, language2), wrong: true };
  const { manifest, sound: sound2 } = await made(out2, found, tell);
  const { gain, was, held: held2 } = sound2;
  if (gain) found.wrong.push({ key: gain > 0 ? "sound_up" : "sound_down", gain: Math.abs(gain), was: String(was).replace("-", "\u2212") });
  if (held2) found.wrong.push({ key: "sound_held", held: held2 });
  const source = await readStory(out2);
  const checked = await check(source);
  if (checked.findings.some((one) => one.level === "error")) return { lines: [report(source, checked)], wrong: true };
  const { scenes, choices: choices2, endings, routes, routesCapped } = storyStats2(manifest, manifest.clips);
  const zh = language2 === "zh";
  const { title } = manifest.episode;
  const [play2, pack2] = [command("play", out2), command("pack", out2)];
  return {
    wrong: false,
    lines: [
      zh ? `\u300A${title}\u300B\u5DF2\u751F\u6210\uFF1A${scenes} \u4E2A\u7247\u6BB5\uFF0C${choices2} \u5904\u9009\u62E9\uFF0C${endings} \u4E2A\u7ED3\u5C40${manifest.seconds ? `\uFF0C\u65F6\u957F ${span(...manifest.seconds, "zh")}` : ""}\u3002${routesCapped ? "\u8D85\u8FC7 " : ""}${routes} \u6761\u8DEF\u7EBF\uFF0C\u5747\u53EF\u5230\u8FBE\u7ED3\u5C40\u3002` : `\u201C${title}\u201D is ready: ${count(scenes, "clip")}, ${count(choices2, "choice")}, ${count(endings, "ending")}${manifest.seconds ? `, ${span(...manifest.seconds)} to watch once` : ""}. ${routesCapped ? "More than " : ""}${routes} paths, and every one reaches an ending.`,
      ...listed2(found.wrong, language2),
      zh ? `\u672C\u673A\u8BD5\u73A9\uFF1A${play2}` : `Play it on this computer: ${play2}`,
      zh ? `\u6253\u5305\u4E3A\u53EF\u4E0A\u4F20\u7684\u6587\u4EF6\uFF1A${pack2}` : `Make it one file to upload: ${pack2}`
    ]
  };
}

// plugins/story/meeting.mjs
import * as core3 from "./core.mjs";
var { beginning, enumerateRoutes: enumerateRoutes2, explore, goOn, isSeen: isSeen4, linesOf: linesOf6, namesIn: namesIn4, routeSteps, waysOn, weigh: weigh2 } = core3;
var say = (value, language2) => typeof value === "string" ? value : value?.[language2] ?? Object.values(value ?? {})[0] ?? "";
var waysOf = (node2) => (node2.kind === "scene" ? [node2.next] : node2.kind === "choice" ? [node2.timeout?.to, ...node2.options.map((one) => one.to)] : node2.kind === "branch" ? [...node2.cases.map((one) => one.to), node2.else] : []).filter(Boolean);
var optionOf = (node2, id) => node2.options?.find((one) => one.id === id);
function detours(story) {
  const into = {};
  for (const [id, node2] of Object.entries(story.nodes)) for (const to2 of waysOf(node2)) (into[to2] ??= /* @__PURE__ */ new Set()).add(id);
  return Object.fromEntries(
    Object.entries(story.nodes).flatMap(([id, node2]) => {
      if (node2.kind !== "scene" || !node2.next || id === story.start) return [];
      const from = [...into[id] ?? []];
      return from.length && from.every((one) => story.nodes[one].kind === "branch" && waysOf(story.nodes[one]).includes(node2.next)) ? [[id, from[0]]] : [];
    })
  );
}
function aside(story, id) {
  const next = story.nodes[id]?.next;
  const from = Object.values(story.nodes).filter((node2) => waysOf(node2).includes(id));
  return Boolean(next) && from.length > 0 && from.every((node2) => node2.kind === "branch") && Object.entries(story.nodes).some(([other, node2]) => other !== id && waysOf(node2).includes(next));
}
var forgotten = (story) => (weigh2?.(story).choices ?? []).flatMap(
  ({ node: node2, same, seconds, meets }) => same || seconds !== void 0 ? [{ node: node2, ...meets && { at: meets }, ...same && { same } }] : []
);
function wordsAt(story, id) {
  const own3 = story.languages?.default;
  const node2 = story.nodes[id];
  if (node2.kind === "scene") return linesOf6(say(node2.text, own3)).map((line) => line.whole);
  if (node2.kind === "choice") return [say(node2.prompt, own3), ...node2.options.map((one) => say(one.label, own3))].filter(Boolean);
  return [say(node2.title, own3), say(node2.summary, own3)].filter(Boolean);
}
function toEnd(story, ahead, picks) {
  const taken = /* @__PURE__ */ new Set();
  for (let stops = 0; stops < 400; stops += 1) {
    const { node: node2 } = ahead.stop;
    if (node2 === null) return null;
    if (story.nodes[node2].kind === "ending") return picks.join("-") || "_";
    const ways = waysOn(story, ahead.stop);
    const pick = ways.find((way) => !taken.has(`${node2}.${way}`)) ?? ways.at(-1);
    if (story.nodes[node2].kind === "choice") taken.add(`${node2}.${pick}`), picks = [...picks, pick];
    ahead = goOn(story, ahead, pick);
  }
  return null;
}
function pathsOf(story) {
  const { routes, capped, loops: loops2 } = enumerateRoutes2(story);
  const keys = new Set(routes.map(({ key }) => key));
  if (!capped && !loops2 || !explore) return { keys: [...keys], whole: !capped && !loops2 };
  const met = /* @__PURE__ */ new Set();
  const add = (key) => {
    keys.add(key);
    for (const { node: node2, option } of routeSteps(story, key) ?? []) if (option !== void 0) met.add(`${node2}.${option}`);
  };
  [...keys].forEach(add);
  for (const { ahead, picks } of explore(story, beginning(story))) {
    const { node: node2 } = ahead.stop;
    if (story.nodes[node2].kind !== "choice") continue;
    for (const pick of waysOn(story, ahead.stop)) {
      const key = met.has(`${node2}.${pick}`) ? null : toEnd(story, goOn(story, ahead, pick), [...picks, pick]);
      if (key) add(key);
    }
  }
  return { keys: [...keys], whole: false };
}
function meetings(story, { keys } = pathsOf(story)) {
  const found = /* @__PURE__ */ new Map();
  for (const key of keys) {
    const scenes = [];
    const picks = [];
    const path3 = [];
    const way = [];
    let last = null;
    for (const { node: node2, option, only } of routeSteps(story, key) ?? []) {
      const { kind } = story.nodes[node2];
      if (kind === "branch") continue;
      if (only) {
        picks.push({ node: node2, option, only });
        continue;
      }
      const ways = found.get(node2) ?? /* @__PURE__ */ new Map();
      found.set(node2, ways);
      const name = path3.join(" ");
      if (!ways.has(name)) ways.set(name, { scenes: [...scenes], picks: [...picks], path: [...way], last });
      if (kind === "scene") scenes.push(node2);
      if (option !== void 0) picks.push({ node: node2, option });
      path3.push(`${node2}.${option ?? ""}`);
      way.push(kind === "choice" ? `${node2}.${option}` : node2);
      last = node2;
    }
  }
  const all = Object.fromEntries([...found].map(([id, ways]) => [id, [...ways.values()]]));
  const then = {};
  const several = (id) => all[id].length > 1;
  for (const [id, ways] of Object.entries(all))
    if (story.nodes[id].kind !== "scene" && several(id)) {
      const from = new Set(ways.map((way) => way.last));
      const [scene] = from;
      if (from.size === 1 && scene && all[scene].length === ways.length) (then[scene] ??= []).push(id);
    }
  const taken = new Set(Object.values(then).flat());
  return Object.keys(story.nodes).filter((id) => all[id] && several(id) && !taken.has(id)).map((id) => ({ id, ways: all[id], then: then[id] ?? [] }));
}
var HAN3 = /\p{Script=Han}/u;
var COUNT = /[二两三四五六七八九十百千半\d]/;
var clean = (text3) => text3.replace(/^[^：:]{1,40}[：:]\s*/, "").replace(/^[（(][^）)]*[）)]\s*/, "");
var runs = (text3) => HAN3.test(text3) ? text3.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((run2) => [...run2]) : text3.toLowerCase().split(/[^\p{L}\p{N}'’ -]+/u).map((run2) => run2.split(/\s+/).filter(Boolean)).filter((run2) => run2.length);
function shared(line, text3) {
  const han = HAN3.test(line);
  const least = han ? 4 : 3;
  const glue = han ? "" : " ";
  const there3 = runs(text3).map((run2) => `${glue}${run2.join(glue)}${glue}`);
  const out2 = [];
  const has = (piece) => there3.some((run2) => run2.includes(`${glue}${piece.join(glue)}${glue}`));
  for (const run2 of runs(line))
    for (let from = 0; from < run2.length; from += 1) {
      let to2 = from;
      while (to2 < run2.length && has(run2.slice(from, to2 + 1))) to2 += 1;
      const piece = run2.slice(from, to2);
      if (!piece.length) continue;
      if (piece.length >= least || han && piece.length === 3 && COUNT.test(piece[0])) {
        out2.push(piece.join(glue));
        from = to2 - 1;
      }
    }
  return out2;
}
function onlySome(story, { id, ways, then }) {
  const own3 = story.languages?.default;
  const here = [id, ...then].flatMap((one) => wordsAt(story, one)).filter((line) => !isSeen4(line)).map(clean);
  const before = ways.map((way) => [
    ...way.scenes.map((one) => [one, wordsAt(story, one).join("\n")]),
    ...way.picks.map(({ node: node2, option }) => [
      node2,
      [say(story.nodes[node2].prompt, own3), say(optionOf(story.nodes[node2], option)?.label, own3)].join("\n")
    ])
  ]);
  const everywhere = new Map(before.flat());
  const out2 = [];
  const all = Object.keys(story.nodes).filter((one) => ["scene", "choice", "ending"].includes(story.nodes[one].kind)).map((one) => wordsAt(story, one).join("\n"));
  const places = all.map((text3) => new Set(runs(text3).flat()));
  const telling = (words5) => HAN3.test(words5) ? all.filter((text3) => text3.includes(words5)).length <= 3 : words5.split(" ").some((word) => /\d|.{4}/u.test(word) && places.filter((one) => one.has(word)).length <= 3);
  const names = [...(core3.namesIn && namesIn4(story)) ?? []].flatMap(
    (name) => runs(name).map((run2) => run2.join(HAN3.test(name) ? "" : " "))
  );
  const named = (line) => names.filter(
    (name) => runs(line).some((run2) => ` ${run2.join(HAN3.test(name) ? "" : " ")} `.includes(HAN3.test(name) ? name : ` ${name} `))
  );
  for (const line of new Set(here))
    for (const [, text3] of everywhere)
      for (const words5 of [...shared(line, text3), ...named(line)]) {
        const has = (text_) => runs(text_).some((run2) => ` ${run2.join(HAN3.test(words5) ? "" : " ")} `.includes(HAN3.test(words5) ? words5 : ` ${words5} `));
        const not = before.flatMap((way, n) => way.some(([, one]) => has(one)) ? [] : [n + 1]);
        if (!not.length || not.length === ways.length || !(telling(words5) || names.includes(words5)) || out2.some((one) => one.words.includes(words5)))
          continue;
        for (let n = out2.length - 1; n >= 0; n -= 1) if (words5.includes(out2[n].words)) out2.splice(n, 1);
        out2.push({ words: words5, from: [...everywhere].filter(([, one]) => has(one)).map(([one]) => one), not });
      }
  return out2;
}
var LISTED = 12;
function some(ways) {
  if (ways.length <= LISTED) return ways.map((way, n) => [way, n + 1]);
  const items = (way) => /* @__PURE__ */ new Set([...way.scenes, ...way.picks.map((one) => `${one.node}.${one.option}`)]);
  const sets = ways.map(items);
  const all = new Set(sets.flatMap((set) => [...set]));
  const open9 = new Set([...all].flatMap((one) => [`+${one}`, `-${one}`]));
  const gives = (set) => [...open9].filter((one) => one[0] === "+" === set.has(one.slice(1)));
  const out2 = [];
  while (out2.length < LISTED) {
    const [best, n] = sets.map((set, at) => [out2.includes(at) ? [] : gives(set), at]).sort((a, b) => b[0].length - a[0].length)[0];
    if (!best.length) break;
    for (const one of best) open9.delete(one);
    out2.push(n);
  }
  return out2.sort((a, b) => a - b).map((n) => [ways[n], n + 1]);
}
var ASKED = [
  "Read the story once as a viewer has it, then each place below, path by path: you have seen only what stands on that path, and nobody in the story knows more than was said or shown to them there, or than they knew before it began. Ask:",
  "1. Does somebody say, know or answer to something that on this path nobody has told or shown them? Does the viewer meet a name, a number or a thing as known that this path never had?",
  "2. Is something here in a hand, on a table, in a pocket, that on this path was given away, left behind, broken or never found? Is somebody here, or missing, against what this path has just shown?",
  "3. Do the first lines follow from the last lines of each path? Is something told as new that on this path is known already, or taken for granted that was denied?",
  "4. Numbers, times, who did what: do they say the same as on each path?",
  "Facts only. Not how it is written, not what could be better, no path that is missing. Before you write a fault down, look for the line on that path that explains it after all, also a silent one in brackets; what somebody can know from their own past, or guesses, or what the story keeps from the viewer on purpose, is none. No fault at all is a good answer.",
  "Your answer, one line each: the place and its line, the words, on which path, and which line of which scene it goes against."
];
function written2(story, id) {
  const own3 = story.languages?.default;
  const node2 = story.nodes[id];
  const title = say(node2.title, own3);
  if (node2.kind === "scene") return [`${id} "${title}"`, ...wordsAt(story, id).map((line, n) => `  ${n + 1}. ${line}`)];
  if (node2.kind === "choice")
    return [
      `${id} is asked: ${say(node2.prompt, own3) || title}`,
      ...node2.options.map((one) => `  ${id}.${one.id} ${say(one.label, own3)}`),
      ...node2.timeout ? [`  ${id}.timeout nobody picks`] : []
    ];
  return [`${id} ending "${title}"`, `  ${say(node2.summary, own3)}`];
}
function sheet(story, open9, most = 24e3) {
  const paths = pathsOf(story);
  const all = meetings(story, paths).filter((one) => open9.includes(one.id));
  const parts = [];
  const texts = /* @__PURE__ */ new Map();
  let size2 = ASKED.join("").length;
  const own3 = story.languages?.default;
  for (const place of all) {
    const { id, ways, then } = place;
    const list2 = some(ways);
    const everybody = ways[0].scenes.filter((one) => ways.every((way) => way.scenes.includes(one)));
    const needs2 = /* @__PURE__ */ new Set([id, ...then, ...ways.flatMap((way) => [...way.scenes, ...way.picks.map((one) => one.node)])]);
    const lines = [
      `${[id, ...then].join(" and ")}: ${ways.length} paths lead here.${everybody.length ? ` Seen on all of them: ${everybody.join(", ")}.` : ""} Everything else only on some.`,
      ...list2.map(([way, n]) => `  path ${n}: ${way.path.join(" > ")}`),
      ...list2.length < ways.length ? [`  and ${ways.length - list2.length} more, made of the same parts`] : [],
      ...[...new Set(ways.map((way) => way.last))].filter((one) => one && story.nodes[one].kind === "scene").map((one) => `  just before, in ${one}: ${wordsAt(story, one).slice(-2).join(" / ")}`),
      ...onlySome(story, place).slice(0, 8).map(
        (one) => `  look here first: "${one.words}" stands in ${one.from.join(", ")} and nowhere on path ${one.not.slice(0, 8).join(", ")}${one.not.length > 8 ? " \u2026" : ""}`
      )
    ];
    const fresh = [...needs2].filter((one) => !texts.has(one)).map((one) => [one, written2(story, one)]);
    const more = [...lines, ...fresh.flatMap(([, rows]) => rows)].join("\n").length;
    if (parts.length && size2 + more > most) break;
    size2 += more;
    for (const [one, rows] of fresh) texts.set(one, rows);
    parts.push(lines.join("\n"));
    place.shown = true;
  }
  const order = [.../* @__PURE__ */ new Set([...enumerateRoutes2(story).routes.flatMap((route) => route.nodes), ...texts.keys()])].filter(
    (id) => texts.has(id)
  );
  const places = all.filter((one) => one.shown).map((one) => one.id);
  return {
    places,
    left: all.length - places.length,
    lines: places.length ? [
      `"${say(
        story.episode?.title,
        own3
      )}": the places where paths meet again. Each is written once and read by people who have done, seen and heard different things before.`,
      ...paths.whole ? [] : [
        `Not every path is here: this story has too many to be read one by one${enumerateRoutes2(story).loops ? ", because one can go round in it" : ""}. These are ${paths.keys.length} of them, and every pick is on at least one. Say so in your answer.`
      ],
      ...ASKED,
      "",
      "THE STORY, each part once",
      ...order.flatMap((id) => texts.get(id)),
      "",
      "WHERE PATHS MEET",
      ...parts
    ] : []
  };
}

// story-kit/src/meet.mjs
function meet({ story }, path3, only) {
  const open9 = Object.keys(story.nodes).filter((id) => isOpen(story, id));
  if (open9.length) throw new KitError(`Not every scene has its text yet: ${open9.join(", ")}.`);
  const all = meetings(story).map((one) => one.id);
  if (!all.length) return ["No place in this story is reached on more than one path, so there is nothing to read."];
  const asked4 = only.length ? all.filter((id) => only.includes(id)) : all;
  const { lines, places } = sheet(story, asked4);
  const left = asked4.filter((id) => !places.includes(id));
  return [
    ...lines,
    "",
    ...left.length ? [`These were the first ${places.length} places. Then the others: ${command("meet", path3, ...left)}`] : [],
    `If somebody has asked you to read this: answer them, and change nothing. If you have written the story: look each fault up yourself. What is really one you put right with the fewest words, only there: the line says what is true on every path; or somebody says it on the path that lacks it; or a branch parts them. Then ${command(
      "check",
      path3
    )}`
  ];
}

// story-kit/src/cli.mjs
import { pickText as pickText8 } from "./core.mjs";

// story-kit/src/new.mjs
import { mkdir as mkdir8, readdir as readdir5, writeFile as writeFile7 } from "node:fs/promises";
import { join as join13, resolve as resolve5 } from "node:path";

// story-kit/src/starter.mjs
var SCHEMA = "https://raw.githubusercontent.com/Pominis/pominis/main/story-kit/story.schema.json";
var WORDS = {
  en: {
    title: "My story",
    who: "MIA",
    text: "It is late, and the door is open.\nMIA: The name before the colon is the person speaking.\nMIA (quietly): Words in brackets are never read aloud.",
    prompt: "Do you go in?",
    options: ["Go in", "Close the door"],
    endings: [
      ["Inside", "Write the ending for someone who went in."],
      ["Outside", "Write the ending for someone who stayed outside."]
    ],
    scene: "The open door",
    done: "one scene, one question, two endings",
    next: "Play it; then change a line of the file and save, and the page begins again with your words:"
  },
  zh: {
    title: "\u6211\u7684\u6545\u4E8B",
    who: "\u5C0F\u96E8",
    text: "\u591C\u6DF1\u4E86\uFF0C\u95E8\u5F00\u7740\u3002\n\u5C0F\u96E8\uFF1A\u5192\u53F7\u524D\u9762\u662F\u8BF4\u8BDD\u7684\u4EBA\u3002\n\u5C0F\u96E8\uFF08\u5C0F\u58F0\uFF09\uFF1A\u62EC\u53F7\u91CC\u7684\u5B57\uFF0C\u89C2\u4F17\u770B\u4E0D\u5230\u3002",
    prompt: "\u8FDB\u53BB\u5417\uFF1F",
    options: ["\u8FDB\u53BB", "\u5173\u4E0A\u95E8"],
    endings: [
      ["\u95E8\u91CC", "\u8FD9\u91CC\u5199\u8FDB\u95E8\u4EE5\u540E\u7684\u7ED3\u5C40\u3002"],
      ["\u95E8\u5916", "\u8FD9\u91CC\u5199\u6CA1\u6709\u8FDB\u95E8\u7684\u7ED3\u5C40\u3002"]
    ],
    scene: "\u5F00\u7740\u7684\u95E8",
    done: "\u4E00\u573A\uFF0C\u4E00\u4E2A\u95EE\u9898\uFF0C\u4E24\u4E2A\u7ED3\u5C40",
    next: "\u5148\u64AD\u653E\u4E00\u6B21\uFF0C\u518D\u6539\u6587\u4EF6\u91CC\u7684\u4E00\u53E5\u8BDD\u5E76\u4FDD\u5B58\uFF0C\u9875\u9762\u5C31\u4F1A\u7528\u4F60\u7684\u6587\u5B57\u91CD\u65B0\u5F00\u59CB\uFF1A"
  }
};
function starter(language2 = "en") {
  const t = WORDS[language2];
  return {
    ...SCHEMA.includes("<") ? {} : { $schema: SCHEMA },
    format: "interactive-story",
    formatVersion: 1,
    episode: { title: t.title, aspect: "9:16" },
    languages: { default: language2 === "zh" ? "zh-CN" : "en" },
    people: [{ name: t.who }],
    start: "door",
    nodes: {
      door: { kind: "scene", title: t.scene, text: t.text, next: "ask" },
      ask: {
        kind: "choice",
        prompt: t.prompt,
        options: [
          { id: "enter", label: t.options[0], to: "inside" },
          { id: "close", label: t.options[1], to: "outside" }
        ]
      },
      inside: { kind: "ending", title: t.endings[0][0], summary: t.endings[0][1] },
      outside: { kind: "ending", title: t.endings[1][0], summary: t.endings[1][1] }
    }
  };
}

// story-kit/src/new.mjs
async function begin(path3, language2) {
  const folder = resolve5(path3);
  if ((await readdir5(folder).catch((error) => error.code === "ENOTDIR" ? ["a file"] : [])).length)
    throw new KitError(`${typed(folder)} is not empty: name a new folder.`);
  await mkdir8(folder, { recursive: true });
  const file = join13(folder, "story.json");
  await writeFile7(file, `${JSON.stringify(starter(language2), null, 2)}
`, { flag: "wx" });
  const t = WORDS[language2];
  return [language2 === "zh" ? `${typed(file)}\uFF1A${t.done}\u3002` : `${typed(file)}: ${t.done}.`, t.next, `  ${command("play", path3)}`];
}

// story-kit/src/pack.mjs
import { mkdir as mkdir9, readFile as readFile12, writeFile as writeFile8, copyFile as copyFile4, readdir as readdir7 } from "node:fs/promises";
import { dirname as dirname8, join as join15 } from "node:path";
import { checkShape as checkShape5, openStory as openStory2, pickText as pickText7, voicesIn } from "./core.mjs";

// plugins/story/pack/offline.mjs
import { existsSync as existsSync6 } from "node:fs";
import { open as open7, readFile as readFile11, readdir as readdir6, rename as rename4, rm as rm4 } from "node:fs/promises";
import { basename as basename3, dirname as dirname7, join as join14 } from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// story-kit/src/zip.mjs
import { open as open6, readFile as readFile10 } from "node:fs/promises";
import { crc32, deflateRawSync } from "node:zlib";
var WORDS2 = /\.(html|js|json|txt|md|vtt)$/;
var MOST4 = 4294967295;
async function zipFiles(path3, entries, signal) {
  const out2 = await open6(path3, "w");
  const list2 = [];
  let at = 0;
  const write = async (...parts) => {
    for (const part2 of parts) {
      await out2.write(part2, 0, part2.length, at);
      at += part2.length;
    }
    if (at > MOST4) throw new Error("more than 4 GB: too large for this ZIP");
  };
  const now = /* @__PURE__ */ new Date();
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  const day = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
  try {
    for (const one of entries) {
      signal?.throwIfAborted();
      const plain5 = one.data ?? await readFile10(one.file);
      const packed = WORDS2.test(one.name) ? deflateRawSync(plain5) : plain5;
      const data = packed.length < plain5.length ? packed : plain5;
      const name = Buffer.from(one.name);
      const facts = Buffer.alloc(26);
      [20, 2048, data === plain5 ? 0 : 8, time, day].forEach((value, n) => facts.writeUInt16LE(value, n * 2));
      [crc32(plain5), data.length, plain5.length].forEach((value, n) => facts.writeUInt32LE(value, 10 + n * 4));
      facts.writeUInt16LE(name.length, 22);
      const where = Buffer.alloc(14);
      where.writeUInt32LE(at, 10);
      list2.push(Buffer.from([80, 75, 1, 2, 20, 3]), facts, where, name);
      await write(Buffer.from([80, 75, 3, 4]), facts, name, data);
    }
    const from = at;
    await write(...list2);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(101010256, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(at - from, 12);
    end.writeUInt32LE(from, 16);
    await write(end);
  } finally {
    await out2.close();
  }
}

// plugins/story/pack/offline.mjs
import { pickText as pickText6 } from "./core.mjs";

// plugins/story/pack/texts.mjs
var IFRAME = (address) => `<iframe src="${address}" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>`;
var MORE = {
  ja: {
    episode: "\u7B2C{number}\u8A71",
    unpack: "\u8868\u793A\u3055\u308C\u307E\u305B\u3093\u304B\uFF1F \u5148\u306B ZIP \u3092\u3059\u3079\u3066\u5C55\u958B\u3057\u3001\u5C55\u958B\u3057\u305F\u30D5\u30A9\u30EB\u30C0\u306E index.html \u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002",
    by: "\u4F5C\uFF1A{name}",
    ai: { generated: "AI \u306B\u3088\u308B\u5236\u4F5C", assisted: "AI \u3092\u4E00\u90E8\u4F7F\u7528" },
    from: "\u300E{title}\u300F\u3092\u3082\u3068\u306B\u6539\u5909",
    first: "\u3001\u539F\u4F5C {name}",
    home: "\u30A6\u30A7\u30D6\u3067\u898B\u308B\uFF1A{url}",
    change: `\u81EA\u5206\u306E\u30A8\u30F3\u30C7\u30A3\u30F3\u30B0\u3092\u66F8\u3051\u307E\u3059
\u4F5C\u8005\u306F\u3001\u307B\u304B\u306E\u4EBA\u304C\u3053\u306E\u30B9\u30C8\u30FC\u30EA\u30FC\u3092\u5909\u3048\u3001\u305D\u308C\u3092\u4EBA\u306B\u6E21\u3059\u3053\u3068\u3092\u8A8D\u3081\u3066\u3044\u307E\u3059\u3002\u539F\u4F5C\u8005\u306E\u540D\u524D\u306F\u6B8B\u308A\u307E\u3059\u3002
Pominis Studio \u306E\u6700\u521D\u306E\u30DA\u30FC\u30B8\u306B\u3053\u306E ZIP \u3092\u843D\u3068\u3059\u3068\u3001\u7D9A\u304D\u3092\u66F8\u3051\u307E\u3059\u3002`,
    ask: `\u5909\u3048\u305F\u3044\u3068\u304D
\u4F5C\u8005\u306F\u6539\u5909\u3092\u8A8D\u3081\u3066\u3044\u307E\u305B\u3093\u3002\u5148\u306B\u4F5C\u8005\u306B\u5C0B\u306D\u3066\u304F\u3060\u3055\u3044\u3002`,
    again: `\u5909\u3048\u305F\u3044\u3068\u304D
Pominis Studio \u306E\u6700\u521D\u306E\u30DA\u30FC\u30B8\u306B\u3053\u306E ZIP \u3092\u843D\u3068\u3059\u3068\u3001\u307E\u305F\u7DE8\u96C6\u3067\u304D\u307E\u3059\u3002`,
    readme: `\u300E{series}\u300F{rest}{by}

\u898B\u304B\u305F
1. \u5148\u306B ZIP \u3092\u3059\u3079\u3066\u5C55\u958B\u3057\u307E\u3059\u3002ZIP \u306E\u4E2D\u304B\u3089\u76F4\u63A5\u958B\u3044\u3066\u3082\u518D\u751F\u3067\u304D\u307E\u305B\u3093\u3002
2. index.html \u3092\u30C0\u30D6\u30EB\u30AF\u30EA\u30C3\u30AF\u3057\u307E\u3059\u3002Chrome\u3001Edge\u3001Safari\u3001Firefox \u306E\u3069\u308C\u3067\u3082\u898B\u3089\u308C\u3001\u30A4\u30F3\u30BF\u30FC\u30CD\u30C3\u30C8\u306F\u4E0D\u8981\u3067\u3059\u3002
\u30D5\u30A9\u30EB\u30C0\u306E\u4E2D\u8EAB\u306F\u4E00\u7DD2\u306B\u3057\u3066\u304A\u3044\u3066\u304F\u3060\u3055\u3044\u3002\u30D5\u30A9\u30EB\u30C0\u306E\u540D\u524D\u306F\u5909\u3048\u3089\u308C\u307E\u3059\u304C\u3001index.html \u3060\u3051\u3092\u53D6\u308A\u51FA\u3055\u306A\u3044\u3067\u304F\u3060\u3055\u3044\u3002

\u898B\u305F\u5834\u6240\u3068\u898B\u3064\u3051\u305F\u30A8\u30F3\u30C7\u30A3\u30F3\u30B0\u306F\u3001\u4F7F\u3063\u305F\u30D6\u30E9\u30A6\u30B6\u306B\u3060\u3051\u8A18\u9332\u3055\u308C\u307E\u3059\u3002\u5225\u306E\u30D6\u30E9\u30A6\u30B6\u3067\u958B\u3044\u305F\u308A\u3001\u30D5\u30A9\u30EB\u30C0\u3092\u79FB\u3057\u305F\u308A\u3059\u308B\u3068\u3001
\u6700\u521D\u304B\u3089\u306B\u306A\u308B\u3053\u3068\u304C\u3042\u308A\u307E\u3059\u3002

\u30A6\u30A7\u30D6\u306B\u7F6E\u304F
\u30D5\u30A9\u30EB\u30C0\u3092\u305D\u306E\u307E\u307E\u3069\u3053\u304B\u306E\u30A6\u30A7\u30D6\u30B9\u30DA\u30FC\u30B9\u306B\u7F6E\u304D\u3001\u305D\u306E\u30A2\u30C9\u30EC\u30B9\u3092\u958B\u304F\u3068\u898B\u3089\u308C\u307E\u3059\u3002\u30C7\u30FC\u30BF\u30D9\u30FC\u30B9\u3082\u307B\u304B\u306E\u30D7\u30ED\u30B0\u30E9\u30E0\u3082\u4E0D\u8981\u3067\u3059\u3002
\u30B9\u30DE\u30FC\u30C8\u30D5\u30A9\u30F3\u3084\u30BF\u30D6\u30EC\u30C3\u30C8\u3067\u306F\u3053\u306E\u30D5\u30A9\u30EB\u30C0\u3092\u76F4\u63A5\u958B\u3051\u307E\u305B\u3093\u304C\u3001\u30A6\u30A7\u30D6\u306B\u7F6E\u3051\u3070\u898B\u3089\u308C\u307E\u3059\u3002
\u81EA\u5206\u306E\u30DA\u30FC\u30B8\u306E\u4E2D\u306B\u5165\u308C\u308B\u306B\u306F\u3001\u6B21\u306E 1 \u884C\u3092\u52A0\u3048\u307E\u3059\uFF08\u30A2\u30C9\u30EC\u30B9\u306F\u81EA\u5206\u306E\u3082\u306E\u306B\uFF09\uFF1A
${IFRAME("https://\u3042\u306A\u305F\u306E\u30A2\u30C9\u30EC\u30B9/\u3053\u306E\u30D5\u30A9\u30EB\u30C0/")}

{change}

\u30D5\u30A9\u30EB\u30C0\u306E\u4E2D\u8EAB
index.html   \u3053\u308C\u3092\u958B\u304D\u307E\u3059
CREDITS.md   \u4F7F\u308F\u308C\u3066\u3044\u308B\u97F3\u3084\u753B\u50CF\u306E\u4F5C\u8005\u3068\u30E9\u30A4\u30BB\u30F3\u30B9\uFF08\u4F7F\u308F\u308C\u3066\u3044\u306A\u3051\u308C\u3070\u3042\u308A\u307E\u305B\u3093\uFF09
player       \u30A6\u30A7\u30D6\u30D7\u30EC\u30FC\u30E4\u30FC\u3068\u3001\u305D\u3053\u306B\u542B\u307E\u308C\u308B\u30AA\u30FC\u30D7\u30F3\u30BD\u30FC\u30B9\u30BD\u30D5\u30C8\u30A6\u30A7\u30A2\u306E\u30E9\u30A4\u30BB\u30F3\u30B9\uFF08LICENSES.txt\uFF09
episode      \u3053\u306E\u30A8\u30D4\u30BD\u30FC\u30C9\uFF1A\u30B9\u30C8\u30FC\u30EA\u30FC\uFF08manifest.json\u3001\u516C\u958B\u5F62\u5F0F interactive-story \u7B2C 1 \u7248\uFF09\u3001\u52D5\u753B\u3001\u753B\u50CF\u3001\u97F3\u697D\u3001\u5B57\u5E55
\u30D5\u30A9\u30F3\u30C8\u306F\u304A\u4F7F\u3044\u306E\u30B3\u30F3\u30D4\u30E5\u30FC\u30BF\u306E\u3082\u306E\u3067\u3059\u3002\u540C\u68B1\u3057\u3066\u3044\u307E\u305B\u3093\u3002
`
  },
  ko: {
    episode: "{number}\uD654",
    unpack: "\uC544\uBB34\uAC83\uB3C4 \uC548 \uBCF4\uC774\uB098\uC694? \uBA3C\uC800 ZIP\uC744 \uBAA8\uB450 \uD480\uACE0, \uD47C \uD3F4\uB354\uC758 index.html\uC744 \uC5EC\uC138\uC694.",
    by: "{name} \uC9C0\uC74C",
    ai: { generated: "AI\uB85C \uC81C\uC791", assisted: "AI\uC758 \uB3C4\uC6C0\uC744 \uBC1B\uC74C" },
    from: "\u300A{title}\u300B\uC744(\uB97C) \uBC14\uD0D5\uC73C\uB85C \uD568",
    first: ", \uC6D0\uC791 {name}",
    home: "\uC6F9\uC5D0\uC11C \uBCF4\uAE30: {url}",
    change: `\uB098\uB9CC\uC758 \uC5D4\uB529\uC744 \uC4F8 \uC218 \uC788\uC2B5\uB2C8\uB2E4
\uC791\uAC00\uB294 \uB2E4\uB978 \uC0AC\uB78C\uC774 \uC774 \uC2A4\uD1A0\uB9AC\uB97C \uBC14\uAFB8\uACE0 \uADF8\uAC83\uC744 \uC804\uD558\uB294 \uAC83\uC744 \uD5C8\uB77D\uD588\uC2B5\uB2C8\uB2E4. \uC6D0\uC791\uC790\uC758 \uC774\uB984\uC740 \uADF8\uB300\uB85C \uB0A8\uC2B5\uB2C8\uB2E4.
Pominis Studio \uCCAB \uD398\uC774\uC9C0\uC5D0 \uC774 ZIP\uC744 \uB193\uC73C\uBA74 \uC774\uC5B4\uC11C \uC4F8 \uC218 \uC788\uC2B5\uB2C8\uB2E4.`,
    ask: `\uBC14\uAFB8\uACE0 \uC2F6\uB2E4\uBA74
\uC791\uAC00\uAC00 \uBCC0\uACBD\uC744 \uD5C8\uB77D\uD558\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4. \uBA3C\uC800 \uC791\uAC00\uC5D0\uAC8C \uBB3C\uC5B4\uBCF4\uC138\uC694.`,
    again: `\uBC14\uAFB8\uACE0 \uC2F6\uB2E4\uBA74
Pominis Studio \uCCAB \uD398\uC774\uC9C0\uC5D0 \uC774 ZIP\uC744 \uB193\uC73C\uBA74 \uB2E4\uC2DC \uD3B8\uC9D1\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.`,
    readme: `\u300A{series}\u300B {rest}{by}

\uBCF4\uB294 \uBC29\uBC95
1. \uBA3C\uC800 ZIP\uC744 \uBAA8\uB450 \uD478\uC138\uC694. ZIP \uC548\uC5D0\uC11C \uBC14\uB85C \uC5F4\uBA74 \uC7AC\uC0DD\uB418\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.
2. index.html\uC744 \uB354\uBE14 \uD074\uB9AD\uD558\uC138\uC694. Chrome, Edge, Safari, Firefox\uC5D0\uC11C \uC5F4\uB9AC\uBA70 \uC778\uD130\uB137\uC774 \uD544\uC694 \uC5C6\uC2B5\uB2C8\uB2E4.
\uD3F4\uB354 \uC548\uC758 \uD30C\uC77C\uC740 \uD568\uAED8 \uB450\uC138\uC694. \uD3F4\uB354 \uC774\uB984\uC740 \uBC14\uAFD4\uB3C4 \uB418\uC9C0\uB9CC index.html\uB9CC \uB530\uB85C \uBE7C\uB0B4\uC9C0 \uB9C8\uC138\uC694.

\uBCF8 \uACF3\uACFC \uCC3E\uC740 \uC5D4\uB529\uC740 \uC0AC\uC6A9\uD55C \uBE0C\uB77C\uC6B0\uC800\uC5D0\uB9CC \uAE30\uC5B5\uB429\uB2C8\uB2E4. \uB2E4\uB978 \uBE0C\uB77C\uC6B0\uC800\uC5D0\uC11C \uC5F4\uAC70\uB098 \uD3F4\uB354\uB97C \uC62E\uAE30\uBA74 \uCC98\uC74C\uBD80\uD130 \uC2DC\uC791\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.

\uC6F9\uC5D0 \uC62C\uB9AC\uAE30
\uD3F4\uB354\uB97C \uADF8\uB300\uB85C \uC544\uBB34 \uC6F9 \uACF5\uAC04\uC5D0\uB098 \uC62C\uB9AC\uACE0 \uADF8 \uC8FC\uC18C\uB97C \uC5F4\uBA74 \uB429\uB2C8\uB2E4. \uB370\uC774\uD130\uBCA0\uC774\uC2A4\uB3C4 \uB2E4\uB978 \uD504\uB85C\uADF8\uB7A8\uB3C4 \uD544\uC694 \uC5C6\uC2B5\uB2C8\uB2E4.
\uD734\uB300\uD3F0\uACFC \uD0DC\uBE14\uB9BF\uC740 \uC774 \uD3F4\uB354\uB97C \uBC14\uB85C \uC5F4 \uC218 \uC5C6\uC9C0\uB9CC, \uC6F9\uC5D0 \uC62C\uB9AC\uBA74 \uBCFC \uC218 \uC788\uC2B5\uB2C8\uB2E4.
\uB0B4 \uD398\uC774\uC9C0 \uC548\uC5D0 \uB123\uC73C\uB824\uBA74 \uB2E4\uC74C \uD55C \uC904\uC744 \uCD94\uAC00\uD558\uC138\uC694(\uC8FC\uC18C\uB294 \uC790\uC2E0\uC758 \uAC83\uC73C\uB85C):
${IFRAME("https://\uB0B4\uC8FC\uC18C/\uC774\uD3F4\uB354/")}

{change}

\uD3F4\uB354\uC5D0 \uB4E4\uC5B4 \uC788\uB294 \uAC83
index.html   \uC774\uAC83\uC744 \uC5EC\uC138\uC694
CREDITS.md   \uC4F0\uC778 \uC18C\uB9AC\uC640 \uADF8\uB9BC\uC758 \uC791\uAC00\uC640 \uB77C\uC774\uC120\uC2A4(\uC5C6\uC73C\uBA74 \uC774 \uD30C\uC77C\uB3C4 \uC5C6\uC2B5\uB2C8\uB2E4)
player       \uC6F9 \uD50C\uB808\uC774\uC5B4\uC640 \uADF8 \uC548\uC758 \uC624\uD508 \uC18C\uC2A4 \uC18C\uD504\uD2B8\uC6E8\uC5B4 \uB77C\uC774\uC120\uC2A4(LICENSES.txt)
episode      \uC774 \uC5D0\uD53C\uC18C\uB4DC: \uC2A4\uD1A0\uB9AC(manifest.json, \uACF5\uAC1C \uD615\uC2DD interactive-story 1\uD310), \uB3D9\uC601\uC0C1, \uADF8\uB9BC, \uC74C\uC545, \uC790\uB9C9
\uAE00\uAF34\uC740 \uC0AC\uC6A9\uD558\uB294 \uCEF4\uD4E8\uD130\uC758 \uAC83\uC774\uBA70 \uB4E4\uC5B4 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.
`
  },
  es: {
    episode: "Episodio {number}",
    unpack: "\xBFNo se ve nada? Descomprime antes todo el ZIP y abre index.html en la carpeta descomprimida.",
    by: "De {name}",
    ai: { generated: "Hecho con IA", assisted: "Con ayuda de IA" },
    from: "A partir de \xAB{title}\xBB",
    first: ", de {name}",
    home: "En la web: {url}",
    change: `Puedes escribir tu propio final
El autor permite que otros cambien esta historia y compartan el resultado; su nombre se queda en ella.
Suelta este ZIP en la primera p\xE1gina de Pominis Studio para seguir escribiendo.`,
    ask: `Para cambiarla
El autor no ha dado permiso para cambios. Preg\xFAntale antes.`,
    again: `Para cambiarla
Suelta este ZIP en la primera p\xE1gina de Pominis Studio y podr\xE1s editarla otra vez.`,
    readme: `{series} {rest}{by}

C\xF3mo verla
1. Descomprime antes todo el ZIP. Desde dentro del ZIP no funciona.
2. Haz doble clic en index.html. Se abre en tu navegador: Chrome, Edge, Safari o Firefox, sin internet.
Deja juntos los archivos de la carpeta. Puedes cambiarle el nombre, pero no saques index.html de ella.

Lo que has visto y los finales que has encontrado se recuerdan solo en el navegador que usas. En otro navegador, o si mueves
la carpeta, puede que empieces desde el principio.

En la web
Sube la carpeta entera, tal cual, a cualquier espacio web y abre su direcci\xF3n. No necesita base de datos ni otro programa.
Los m\xF3viles y las tabletas no pueden abrir la carpeta directamente; cuando est\xE1 en la web, s\xED.
Para mostrarla dentro de una p\xE1gina tuya, a\xF1ade esta l\xEDnea (con tu direcci\xF3n):
${IFRAME("https://tu.sitio/esta-carpeta/")}

{change}

Qu\xE9 hay en la carpeta
index.html   abre este
CREDITS.md   de qui\xE9n son los sonidos y las im\xE1genes, y sus licencias (no est\xE1 cuando no hay ninguno)
player       el reproductor web y las licencias del software de c\xF3digo abierto que contiene (LICENSES.txt)
episode      este episodio: la historia (manifest.json, versi\xF3n 1 del formato p\xFAblico interactive-story), v\xEDdeos,
             im\xE1genes, m\xFAsica y subt\xEDtulos
Las fuentes son las de tu ordenador; no se incluye ninguna.
`
  }
};

// plugins/story/pack/offline.mjs
var PLAYER = join14(dirname7(fileURLToPath2(import.meta.url)), "../player/dist");
var WORDS3 = join14(PLAYER, "../words");
var TEXTS = {
  zh: {
    episode: "\u7B2C{number}\u96C6",
    unpack: "\u65E0\u6CD5\u6253\u5F00\uFF1F\u8BF7\u5148\u5B8C\u6574\u89E3\u538B\u538B\u7F29\u5305\uFF0C\u518D\u6253\u5F00\u5176\u4E2D\u7684 index.html\u3002",
    by: "\u4F5C\u8005 {name}",
    ai: { generated: "AI \u751F\u6210", assisted: "AI \u8F85\u52A9\u521B\u4F5C" },
    from: "\u6539\u7F16\u81EA\u300A{title}\u300B",
    first: "\uFF0C\u539F\u4F5C {name}",
    home: "\u5728\u7EBF\u89C2\u770B\uFF1A{url}",
    change: `\u4F60\u53EF\u4EE5\u5199\u81EA\u5DF1\u7684\u7ED3\u5C40
\u4F5C\u8005\u5DF2\u5F00\u653E\u6539\u7F16\uFF0C\u6539\u7F16\u540E\u7684\u4F5C\u54C1\u53EF\u4EE5\u5206\u4EAB\uFF0C\u5E76\u4FDD\u7559\u539F\u4F5C\u8005\u7F72\u540D\u3002
\u5C06\u6B64\u538B\u7F29\u5305\u62D6\u5165 Pominis Studio \u9996\u9875\uFF0C\u5373\u53EF\u7EE7\u7EED\u521B\u4F5C\u3002`,
    ask: `\u6539\u7F16\u6B64\u6545\u4E8B
\u4F5C\u8005\u672A\u5F00\u653E\u6539\u7F16\uFF0C\u8BF7\u5148\u8054\u7CFB\u4F5C\u8005\u3002`,
    again: `\u7EE7\u7EED\u7F16\u8F91
\u5C06\u6B64\u538B\u7F29\u5305\u62D6\u5165 Pominis Studio \u9996\u9875\uFF0C\u5373\u53EF\u7EE7\u7EED\u7F16\u8F91\u3002`,
    readme: `\u300A{series}\u300B{rest}{by}

\u89C2\u770B\u65B9\u6CD5
1. \u5B8C\u6574\u89E3\u538B\u538B\u7F29\u5305\u3002\u5728\u538B\u7F29\u5305\u5185\u76F4\u63A5\u6253\u5F00\u65E0\u6CD5\u64AD\u653E\u3002
2. \u53CC\u51FB index.html\uFF0C\u4F7F\u7528\u6D4F\u89C8\u5668\u89C2\u770B\u3002\u652F\u6301 Chrome\u3001Edge\u3001Safari\u3001Firefox\uFF0C\u65E0\u9700\u8054\u7F51\u3002
\u8BF7\u4FDD\u6301\u6587\u4EF6\u5939\u5185\u5BB9\u5B8C\u6574\u3002\u6587\u4EF6\u5939\u53EF\u4EE5\u91CD\u547D\u540D\uFF0C\u4F46\u8BF7\u52FF\u5355\u72EC\u79FB\u51FA index.html\u3002

\u89C2\u770B\u8FDB\u5EA6\u548C\u5DF2\u89E3\u9501\u7684\u7ED3\u5C40\u4EC5\u4FDD\u5B58\u5728\u5F53\u524D\u6D4F\u89C8\u5668\u4E2D\u3002\u66F4\u6362\u6D4F\u89C8\u5668\u6216\u79FB\u52A8\u6587\u4EF6\u5939\u540E\uFF0C\u90E8\u5206\u6D4F\u89C8\u5668\u4F1A\u91CD\u65B0\u8BB0\u5F55\u3002

\u53D1\u5E03\u5230\u7F51\u4E0A
\u5C06\u6574\u4E2A\u6587\u4EF6\u5939\u4E0A\u4F20\u5230\u4EFB\u610F\u7F51\u9875\u7A7A\u95F4\uFF0C\u6253\u5F00\u5BF9\u5E94\u7F51\u5740\u5373\u53EF\u89C2\u770B\u3002\u65E0\u9700\u6570\u636E\u5E93\u6216\u5176\u4ED6\u7A0B\u5E8F\u3002
\u624B\u673A\u548C\u5E73\u677F\u65E0\u6CD5\u76F4\u63A5\u6253\u5F00\u6B64\u6587\u4EF6\u5939\uFF0C\u53D1\u5E03\u5230\u7F51\u4E0A\u540E\u5373\u53EF\u89C2\u770B\u3002
\u5982\u9700\u5D4C\u5165\u7F51\u9875\uFF0C\u8BF7\u6DFB\u52A0\u4EE5\u4E0B\u4EE3\u7801\uFF08\u66FF\u6362\u4E3A\u4F60\u7684\u7F51\u5740\uFF09\uFF1A
<iframe src="https://\u4F60\u7684\u7F51\u5740/\u8FD9\u4E2A\u6587\u4EF6\u5939/" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>

{change}

\u6587\u4EF6\u5939\u5185\u5BB9
index.html   \u7531\u6B64\u6253\u5F00
CREDITS.md   \u7B2C\u4E09\u65B9\u58F0\u97F3\u548C\u56FE\u7247\u7684\u4F5C\u8005\u4E0E\u8BB8\u53EF\uFF08\u672A\u4F7F\u7528\u5219\u65E0\u6B64\u6587\u4EF6\uFF09
player       \u7F51\u9875\u64AD\u653E\u5668\u53CA\u5176\u5F00\u6E90\u8F6F\u4EF6\u8BB8\u53EF\uFF08LICENSES.txt\uFF09
episode      \u672C\u96C6\u5185\u5BB9\uFF1A\u6545\u4E8B\uFF08manifest.json\uFF0C\u516C\u5F00\u7684 interactive-story \u683C\u5F0F\u7B2C 1 \u7248\uFF09\u3001\u89C6\u9891\u3001\u56FE\u7247\u3001\u97F3\u4E50\u548C\u5B57\u5E55
\u5B57\u4F53\u4F7F\u7528\u672C\u673A\u5B57\u4F53\uFF0C\u672A\u53E6\u884C\u9644\u5E26\u3002
`
  },
  en: {
    episode: "Episode {number}",
    unpack: "Nothing here? Unpack the whole ZIP first, then open index.html in the unpacked folder.",
    by: "By {name}",
    ai: { generated: "Made with AI", assisted: "AI-assisted" },
    from: "Changed from \u201C{title}\u201D",
    first: " by {name}",
    home: "On the web: {url}",
    change: `You may write your own ending
The author lets others change this story and pass on the result; the author's name stays on it.
Drop this ZIP on the first page of Pominis Studio to write on.`,
    ask: `To change it
The author has not agreed to changes. Please ask first.`,
    again: `To change it
Drop this ZIP on the first page of Pominis Studio, and you can edit the story again.`,
    readme: `{series} {rest}{by}

How to watch
1. Unpack the whole ZIP first. It cannot play from inside the ZIP.
2. Double-click index.html. It opens in your browser: Chrome, Edge, Safari or Firefox, no internet needed.
Keep the files in the folder together. You can rename the folder, but do not take index.html out of it.

What you have seen, and the endings you found, are remembered only in the browser you use. In another browser, or after
moving the folder, you may have to start from the beginning.

On the web
Upload the whole folder as it is to any web space and open its address. It needs no database and no other program.
Phones and tablets cannot open the folder itself; once it is on the web, they can.
To show it inside a page of your own, add this line (with your address):
<iframe src="https://your.site/this-folder/" allow="autoplay; fullscreen; web-share; screen-wake-lock" style="width:360px;height:640px;border:0"></iframe>

{change}

What is in the folder
index.html   open this
CREDITS.md   whose sounds and pictures are in it, and their licences (not there when none are)
player       the web player and the licences of the open-source software in it (LICENSES.txt)
episode      this episode: the story (manifest.json, version 1 of the public interactive-story format), videos,
             pictures, music and captions
The fonts are the ones on your computer; none are included.
`
  }
};
async function translated(folder, { default: own3, text: text3 = [] }) {
  const first = (tag) => tag.toLowerCase().split("-")[0];
  const told3 = new Set([own3, ...text3].map(first));
  const tags = (await readdir6(folder).catch(() => [])).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5));
  const found = {};
  for (const tag of tags.sort())
    if (tag !== "en" && tag !== "zh" && told3.has(first(tag)))
      try {
        found[tag] = JSON.parse(await readFile11(join14(folder, `${tag}.json`), "utf8"));
      } catch (error) {
        throw new PackError("words_wrong", `words/${tag}.json: ${error.message}`);
      }
  return found;
}
var words3 = (language2) => by(language2, { ...TEXTS, ...MORE });
var html = (text3) => text3.replace(/[&<>"']/g, (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" })[sign]);
var script = (name, value) => Buffer.from(
  `window.${name}=${JSON.stringify(value).replace(
    /[\u007f-\uffff]/g,
    (sign) => `\\u${sign.charCodeAt(0).toString(16).padStart(4, "0")}`
  )};
`,
  "latin1"
);
function titles(manifest) {
  const own3 = manifest.languages.default;
  const title = pickText6(manifest.episode.title, own3).trim();
  const series = pickText6(manifest.series?.title, own3).trim() || title;
  const { number: number2 } = manifest.episode;
  return [series, number2 === void 0 ? "" : words3(own3).episode.replace("{number}", number2), title === series ? "" : title];
}
function whose({ credits = {}, parents: [first] = [], url, languages: { default: own3 } }) {
  const t = words3(own3);
  const say4 = (text3) => text3 === void 0 ? "" : pickText6(text3, own3).trim();
  const put2 = (text3, value) => value.name || value.title || value.url ? text3.replace(/\{\w+\}/, () => Object.values(value)[0]) : "";
  const rows = [
    [put2(t.by, { name: say4(credits.author) }), t.ai[credits.ai]].filter(Boolean).join(" \xB7 "),
    first ? put2(t.from, { title: say4(first.title) }) + put2(t.first, { name: say4(first.author) }) : "",
    url ? put2(t.home, { url }) : ""
  ].filter(Boolean);
  return { by: rows.map((row) => `
${row}`).join(""), change: credits.remix === void 0 ? t.again : credits.remix ? t.change : t.ask };
}
var fileName = (name) => name.replace(/[\x00-\x1f\x7f\\/:*?"<>|\u2028\u2029]/g, " ").replace(/\s+/g, " ").replace(/^[ .]+|[ .]+$/g, "").slice(0, 80).replace(/[ .]+$/, "") || "episode";
function page2(built, title, language2) {
  const changes = [
    ['<html lang="zh-CN">', `<html lang="${html(language2)}">`],
    [
      "<title></title>",
      `<title>${html(
        title
      )}</title>
    <style>body{background:#000;color:#ddd;font:16px/1.6 sans-serif}#unpack{margin:20vh auto 0;max-width:26em;padding:0 24px;opacity:0;animation:unpack .3s 2s forwards}@keyframes unpack{to{opacity:1}}</style>`
    ],
    ['<script defer src="./assets/', '<script defer src="./player/episode.js"></script>\n    <script defer src="./player/assets/'],
    ["<!-- data-packages: where episode packages live, relative to this page or absolute (another origin needs CORS). -->\n    ", ""],
    // gone as soon as the player runs; what is left of this page when somebody opens it inside the ZIP
    ['<div id="root" data-packages="../p/"></div>', `<div id="root" data-offline><p id="unpack">${html(words3(language2).unpack)}</p></div>`]
  ];
  for (const [from, to2] of changes) {
    if (built.split(from).length !== 2) throw new PackError("player_missing", `the player's page has changed: ${from.trim()}`);
    built = built.replace(from, () => to2);
  }
  return built;
}
async function player(folder) {
  if (!existsSync6(join14(folder, "index.html"))) throw new PackError("player_missing", "the player is not built (pominis/build.sh story)");
  return (await readdir6(folder, { recursive: true, withFileTypes: true })).filter((one) => one.isFile()).map(
    (one) => join14(one.parentPath, one.name).slice(folder.length + 1).split("\\").join("/")
  ).sort();
}
function called2(manifest) {
  const [series, part2, title] = titles(manifest);
  const { parents = [], credits, languages } = manifest;
  const by2 = parents.length && credits?.author ? pickText6(credits.author, languages.default).trim() : "";
  return fileName(
    [series, part2 || title].filter(Boolean).join("-").slice(0, by2 ? Math.max(20, 76 - by2.length) : 80) + (by2 ? ` (${by2})` : "")
  );
}
async function offline({ manifest, text: text3, files, credits = null, beside = {} }, from = PLAYER, spoken = WORDS3) {
  const own3 = manifest.languages.default;
  const [series, part2, title] = titles(manifest);
  const { by: by2, change } = whose(manifest);
  const folder = called2(manifest);
  const built = await player(from);
  const says = await translated(spoken, manifest.languages);
  const read3 = async (name) => {
    const one = files.find((file) => file.name === name);
    return one.data ?? readFile11(one.file);
  };
  const ahead = [
    ...new Set([...Object.values(manifest.music ?? {}), ...Object.values(manifest.sounds ?? {}).flat()].map((one) => one.file))
  ].sort();
  const texts = {};
  for (const { name } of files) if (name.startsWith("subs/")) texts[name] = (await read3(name)).toString("utf8");
  const sounds = {};
  for (const name of ahead) sounds[name] = (await read3(name)).toString("base64");
  return {
    folder,
    entries: [
      {
        name: "index.html",
        data: Buffer.from(page2(await readFile11(join14(from, "index.html"), "utf8"), [title || part2, series].filter(Boolean).join(" \xB7 "), own3))
      },
      {
        name: "README.txt",
        data: Buffer.from(
          `\uFEFF${words3(own3).readme.replace("{series}", () => series).replace("{rest}", () => [part2, title].filter(Boolean).join(" ")).replace("{by}", () => by2).replace("{change}", () => change)}`.replace(/\n/g, "\r\n")
        )
      },
      // so that the oldest editors show it right
      ...credits ? [{ name: "CREDITS.md", data: Buffer.from(credits) }] : [],
      {
        name: "player/episode.js",
        data: script("pominisEpisode", {
          folder: "episode/",
          manifest: text3,
          texts,
          ...Object.keys(says).length ? { words: says } : {},
          ...ahead.length ? { soundsIn: "player/sounds.js" } : {},
          ...Object.keys(beside).length ? { beside } : {}
        })
      },
      ...ahead.length ? [{ name: "player/sounds.js", data: script("pominisSounds", sounds) }] : [],
      ...built.filter((name) => name !== "index.html").map((name) => ({ name: `player/${name}`, file: join14(from, name) })),
      ...files.map(({ name, file, data }) => ({ name: `episode/${name}`, ...data ? { data } : { file } })),
      { name: `episode/${MANIFEST}`, data: Buffer.from(text3) }
    ]
  };
}
async function together(list2, from = PLAYER, spoken = WORDS3) {
  const at = list2.map(({ manifest }, n) => n ? `episode-${manifest.episode.number ?? n + 1}/` : "");
  const all = await Promise.all(
    list2.map((one, n) => {
      const others = list2.flatMap(({ manifest }, m) => m === n ? [] : [[manifest.storyId, `${n ? "../" : ""}${at[m]}index.html`]]);
      return offline({ ...one, beside: Object.fromEntries(others) }, from, spoken);
    })
  );
  return {
    folder: all[0].folder,
    folders: at,
    entries: all.flatMap(
      ({ entries }, n) => n ? entries.filter(({ name }) => name !== "README.txt").map((one) => ({ ...one, name: at[n] + one.name })) : entries
    )
  };
}
async function writeZip(path3, { folder, entries }, signal) {
  const part2 = join14(dirname7(path3), `.${basename3(path3)}.${process.pid}.part`);
  try {
    await zipFiles(
      part2,
      entries.map((one) => ({ ...one, name: `${folder}/${one.name}` })),
      signal
    );
    const file = await open7(part2, "r+");
    try {
      const { size: size2 } = await file.stat();
      const end = Buffer.alloc(22);
      await file.read(end, 0, 22, size2 - 22);
      const [bytes, from] = [end.readUInt32LE(12), end.readUInt32LE(16)];
      if (from !== 4294967295) {
        const list2 = Buffer.alloc(bytes);
        await file.read(list2, 0, bytes, from);
        for (let at = 0; at < bytes; at += 46 + list2.readUInt16LE(at + 28) + list2.readUInt16LE(at + 30) + list2.readUInt16LE(at + 32)) {
          list2[at + 5] = 3;
          list2.writeUInt32LE(33188 << 16 >>> 0, at + 38);
        }
        await file.write(list2, 0, bytes, from);
      }
    } finally {
      await file.close();
    }
    await rename4(part2, path3);
  } catch (error) {
    await rm4(part2, { force: true });
    throw error;
  }
}

// story-kit/src/pack.mjs
async function withId({ story, text: text3, file, path: path3 }) {
  if (story.storyId) return story;
  const storyId = newId();
  const refuse = (why) => new KitError(`${path3} ${why}: put "storyId": "${storyId}" into it, beside "formatVersion".`);
  const next = text3.replace(/"formatVersion"\s*:\s*1(?=\s*[,}])/, (found) => `${found}, "storyId": "${storyId}"`);
  if (JSON.parse(next).storyId !== storyId) throw refuse("is written in an unusual way");
  await writeFile8(file, next).catch((error) => {
    throw refuse(`cannot be written (${error.code})`);
  });
  return { ...story, storyId };
}
async function ready({ story: given, folder }) {
  const story = leaving2(given);
  const files = await Promise.all(
    usedFiles(story).sort().map(async (name) => withLength({ name, file: join15(folder, name), ...await hashOf(join15(folder, name)) }))
  );
  const { seconds: _before, ...plain5 } = { ...completed(story), files: files.map(listed) };
  const manifest = { ...plain5, ...lengthOf(plain5, plain5.clips, voicesIn(plain5)) };
  return { manifest, text: `${JSON.stringify(manifest, null, 1)}
`, files };
}
async function fromProject(root) {
  const opened = openStory2(JSON.parse(await readFile12(join15(root, "story/story.json"), "utf8")));
  if (!opened.ok) throw new KitError(`story/story.json: ${opened.findings[0].code}`);
  return pack({
    root,
    story: opened.story,
    me: await maker2(),
    keep: join15(root, ".openfilm/cache/pominis-share")
  });
}
async function onePage(entries) {
  const read3 = async (name) => {
    const { data, file } = entries.find((one) => typeof name === "string" ? one.name === name : name.test(one.name));
    return (data ?? await readFile12(file)).toString("utf8");
  };
  const [page3, story, player3, licences] = await Promise.all(
    ["index.html", "player/episode.js", /^player\/assets\/.*\.js$/, "player/LICENSES.txt"].map(read3)
  );
  const bare2 = page3.replace(/ *<script defer src="[^"]*"><\/script>\n/g, "");
  const parts = [story, player3].map((code) => `<script>${inPage(code)}</script>
`).join("");
  const all = bare2.replace("</body>", () => `${parts}<script type="text/plain">
${inPage(licences)}</script>
</body>`);
  if (bare2.includes("<script") || !all.includes("window.pominisEpisode=")) throw new KitError("The player's page has changed.");
  return all;
}
var playerIn = async (folder, player3) => [
  ...(await readdir7(join15(player3, "assets"))).map((name) => ({
    name: `${folder}player/assets/${name}`,
    file: join15(player3, "assets", name)
  })),
  { name: `${folder}player/LICENSES.txt`, file: join15(player3, "LICENSES.txt") }
];
async function lay(out2, whole, entries) {
  if (/\.zip$/i.test(out2)) return writeZip(out2, { ...whole, entries });
  for (const { name, data, file } of entries) {
    const to2 = join15(out2, name);
    await mkdir9(dirname8(to2), { recursive: true });
    await (data ? writeFile8(to2, data) : copyFile4(file, to2));
  }
}
async function packSeries(sources, given, player3) {
  const made2 = [];
  for (const source of sources) {
    const one = source.project ? await fromProject(source.project) : await ready({ ...source, story: await withId(source) });
    made2.push({ ...one, credits: source.credits });
  }
  const name = ({ manifest }) => `\u201C${pickText7(manifest.episode.title, manifest.languages.default)}\u201D`;
  const [first] = made2;
  const id = first.manifest.series?.id;
  for (const one of made2)
    if (!id || one.manifest.series?.id !== id)
      throw new KitError(
        `${name(one)} has ${one.manifest.series ? "another `series`" : "no `series`"}. Episodes have the same one: "series": { "id": "${id ?? newId()}", "title": "\u2026" }`
      );
  const numbers = made2.map(({ manifest }, n) => manifest.episode.number ?? n + 1);
  if (new Set(numbers).size < made2.length)
    throw new KitError(`Two of these episodes have the same number (${numbers.join(", ")}): \`episode.number\`.`);
  const notes = [];
  for (const [n, one] of made2.slice(0, -1).entries()) {
    const { manifest } = one;
    const after = made2[n + 1].manifest;
    const goOn2 = Object.values(manifest.nodes).filter((node2) => node2.kind === "ending" && node2.continues);
    if (!goOn2.length) notes.push(`Nobody gets on from ${name(one)}: no ending of it has "continues": true.`);
    if (!manifest.episode.next && !goOn2.some((node2) => node2.next)) {
      manifest.episode = { ...manifest.episode, next: after.storyId };
      one.text = `${JSON.stringify(manifest, null, 1)}
`;
      notes.push(
        `${name(one)} does not say which episode comes after it. Here it leads to ${name(made2[n + 1])}; put "next": "${after.storyId}" into its \`episode\`.`
      );
    }
    for (const [key, { type, carry, values }] of Object.entries(after.variables ?? {})) {
      const before = manifest.variables?.[key];
      const says = (one_, ...ways) => ways.includes(one_);
      if (!says(carry, "in", "both")) continue;
      if (!before || !says(before.carry, "out", "both"))
        notes.push(`${name(made2[n + 1])} takes \`${key}\` from the episode before, and ${name(one)} does not hand it on ("carry": "out").`);
      else if (before.type !== type || type === "enum" && before.values.some((value) => !values.includes(value)))
        notes.push(
          `\`${key}\` is not the same in ${name(one)} and ${name(
            made2[n + 1]
          )}: where it does not fit, the later one begins with \`initial\`.`
        );
    }
  }
  for (const one of made2) {
    const [bad] = checkShape5(one.manifest, { published: true }).filter((found) => found.level === "error");
    if (bad) throw new KitError(`${name(one)}: ${bad.code} ${bad.place}`);
  }
  const whole = await together(made2, join15(player3, "offline"), join15(player3, "words"));
  const entries = [...whole.entries, ...(await Promise.all(whole.folders.map((folder) => playerIn(folder, player3)))).flat()];
  const out2 = given ?? `${whole.folder}.zip`;
  if (/\.html?$/i.test(out2)) throw new KitError("Several episodes are a folder or a .zip, no single page.");
  await mkdir9(dirname8(out2), { recursive: true });
  await lay(out2, whole, entries);
  return { out: out2, files: entries.length, episodes: made2.map(({ manifest }) => manifest.storyId), notes };
}
async function packStory(source, given, player3) {
  const made2 = source.project ? await fromProject(source.project) : await ready({ ...source, story: await withId(source) });
  const whole = await offline({ ...made2, credits: source.credits }, join15(player3, "offline"), join15(player3, "words"));
  const entries = [...whole.entries, ...await playerIn("", player3)];
  const alone = !made2.manifest.files.length;
  const out2 = given ?? `${whole.folder}.${alone && !made2.manifest.parents?.length ? "html" : "zip"}`;
  await mkdir9(dirname8(out2), { recursive: true });
  if (/\.html?$/i.test(out2)) {
    if (!alone) throw new KitError("Only a story in words alone is one page. This one has files: pack it as a .zip or into a folder.");
    await writeFile8(out2, await onePage(entries));
  } else await lay(out2, whole, entries);
  return { out: out2, manifest: made2.manifest, files: entries.length, left: made2.left ?? [] };
}

// story-kit/src/play.mjs
import { spawn as spawn2 } from "node:child_process";
import { createReadStream as createReadStream3, watch } from "node:fs";
import { readFile as readFile13, stat as stat8 } from "node:fs/promises";
import { createServer } from "node:http";
import { extname as extname2, join as join16, sep as sep4 } from "node:path";
var TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".vtt": "text/vtt; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".m4a": "audio/mp4"
};
var FOLLOW = '<script src="/follow.js"></script>';
var html2 = (text3) => text3.replace(/[&<>]/g, (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[sign]);
function show(address) {
  const { platform, env } = process;
  if (env.CI || env.BROWSER === "none" || env.SSH_CONNECTION || platform === "linux" && !env.DISPLAY && !env.WAYLAND_DISPLAY) return;
  const [program, ...words5] = platform === "darwin" ? ["open", address] : platform === "win32" ? ["cmd", "/c", "start", "", address] : ["xdg-open", address];
  spawn2(program, words5, { stdio: "ignore", detached: true, windowsHide: true }).on("error", () => {
  }).unref();
}
var LEFT = 60;
async function play(path3, { player: player3, port: port2 = 4321, language: language2 = "en", log = () => {
}, left = () => {
} }) {
  let now = null;
  const waiting = /* @__PURE__ */ new Set();
  const read3 = async () => {
    try {
      const next = await readStory(path3);
      const found = await check(next, language2);
      now = { ...next, page: found.findings.some((one) => one.level === "error") ? report(next, found, language2) : null };
      log(report(next, found, language2));
    } catch (error) {
      now = { ...now, page: error.message };
      log(error.message);
    }
  };
  await read3();
  const send = async (req, res, file) => {
    const facts = await stat8(file).catch(() => null);
    if (!facts?.isFile()) {
      res.writeHead(404);
      return res.end();
    }
    const head = {
      "content-type": TYPES[extname2(file)] ?? "application/octet-stream",
      "accept-ranges": "bytes",
      "cache-control": "no-cache"
    };
    const part2 = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    let from = 0;
    let to2 = facts.size - 1;
    if (part2?.[1]) {
      from = Number(part2[1]);
      if (part2[2]) to2 = Math.min(to2, Number(part2[2]));
    } else if (part2?.[2]) from = Math.max(0, facts.size - Number(part2[2]));
    if (from > to2) {
      res.writeHead(facts.size ? 416 : 200, { "content-range": `bytes */${facts.size}` });
      return res.end();
    }
    res.writeHead(part2 ? 206 : 200, {
      ...head,
      "content-length": to2 - from + 1,
      ...part2 ? { "content-range": `bytes ${from}-${to2}/${facts.size}` } : {}
    });
    createReadStream3(file, { start: from, end: to2 }).on("error", () => res.destroy()).pipe(res);
  };
  const server = createServer(async (req, res) => {
    const own3 = `127.0.0.1:${server.address().port}`;
    if (![own3, own3.replace("127.0.0.1", "localhost")].includes(req.headers.host)) {
      res.writeHead(403);
      return res.end();
    }
    let at;
    try {
      at = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      res.writeHead(400);
      return res.end();
    }
    const text3 = (type, words5) => {
      res.writeHead(200, { "content-type": TYPES[type], "cache-control": "no-store" });
      res.end(words5);
    };
    if (at === "/follow.js") return text3(".js", "new EventSource('/changed').onmessage = () => location.reload();");
    if (at === "/changed") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
      res.write(":\n\n");
      waiting.add(res);
      return res.on("close", () => waiting.delete(res));
    }
    if (at === "/" && now.page)
      return text3(
        ".html",
        `<!doctype html><meta charset="utf-8"><title>Not yet</title><body style="margin:8vh auto;max-width:46em;padding:0 20px;font:15px/1.6 ui-monospace,monospace;white-space:pre-wrap">${html2(
          now.page
        )}

Save the story, and this page checks it again.${FOLLOW}`
      );
    if (at === "/") {
      if (!req.url.includes("story=")) {
        res.writeHead(302, { location: "/?story=/story/story.json" });
        return res.end();
      }
      return text3(".html", (await readFile13(join16(player3, "index.html"), "utf8")).replace("</head>", `${FOLLOW}</head>`));
    }
    if (at === "/story/story.json") return text3(".json", JSON.stringify(now.story ? completed(now.story, now.file ?? now.path) : {}));
    const base = at.startsWith("/story/") ? now.folder : player3;
    const file = join16(base, at.replace(/^\/story\//, "/"));
    if (!file.startsWith(base + sep4)) {
      res.writeHead(404);
      return res.end();
    }
    return send(req, res, file);
  });
  for (let tries = 0; ; tries += 1) {
    try {
      await new Promise((done, fail) => {
        server.once("error", fail);
        server.listen(port2 + tries, "127.0.0.1", done);
      });
      break;
    } catch (error) {
      if (error.code !== "EADDRINUSE" || tries > 20) throw error;
    }
  }
  let soon;
  const follow = now?.file ? watch(now.folder, { recursive: true }, () => {
    clearTimeout(soon);
    soon = setTimeout(async () => {
      await read3();
      for (const res of waiting) res.write("data: new\n\n");
    }, 120);
  }) : null;
  let alone = 0;
  const looks = setInterval(() => {
    alone = waiting.size ? 0 : alone + 1;
    if (alone >= LEFT) left();
  }, 6e4);
  return {
    address: `http://127.0.0.1:${server.address().port}/`,
    close: async () => {
      clearInterval(looks);
      follow?.close();
      server.closeAllConnections();
      server.close();
      await now?.close?.();
    }
  };
}

// story-kit/src/write.mjs
import { mkdir as mkdir10, readFile as readFile14, rename as rename5, stat as stat9, writeFile as writeFile9 } from "node:fs/promises";
import { join as join17, resolve as resolve6 } from "node:path";
import { forFile as forFile3, openStory as openStory4, unquoted, withNames as withNames2 } from "./core.mjs";

// plugins/story/outline.mjs
import * as core4 from "./core.mjs";

// plugins/story/kinds.mjs
import { readingSeconds as readingSeconds3 } from "./core.mjs";
var MESSAGE = "std.message";
var QUICK = 3;
var plain4 = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var say2 = (value, language2) => typeof value === "string" ? value : value?.[language2] ?? Object.values(value ?? {})[0] ?? "";
function translated2(id, node2, open9) {
  const { what: what2, script: _script, ...rest2 } = node2;
  if (node2.kind === "scene") return [[id, { ...rest2, text: open9(id) }]];
  if (node2.kind === "choice" && Array.isArray(node2.options)) {
    const options = node2.options.map((option) => {
      const { then: _then, on, ...one } = option ?? {};
      return typeof on === "string" && on.trim() ? { ...one, x: { ...one.x, on: on.trim() } } : one;
    });
    if (!plain4(node2.timeout)) return [[id, { ...rest2, options }]];
    const { then: _late, ...timeout } = node2.timeout;
    return [[id, { ...rest2, options, timeout }]];
  }
  if (node2.kind !== "ending") return [[id, rest2]];
  const { message, ...ending2 } = rest2;
  const card = { ...ending2, ...what2 ? { summary: what2 } : {} };
  return plain4(message) && !node2.after ? [
    [id, { ...card, after: `${id}_m` }],
    [`${id}_m`, writes(message)]
  ] : [[id, card]];
}
function writes({ by: by2, text: text3, replies }) {
  const list2 = (Array.isArray(replies) ? replies : []).slice(0, 3).map((one, n) => ({ id: "abc"[n], label: one?.label ?? "", ...one?.answer ? { answer: one.answer } : {} }));
  const colon = /[\u3400-\u9fff]/.test(String(by2)) ? "\uFF1A" : ": ";
  return {
    kind: MESSAGE,
    version: 1,
    config: { character: by2 ?? "", message: text3 ?? "", replies: list2 },
    outcomes: Object.fromEntries(list2.map((one) => [one.id, {}])),
    fallback: { outcome: "a", text: `${by2 ?? ""}${colon}${text3 ?? ""}` }
  };
}
var choices = (nodes) => Object.entries(nodes ?? {}).filter(([, node2]) => node2?.kind === "choice" && Array.isArray(node2.options));
function malformed(outline) {
  const out2 = [];
  const add = (node2, text3) => out2.push({ level: "error", node: node2, text: text3, code: "craft_message" });
  for (const [id, node2] of Object.entries(outline?.nodes ?? {})) {
    if (node2?.kind !== "ending" || node2.message === void 0) continue;
    const { message } = node2;
    if (node2.setback) add(id, "A path that breaks off has no `message`: the viewer goes back to the choice.");
    else if (!plain4(message) || !String(message.by ?? "").trim() || !String(message.text ?? "").trim() || !Array.isArray(message.replies) || !message.replies.length || message.replies.length > 3 || message.replies.some((one) => !String(one?.label ?? "").trim()))
      add(
        id,
        '`message` is { "by": NAME, "text": what they write, "replies": one to three of { "label": what one can answer, "answer": what comes back } }.'
      );
  }
  return out2;
}
function kindFindings(story, { names = null } = {}) {
  const out2 = [];
  const own3 = story.languages?.default;
  const add = (node2, code, text3) => out2.push({ level: "warning", node: node2, text: text3, code });
  for (const [id, node2] of choices(story.nodes)) {
    const label = (option) => say2(option.label, own3);
    const late = node2.timeout?.to;
    if (node2.timer <= QUICK) {
      if (node2.timeout === void 0)
        add(
          id,
          "craft_late",
          `In ${node2.timer} seconds one acts or does not. Not to have acted is a path of its own: \`"timeout": { "to": \u2026 }\` in place of \`default\`.`
        );
      const words5 = [say2(node2.prompt, own3), ...node2.options.map(label)].join("");
      const reads = readingSeconds3(words5);
      if (reads > node2.timer + 0.5)
        add(
          id,
          "craft_quick",
          `Nobody has read this in ${node2.timer} seconds (it takes about ${Math.round(reads * 10) / 10}): one option of two or three words, no question or a very short one, and the scene before has shown what is to be done. Or more time.`
        );
    }
    const same = late === void 0 ? [] : node2.options.filter((option) => option.to === late).map((option) => option.id);
    if (same.length)
      add(
        id,
        "craft_silent",
        `Who says and does nothing comes to the same place as with option ${same.join(
          ", "
        )}. Either silence is an answer and gets a scene of its own, or that option is the \`default\` and there is no \`timeout\`.`
      );
    for (const option of node2.options)
      if (option.otherwise === "locked" && !say2(option.lockedText, own3).trim())
        add(
          id,
          "craft_locked",
          `Option ${option.id} "${label(
            option
          )}" can be locked and does not say why: \`lockedText\`, a few words of the story about what was done or missed ("You gave the letter back").`
        );
  }
  if (names)
    for (const [id, node2] of Object.entries(story.nodes)) {
      const by2 = node2.kind === "ending" ? (node2.remarks ?? []).map((one) => say2(one?.by, own3)) : node2.kind === MESSAGE ? [say2(node2.config?.character, own3)] : [];
      for (const name of new Set(by2))
        if (name && !names.includes(name)) add(id, "craft_who", `"${name}" is nobody of this story: the names are ${names.join(", ")}.`);
    }
  return out2;
}

// plugins/story/outline.mjs
var { enumerateRoutes: enumerateRoutes3, isSeen: isSeen5, linesOf: linesOf7, namesIn: namesIn5, openStory: openStory3, readingSeconds: readingSeconds4, validateStory, withNames } = core4;
var sentence3 = core4.sentence ?? ((one) => one.code);
function readJson(text3) {
  try {
    return JSON.parse(text3);
  } catch (first) {
    let inside2 = false;
    let out2 = "";
    for (let at2 = 0; at2 < text3.length; at2 += 1) {
      const sign = text3[at2];
      if (inside2 && sign === "\\") {
        out2 += sign + (text3[at2 += 1] ?? "");
        continue;
      }
      if (sign === '"') inside2 = !inside2;
      out2 += inside2 && sign === "\n" ? "\\n" : inside2 && sign === "	" ? "\\t" : inside2 && sign === "\r" ? "" : sign;
    }
    try {
      return JSON.parse(out2);
    } catch {
    }
    const at = Number(/position (\d+)/.exec(first.message)?.[1]);
    throw new Error(
      Number.isFinite(at) ? `line ${text3.slice(0, at).split("\n").length}, near ${JSON.stringify(text3.slice(Math.max(0, at - 30), at + 10))}` : first.message
    );
  }
}
var say3 = (value, language2) => typeof value === "string" ? value : value?.[language2] ?? Object.values(value ?? {})[0] ?? "";
var tongueOf3 = (outline) => outline?.language ?? (/\p{Script=Han}/u.test(JSON.stringify(outline ?? "")) ? "zh-CN" : "en");
function storyOf(outline) {
  const nodes = Object.fromEntries(
    Object.entries(outline.nodes && typeof outline.nodes === "object" ? outline.nodes : {}).flatMap(
      ([id, node2]) => !node2 || typeof node2 !== "object" ? [[id, node2]] : translated2(id, node2, open2)
    )
  );
  return {
    format: "pominis.story",
    formatVersion: 3,
    episode: {
      title: outline.title ?? "",
      aspect: outline.aspect ?? "9:16",
      ...outline.premise ? { synopsis: outline.premise } : {},
      ...typeof outline.genre === "string" && outline.genre.trim() ? { genre: outline.genre.trim().slice(0, 40) } : {}
    },
    ...peopleOf(outline).length ? { people: withNames([], peopleOf(outline)) } : {},
    languages: { default: tongueOf3(outline) },
    ...outline.variables ? { variables: outline.variables } : {},
    ...outline.start ? { start: outline.start } : {},
    nodes,
    studio: { clips: {}, layout: {}, playtest: { routes: {} } }
  };
}
var peopleOf = (outline) => (Array.isArray(outline?.people) ? outline.people : []).map((one) => String(one?.name ?? "").trim()).filter(Boolean);
var LENGTHS = {
  short: { seconds: 120, minutes: "1 to 2", onOneWay: [2, 4], scenes: [3, 7], pictures: 40 },
  normal: { seconds: 240, minutes: "3 to 5", onOneWay: [5, 7], scenes: [8, 13], pictures: 80 },
  long: { seconds: 480, minutes: "7 to 9", onOneWay: [8, 14], scenes: [15, 26], pictures: 160 },
  /* a film one plays: everybody is seen speaking, and each line somebody says is a shot that is paid for, so it is short ("One Light Goes Off": 25 shots, $6.62). A picture is a shot, and stands four seconds */
  film: { seconds: 120, minutes: "about 2", onOneWay: [3, 5], scenes: [6, 9], pictures: 51, stands: 4, said: [20, 30] }
};
var lengthOf2 = (outline) => Object.hasOwn(LENGTHS, outline?.length) ? outline.length : "normal";
var ECHO = 10;
var PICTURE2 = 6;
var LINE = 4.2;
var CHOOSING = 6;
var FACES = 9;
var SHOT = 8;
function shotsFor(lines) {
  const quiet2 = [];
  lines.forEach(({ who, seconds }, n) => {
    if (who) return;
    if (n && !lines[n - 1].who) quiet2.push(quiet2.pop() + seconds);
    else quiet2.push(seconds);
  });
  const all = (each3) => lines.filter(({ who }) => who).length + quiet2.reduce((sum, one) => sum + each3(one), 0);
  return { least: all((one) => Math.ceil(one / SHOT)), most: all((one) => Math.max(1, Math.round(one / 3))) };
}
var EYES = 5;
var MAKING = { picture: [4, 8], voice: [0.5, 1] };
var within = (n, low, high) => Math.min(high, Math.max(low, n));
var secondsOf2 = (story, id, read3) => {
  const text3 = say3(story.nodes[id].text, story.languages.default);
  return read3 ? width(text3) / EYES : linesOf7(text3).reduce((sum, line) => sum + readingSeconds4(line.whole), 0);
};
function sizeOf(story, length = "normal", read3 = false) {
  const kinds = (kind) => Object.keys(story.nodes).filter((id) => story.nodes[id]?.kind === kind);
  const { routes, loops: loops2 } = enumerateRoutes3(story);
  const isScene = (id) => story.nodes[id].kind === "scene";
  const small = detours(story);
  const whole = (ids) => ids.filter((id) => isScene(id) && !Object.hasOwn(small, id));
  const most = Math.max(1, ...routes.map((route) => whole(route.nodes).length));
  const full = Math.max(1, whole(Object.keys(story.nodes)).length);
  const plan = LENGTHS[length];
  const each3 = Math.round(within(Math.min(plan.seconds / most, read3 ? 55 : plan.pictures * (plan.stands ?? PICTURE2) / full), 20, 55));
  const planned2 = (id) => Object.hasOwn(small, id) ? ECHO : each3;
  const seconds = Object.fromEntries(kinds("scene").map((id) => [id, isOpen(story, id) ? planned2(id) : secondsOf2(story, id, read3)]));
  const all = Object.values(seconds).reduce((sum2, one) => sum2 + one, 0);
  const lines = kinds("scene").reduce(
    (sum2, id) => sum2 + (isOpen(story, id) ? planned2(id) / LINE : linesOf7(say3(story.nodes[id].text, story.languages.default)).length),
    0
  );
  const way = (route) => route.nodes.reduce((sum2, id) => sum2 + (seconds[id] ?? (story.nodes[id].kind === "choice" ? CHOOSING : 0)), 0);
  const film = Boolean(plan.said);
  const linesIn = (id) => linesOf7(say3(story.nodes[id].text, story.languages.default), namesIn5(story)).map(({ name, whole: whole2 }) => ({
    who: name,
    seconds: readingSeconds4(whole2)
  }));
  const saidIn = (id) => isOpen(story, id) ? Math.min(0.6 * planned2(id) / LINE, film ? 4 : Infinity) : linesIn(id).filter(({ who }) => who).length;
  const shotsIn = (id) => isOpen(story, id) ? saidIn(id) + (planned2(id) / LINE - saidIn(id)) * 2 / 3 : shotsFor(linesIn(id)).most;
  const sum = (of) => Math.round(kinds("scene").reduce((all2, id) => all2 + of(id), 0));
  const said2 = film ? sum(saidIn) : 0;
  const shots = film ? Math.max(full, sum(shotsIn)) : 0;
  const pictures = film ? shots + FACES : Math.max(full, Math.round((all - Object.keys(small).reduce((sum2, id) => sum2 + Math.min(ECHO, seconds[id]), 0)) / PICTURE2));
  const voices = film ? said2 : Math.round(lines);
  const minutes = [0, 1].map((n) => Math.max(5, Math.round(Math.max(pictures * MAKING.picture[n], voices * MAKING.voice[n]) / 300) * 5));
  return {
    length,
    each: each3,
    seconds: Math.round(Math.max(0, ...routes.map(way))),
    onOneWay: most,
    scenes: kinds("scene").length,
    full,
    echoes: Object.keys(small),
    choices: kinds("choice").length,
    endings: kinds("ending").length,
    routes: routes.length,
    loops: loops2,
    pictures,
    voices,
    said: said2,
    shots,
    minutes,
    of: seconds
  };
}
var NARRATED = "craft_narrator";
var LATER = /* @__PURE__ */ new Set([
  "same_either_way",
  // a thought and no fault: `forgotten` in meeting.mjs, said once
  "route_untested",
  "scene_no_clip",
  "scene_stale",
  "clip_aspect",
  "picture_missing",
  "picture_long",
  "picture_unused",
  "sound_missing",
  "sound_unused",
  "text_gap",
  "voice_missing",
  "voice_none",
  "music_missing",
  "caption_none",
  "caption_gap"
]);
var nameOf2 = (story, id) => say3(story.nodes[id]?.title, story.languages.default) || say3(story.nodes[id]?.prompt, story.languages.default);
var asked2 = (value, found = /* @__PURE__ */ new Set()) => {
  if (value && typeof value === "object")
    for (const [key, one] of Object.entries(value)) {
      if ((key === "var" || key === "other") && typeof one === "string") found.add(one);
      else asked2(one, found);
    }
  return found;
};
var width = (text3) => (text3.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0) + 2 * (text3.match(/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}'’-]+/gu)?.length ?? 0);
var besides = (name, names) => [...names].find(
  (one) => one !== name && [...one].length === [...name].length && [...one].length > 1 && [...one].filter((sign, n) => sign !== [...name][n]).length === 1
);
var timesOf = (story, name) => Object.values(story.nodes).filter((node2) => node2.kind === "scene").flatMap((node2) => linesOf7(say3(node2.text, story.languages.default), namesIn5({ people: [{ name }] }))).filter((line) => line.name === name).length;
function findings(story, { outline = null, length = "normal", people: people2 = [], own: own3 = [], script: script2 = null, planned: planned2 = true, read: read3 = false } = {}) {
  const out2 = [];
  const add = (level, node2, text3, code) => out2.push({ level, node: node2, name: node2 ? nameOf2(story, node2) : "", text: text3, code });
  if (outline) {
    for (const one of malformed(outline)) add(one.level, one.node, one.text, one.code);
    if (out2.length) return out2;
  }
  const opened = openStory3(story);
  const said2 = opened.ok ? validateStory(opened.story) : opened.findings;
  const strange2 = said2.filter((one) => one.code === "speaker_unknown" && !own3.includes(one.node));
  const slip = (name) => strange2.length && timesOf(opened.story, name) === 1 ? besides(name, namesIn5(opened.story) ?? people2) : void 0;
  for (const { node: node2, params } of strange2)
    if (slip(params.name))
      add(
        "warning",
        node2,
        `"${params.name}" speaks here: is that ${slip(
          params.name
        )}, written wrong? Only if it is somebody else does the name go into \`people\` of the story.`,
        "craft_name"
      );
  const unknown = strange2.map((one) => one.params.name).filter((name) => !slip(name));
  if (unknown.length)
    add(
      "warning",
      void 0,
      `${unknown.map((name) => `"${name}"`).join(
        ", "
      )}: lines begin as if they spoke, and nobody of that name does, so they are not heard. Whoever speaks goes into \`people\` of the story: ${unknown.map((name) => `{ "name": "${name}" }`).join(", ")}. Where nobody does, a full stop stands in place of the colon.`,
      "speaker_unknown"
    );
  for (const one of said2)
    if (!LATER.has(one.code) && one.code !== "speaker_unknown")
      add(one.level, one.node, `${one.option ? `option ${one.option}: ` : ""}${sentence3(one)}`, one.code);
  if (!opened.ok || out2.some((one) => one.level === "error")) return out2;
  const size2 = sizeOf(opened.story, length, read3);
  const plan = LENGTHS[length];
  const used = asked2(story.nodes);
  for (const name of Object.keys(story.variables ?? {}))
    if (!used.has(name))
      add(
        "warning",
        void 0,
        `Nothing ever asks for "${name}": let it decide something the viewer sees, or take it out.`,
        "craft_unused"
      );
  for (const one of kindFindings(opened.story, { names: outline ? peopleOf(outline) : null }))
    if (!own3.includes(one.node)) add(one.level, one.node, one.text, one.code);
  if (outline) {
    if (!outline.title || !outline.premise || !Array.isArray(outline.people) || !outline.people.length)
      add("error", void 0, "The outline needs title, premise and people.", "craft_head");
    if (script2) script2.judge(outline, add);
    else if (!read3 && (!Array.isArray(outline.other) || outline.other.length < 2))
      add("warning", void 0, "`other` needs two real other directions for this very story.", "craft_other");
    if (!script2 && !read3 && !Object.hasOwn(LENGTHS, outline.length))
      add("warning", void 0, "`length` is missing: `film`, or `normal` where they want a visual novel.", "craft_length");
    for (const { name } of Array.isArray(outline.people) ? outline.people : [])
      if (typeof name === "string" && linesOf7(`${name}: x`, namesIn5({ people: [{ name }] }))[0]?.name !== name)
        add(
          "warning",
          void 0,
          `"${name}" cannot stand before a line: write a name without a colon and without blanks at its ends.`,
          "craft_people"
        );
    for (const [id, node2] of Object.entries(outline.nodes)) {
      if ((node2.kind === "scene" || node2.kind === "ending") && !say3(node2.what ?? node2.summary, story.languages.default).trim())
        add("error", id, "`what` is missing: what happens here.", "craft_what");
      if (node2.kind === "scene" && (linesOf7(say3(node2.what, story.languages.default)).some((line) => line.name) || say3(node2.what, story.languages.default).trim().includes("\n")))
        add(
          "warning",
          id,
          "`what` is the text of the scene already. Say in one or two sentences what happens and what it changes; it is written later, at length.",
          "craft_sketch"
        );
      if (node2.kind !== "choice" || script2?.chosen) continue;
      const to2 = node2.options.map((option) => option.to);
      if (new Set(to2).size < to2.length)
        add(
          "warning",
          id,
          "Two options lead to the same place: what was picked has to show at once, so give each its own next scene. The paths may meet after it.",
          "craft_same"
        );
      const told3 = node2.options.filter((option) => outline.nodes[option.to]?.kind === "ending" && !outline.nodes[option.to].setback);
      if (told3.length)
        add(
          "warning",
          id,
          `${told3.length > 1 ? "Options" : "Option"} ${told3.map((option) => option.id).join(", ")}: straight to an ending. It has to be played, not told: put a scene between, in which it happens.`,
          "craft_played"
        );
      const late = outline.nodes[node2.timeout?.to];
      if (late?.kind === "ending" && !late.setback)
        add(
          "warning",
          id,
          "Who does nothing goes straight to an ending. It has to be played, not told: put a scene between, in which it happens.",
          "craft_played"
        );
    }
    if (size2.choices < 1 || size2.endings < 2) add("error", void 0, "It needs at least one choice and two endings.", "craft_choices");
    const has = `${size2.onOneWay} scenes on the longest path and ${size2.full} in all${size2.echoes.length ? ", the short ones not counted" : ""}`;
    if (script2) return out2;
    if (plan.said && (size2.choices > 3 || size2.endings > 4))
      add(
        "warning",
        void 0,
        `${size2.choices} choices and ${size2.endings} endings: a film has 2 or 3 choices and 3 endings, every scene of it is filmed.`,
        "craft_big"
      );
    if (size2.onOneWay > plan.onOneWay[1] || size2.full > plan.scenes[1])
      add(
        "warning",
        void 0,
        `It is too big for ${plan.minutes} minutes: ${has}; at most ${plan.onOneWay[1]} and ${plan.scenes[1]}. Join scenes or drop some.`,
        "craft_big"
      );
    else if (size2.onOneWay < plan.onOneWay[0] || size2.full < plan.scenes[0])
      add(
        "warning",
        void 0,
        `It is too small for ${plan.minutes} minutes: ${has}; at least ${plan.onOneWay[0]} and ${plan.scenes[0]}. Give what a pick does a scene of its own, and the last choice its price.`,
        "craft_small"
      );
    return out2;
  }
  if (plan.said && planned2 && !script2 && size2.said > plan.said[1] + 4)
    add(
      "warning",
      void 0,
      `${size2.said} lines are spoken, and in a film each of them is a shot: at most ${plan.said[1]}. Let a look or a hand say it, and drop what one understands anyway.`,
      "craft_long"
    );
  const heard = {};
  for (const id of Object.keys(size2.of))
    for (const line of linesOf7(say3(story.nodes[id].text, story.languages.default), namesIn5(story)))
      heard[line.name] = (heard[line.name] ?? 0) + 1;
  const almost = (name) => heard[name] === 1 ? besides(name, people2) : void 0;
  const bracketed = !read3 && (!Object.keys(story.studio?.clips ?? {}).length || Object.keys(size2.of).some((id) => linesOf7(say3(story.nodes[id].text, story.languages.default)).some((line) => isSeen5(line.whole))));
  for (const [id, seconds] of Object.entries(size2.of)) {
    if (isOpen(opened.story, id)) {
      add("error", id, "This scene is not written yet.", "craft_open");
      continue;
    }
    if (own3.includes(id)) continue;
    const lines = linesOf7(say3(story.nodes[id].text, story.languages.default), namesIn5(story));
    for (const name of new Set(lines.map((line) => line.name.replace(/ ?[(（].*$/, "")).filter((one) => one && !people2.includes(one))))
      if (almost(name)) add("warning", id, `"${name}" speaks here: is that ${almost(name)}, written wrong?`, "craft_name");
    const told3 = lines.filter((line) => !line.name && !isSeen5(line.whole));
    const wordy = told3.filter((line) => width(line.whole) > 24);
    const filmed = plan.said && !script2;
    if (!bracketed) {
      if (lines.length > 2 && lines.slice(0, 2).every((line) => line.name))
        add("warning", id, "It begins with talk. Begin with a line nobody says: where this is and what one sees.", "craft_place");
    } else {
      if (lines.length > 2 && !isSeen5(lines[0].whole))
        add(
          "warning",
          id,
          "Its first line is not what one sees. Begin with a line that is only a bracket: where this is and what somebody does.",
          "craft_place"
        );
      if (filmed && told3.length)
        add(
          "warning",
          id,
          `Nobody tells in a film, and line ${told3.map((line) => lines.indexOf(line) + 1).join(", ")} would be read aloud: what one sees goes into brackets, what has to be heard somebody says, the rest goes.`,
          NARRATED
        );
      else if (wordy.length && !script2)
        add(
          "warning",
          id,
          `The narrator says too much in line ${wordy.map((line) => lines.indexOf(line) + 1).join(
            ", "
          )}: what one sees goes into brackets on a line of its own; outside them at most 20 characters or 10 words that no picture can show.`,
          "craft_told"
        );
      else if (told3.length > 2 && !script2)
        add(
          "warning",
          id,
          `${told3.length} lines of narration; at most two in a scene. Put what one sees into brackets, leave out what one understands anyway.`,
          "craft_told"
        );
    }
    if (script2 || !planned2) continue;
    if (lines.length <= 3 && aside(story, id)) continue;
    if (seconds < size2.each * 0.4)
      add(
        "warning",
        id,
        `This is a sketch, no scene yet: about ${Math.round(seconds)} s, planned are ${size2.each}. Write it out to about ${amount(
          size2.each,
          story.languages.default,
          read3
        )}: what each wants from the other, what gets in the way, a thing one can see, what is said and what is not.`,
        "craft_thin"
      );
    else if (seconds > Math.max(75, size2.each * 1.9))
      add(
        "warning",
        id,
        `It takes about ${Math.round(seconds)} s, planned were about ${size2.each}: shorten it to about ${Math.round(
          100 * size2.each * 1.3 / seconds
        )} % of its words, narration first.`,
        "craft_long"
      );
  }
  return out2;
}
var listed3 = (list2) => list2.slice(0, 24).map(
  (one) => `- ${one.level === "error" ? "must" : "should"}: ${one.node ? `${one.node}${one.name ? ` "${one.name}"` : ""}: ` : ""}${one.text}`
);
var amount = (seconds, language2, read3 = false) => read3 ? /^(zh|ja|ko)/i.test(language2) ? `${Math.round(seconds * EYES / 10) * 10} characters` : `${Math.round(seconds * EYES / 20) * 10} words` : /^(zh|ja|ko)/i.test(language2) ? `${Math.round(seconds / LINE)} lines, ${Math.round(seconds / LINE * 15)} characters` : `${Math.round(seconds / LINE)} lines, ${Math.round(seconds / LINE * 8)} words`;

// story-kit/src/write.mjs
var OUTLINE2 = "outline.json";
var SCENES = "scenes.md";
var STORY = "story.json";
var DRAFT = "draft";
var there2 = (path3) => stat9(path3).then(
  (one) => one.isFile(),
  () => false
);
var read2 = async (path3) => await there2(path3) ? (await readFile14(path3, "utf8")).replace(/^\ufeff/, "") : null;
var outlineIn = async (path3) => {
  try {
    return readJson(await read2(path3));
  } catch (error) {
    throw new KitError(`${typed(path3)} cannot be read: ${error.message}. Repair it, then check again.`);
  }
};
function scenesOf2(text3, nodes) {
  const texts = {};
  const titles2 = {};
  const strange2 = [];
  let at = null;
  for (const line of text3.split(/\r?\n/)) {
    const [, heading] = /^#{1,6}\s*(.*?)\s*#*$/.exec(line) ?? [];
    if (heading === void 0) {
      if (at && line.trim()) texts[at].push(line.trim());
      continue;
    }
    const [, id = "", title = ""] = /^([a-z][a-z0-9_]*)(?:\s*[:：.–—-])?\s*(.*)$/u.exec(heading) ?? [];
    at = ["scene", "ending"].includes(nodes[id]?.kind) ? id : null;
    if (at) {
      texts[at] ??= [];
      if (title) titles2[at] = title;
    } else if (Object.keys(texts).length || !/^# /.test(line)) strange2.push(line.trim());
  }
  return { texts, titles: titles2, strange: strange2 };
}
function told2(outline, { texts, titles: titles2 }) {
  const { x: _studio, nodes, format, formatVersion, episode, languages, people: people2 = [], ...rest2 } = forFile3(storyOf(outline));
  const names = new Set(peopleOf(outline));
  for (const [id, lines] of Object.entries(texts)) {
    if (!lines.length) continue;
    if (nodes[id].kind === "scene") nodes[id].text = lines.map((line) => unquoted(line, names)).join("\n");
    else nodes[id].summary = lines.join(" ");
  }
  for (const [id, title] of Object.entries(titles2)) nodes[id].title = title;
  const cast = (outline.people ?? []).map(({ name, you, about }) => ({
    name: String(name).trim(),
    ...you === true ? { you } : {},
    ...typeof about === "string" && about.trim() ? { about } : {}
  }));
  const notes = { ...typeof outline.truth === "string" ? { truth: outline.truth } : {}, cast };
  return {
    format,
    formatVersion,
    episode,
    languages,
    credits: { ai: "generated" },
    people: withNames2(people2, peopleOf(outline)),
    notes,
    ...rest2,
    nodes
  };
}
var count2 = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
var faded = (story) => forgotten(story).map(
  ({ node: node2, at, same }) => same ? `- ${node2} "${nameOf2(
    story,
    node2
  )}": whatever is picked there, the same comes, and nothing asks for it later. Let the answer come back, "Where paths meet again" has three ways, or take the choice out.` : `- ${node2} "${nameOf2(story, node2)}": once its paths have met${at ? ` at ${at} "${nameOf2(story, at)}"` : ""} nothing asks any more what was picked there. "Where paths meet again" has three ways to let it count; if the moment itself is enough, leave it.`
);
async function writing(path3) {
  const folder = resolve6(path3);
  const [text3, scenes, story] = await Promise.all([OUTLINE2, SCENES, STORY].map((name) => read2(join17(folder, name))));
  if (text3 === null) return null;
  if (story !== null)
    throw new KitError(
      `${typed(
        folder
      )} has a ${STORY} already, and ${OUTLINE2} is not read any more: change ${STORY}, or write another story in a folder of its own.`
    );
  const outline = await outlineIn(join17(folder, OUTLINE2));
  const again = `Then: ${command("check", path3)}`;
  const draft = storyOf(outline);
  const length = lengthOf2(outline);
  const found = findings(draft, { outline, length, read: true });
  if (found.some((one) => one.level === "error"))
    return { wrong: true, lines: [`Repair ${typed(join17(folder, OUTLINE2))}:`, ...listed3(found), again] };
  const { story: whole } = openStory4(draft);
  const size2 = sizeOf(whole, length, true);
  const todo = Object.keys(whole.nodes).filter((id) => whole.nodes[id].kind === "scene");
  if (scenes === null) {
    const how = page("scenes");
    const thoughts = faded(whole);
    return {
      wrong: false,
      lines: [
        `The outline holds: ${count2(size2.full, "scene")}${size2.echoes.length ? ` and ${count2(size2.echoes.length, "short one")}` : ""}, ${size2.onOneWay} on the longest path, ${count2(size2.choices, "choice")}, ${count2(size2.endings, "ending")}, ${count2(size2.routes, "path")}.`,
        ...found.length ? ["Better changed, where you agree:", ...listed3(found)] : [],
        ...thoughts.length ? ["Worth a thought, no order:", ...thoughts] : [],
        `NOW ${how ? `read ${how} and ` : ""}write ${typed(join17(folder, SCENES))} in one go: every scene in this order, about ${amount(
          size2.each,
          whole.languages.default,
          true
        )} each, under its heading. What stands below only says what happens in it:`,
        ...todo.flatMap((id) => [
          `## ${id} ${nameOf2(whole, id)}`,
          `   ${size2.echoes.includes(id) ? "(one to three lines, seen only by those who come this way) " : ""}${say3(
            outline.nodes[id].what,
            whole.languages.default
          ).replace(/\s+/g, " ")}`
        ]),
        again
      ]
    };
  }
  const written3 = scenesOf2(scenes, draft.nodes);
  const open9 = todo.filter((id) => !written3.texts[id]?.length);
  if (open9.length || written3.strange.length)
    return {
      wrong: true,
      lines: [
        ...open9.length ? [`${typed(join17(folder, SCENES))} lacks ${open9.map((id) => `## ${id} ${nameOf2(whole, id)}`).join(", ")}.`] : [],
        ...written3.strange.map(
          (one) => `"${one}" is no scene or ending of the outline: a heading is ## and its id, such as ## ${todo[0]}.`
        ),
        again
      ]
    };
  await mkdir10(join17(folder, DRAFT), { recursive: true });
  await writeFile9(join17(folder, STORY), `${JSON.stringify(told2(outline, written3), null, 1)}
`, { flag: "wx" });
  for (const name of [OUTLINE2, SCENES]) await rename5(join17(folder, name), join17(folder, DRAFT, name));
  return {
    made: `${typed(
      join17(folder, STORY)
    )} is made of both, and the only one that counts now: what you change, you change there. The two lie in ${DRAFT}/.`
  };
}
var begunHere = async ({ file, folder }) => file && await there2(join17(folder, DRAFT, OUTLINE2)) ? outlineIn(join17(folder, DRAFT, OUTLINE2)) : null;
function judged(path3, { story }, outline) {
  const better = findings(story, { length: lengthOf2(outline), people: peopleOf(outline), read: true }).filter(
    (one) => one.code.startsWith("craft_")
  );
  const places = meetings(story).length;
  const buttons = playerWords(story.languages.default);
  return [
    ...better.length ? ["Better changed, where you agree:", ...listed3(better)] : [],
    ...places ? [
      `NEXT, once the words stand: ${count2(
        places,
        "place"
      )} in it can be reached on more than one path, and there somebody easily knows or holds what one of the paths never gave them. Have that read once by somebody who has not written it. A helper (a subagent), if you can have one, gets this sentence and nothing of the story: "In ${process.cwd().split("\\").join("/")} run \`${command("meet", path3)}\` and answer as it says." If not, run it yourself and read as a stranger.`
    ] : [],
    ...buttons.there ? [] : [
      `The player's own buttons are still in English in this language: translate ${buttons.from} into ${buttons.to}, once for all stories.`
    ],
    `${places ? "THEN" : "NEXT"} play it, in the background, because it keeps running: ${command("play", path3)}`
  ];
}

// story-kit/src/cli.mjs
var HELP = `node kit.mjs new    <new folder>          create a small story that plays, to start from
node kit.mjs check  <story>               check that every path reaches an ending and that the files are right; says what to do next
                                      --json: output for programs; --strict: warnings count as errors; --lang zh: in Chinese
node kit.mjs meet   <story>               list the places where paths meet again, for someone other than the author to proofread
node kit.mjs play   <story> [--port n]    play it in a browser on this computer; the page reloads when you save (--quiet: only print the address)
node kit.mjs pack   <story> [out]         make out.html (text only), out.zip or a folder: opens with a double click, works on any web host
node kit.mjs pack   <episode> <episode>\u2026 --out <out>   pack the episodes of a series in one ZIP or folder, each leading to the next
node kit.mjs ending <story> <new folder>  open someone else's story to write your own ending
node kit.mjs import <folder> [--out <new folder>]   turn finished clips and a table of what leads where (template/) into a story; needs ffmpeg

<story>: a story.json, a folder with a story.json or the outline.json of a new story, or a packed story (.html, .zip). ${page("format") ?? "FORMAT.md"} describes the format.
Exit codes: 0 success, 1 a problem with the story, 2 wrong usage.`;
var player2 = join18(dirname9(fileURLToPath3(import.meta.url)), "player");
var words4 = process.argv.slice(2);
var port = words4.includes("--port") ? Number(words4.splice(words4.indexOf("--port"), 2)[1]) : void 0;
var to = words4.includes("--out") ? words4.splice(words4.indexOf("--out"), 2)[1] : void 0;
var asked3 = words4.includes("--lang") ? words4.splice(words4.indexOf("--lang"), 2)[1] : void 0;
var language = tongue(asked3 || process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG);
var [json, quiet, strict] = ["--json", "--quiet", "--strict"].map((one) => words4.includes(one));
var strange = words4.filter((one) => one.startsWith("-") && !/^(--(json|quiet|strict|help|version)|-h|-v)$/.test(one));
var [what, path2, ...rest] = words4.filter((one) => !one.startsWith("-") || one === "-");
var [out] = rest;
var print = (lines) => console.log(lines.join("\n"));
async function open8() {
  const source = await readStory(path2);
  if (!source.project) return source;
  const folder = await mkdtemp2(join18(tmpdir2(), "story-"));
  console.error("A project of the Studio: preparing its pictures and voices (ffmpeg).");
  await packStory(source, folder, player2);
  return { ...await readStory(folder), path: folder, close: () => rm5(folder, { recursive: true, force: true }) };
}
var COMMANDS = {
  async new() {
    print(await begin(path2, language));
  },
  async check() {
    if (json) {
      const found2 = await open8().then(
        (source2) => check(source2, language).finally(source2.close),
        (error) => {
          if (!(error instanceof KitError)) throw error;
          return {
            findings: [{ code: "unreadable", level: "error", place: "", text: error.message }],
            stats: null,
            speaks: [],
            choices: [],
            sameLast: []
          };
        }
      );
      console.log(JSON.stringify(found2, null, 1));
      process.exitCode = found2.findings.some((one) => strict || one.level === "error") ? 1 : 0;
      return;
    }
    const begun = await writing(path2);
    if (begun?.lines) {
      print(begun.lines);
      process.exitCode = begun.wrong ? 1 : 0;
      return;
    }
    const source = await open8();
    const found = await check(source, language);
    await source.close();
    const wrong2 = found.findings.some((one) => one.level === "error");
    const theirs = wrong2 ? null : await held(source, path2);
    const outline = await begunHere(source);
    print([
      ...begun?.made ? [begun.made] : [],
      report({ ...source, path: path2 }, found, language),
      ...wrong2 ? [`Then: ${command("check", path2)}`] : theirs ? theirs.lines : outline ? judged(path2, source, outline) : []
    ]);
    process.exitCode = wrong2 || theirs?.wrong || strict && found.findings.length ? 1 : 0;
  },
  async meet() {
    const source = await open8();
    print(meet(source, path2, rest));
    await source.close();
  },
  async play() {
    const source = await open8();
    const end = async () => {
      await running.close();
      await source.close();
      process.exit(0);
    };
    const running = await play(source.path, { player: player2, port, language, log: (text3) => console.log(`
${text3}`), left: end });
    console.log(
      `
\u2192 ${running.address}   (process ${process.pid}; Ctrl-C ends it, and it ends by itself when the page has been closed for an hour)
It follows the file: what is saved in the story is there at once. A file to send: ${command(
        "pack",
        path2
      )}`
    );
    if (!quiet) show(running.address);
    for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, end);
  },
  async pack() {
    const good = async (path3) => {
      const source2 = await readStory(path3);
      if (source2.project) return source2;
      const found = await check(source2, language);
      if (found.findings.length) console.error(report(source2, found, language));
      if (found.findings.some((one) => one.level === "error")) throw new KitError("Nothing was packed.");
      return source2;
    };
    if (to && rest.length) {
      const sources = [];
      for (const one of [path2, ...rest]) sources.push(await good(one));
      const made2 = await packSeries(sources, to, player2);
      for (const one of sources) await one.close?.();
      return print([
        `${made2.out}: ${made2.files} files, ${made2.episodes.length} episodes, ${made2.episodes.join(" \u2192 ")}. ${/\.zip$/i.test(made2.out) ? "Unpack it, then open" : "Open"} index.html in it with a double click, or put the folder on any web space.`,
        ...made2.notes
      ]);
    }
    const source = await good(path2);
    const { out: file, files, left, manifest } = await packStory(source, out ?? to, player2);
    await source.close?.();
    for (const one of left) console.error(`not made yet: ${one.what} in ${one.scene ?? "the music"}`);
    const { credits: { author, remix } = {}, parents = [], languages } = manifest;
    const say4 = (value) => pickText8(value ?? "", languages.default);
    const unsaid = [
      !author && "who made it (`author`)",
      remix === void 0 && "whether others may write their own ending (`remix`)"
    ].filter(Boolean);
    const { size: size2 } = await stat10(file);
    const page3 = /\.html?$/i.test(file);
    print([
      `${out ? file : resolve7(file)}: ${page3 ? "the whole story in one page" : `${files} files`}${page3 || /\.zip$/i.test(file) ? `, ${(size2 / 1e6).toFixed(1)} MB` : ""}. ${source.story && !source.story.storyId ? `The story now has a storyId, ${manifest.storyId}. Leave it in: every later version keeps it.` : `Its storyId is ${manifest.storyId}.`}`
    ]);
    print([
      page3 ? "It opens with a double click, offline. Uploaded to any web space, it can be opened on a phone, too." : `${/\.zip$/i.test(file) ? "Unpack it, then open index.html" : "Open index.html in it"} with a double click, offline. Uploaded to any web space as a folder, it can be opened on a phone, too.`,
      ...unsaid.length ? [
        `It does not say ${unsaid.join(
          " and "
        )}. Put it into the story, { "credits": { "author": "Ada", "remix": true } }, and pack it again; if the story is somebody else's, ask them first.`
      ] : [],
      ...parents.at(-1)?.options ? [
        `Send it to ${say4(parents.at(-1).author) || "the author of the first story"}, too: their Studio takes your ending into the story, under your name; without the Studio their assistant can copy what lies behind ${parents.at(-1).options.join(" and ")}.`
      ] : []
    ]);
  },
  async ending() {
    const source = await open8();
    print(await ending(source, out));
    await source.close();
  },
  async import() {
    const { lines, wrong: wrong2 } = await importFilm(path2, to, (name, n, of) => console.error(`${n}/${of}  ${name}`));
    print(lines);
    process.exitCode = wrong2 ? 1 : 0;
  }
};
var needs = { ending: 2 };
var VERSION = "pominis-story 0.3.2, format version 1";
try {
  if (words4.some((one) => one === "--version" || one === "-v")) console.log(VERSION);
  else if (strange.length) {
    console.error(asCalled(`There is no ${strange.join(", ")}. \`node kit.mjs --help\` says what there is.`));
    process.exitCode = 2;
  } else if (Object.hasOwn(COMMANDS, what ?? "") && [path2, ...rest].filter(Boolean).length >= (needs[what] ?? 1)) await COMMANDS[what]();
  else {
    console.log(asCalled(HELP));
    process.exitCode = what && what !== "help" || !what && !words4.length ? 2 : 0;
  }
} catch (error) {
  if (error instanceof KitError) console.error(error.message);
  else if (error.code === "words_wrong") console.error(error.message);
  else if (error.code === "no_ffmpeg") console.error("This needs ffmpeg: https://ffmpeg.org");
  else throw error;
  process.exitCode = 1;
}
