// The whole short as one OpenFilm page: window.film = short(). One three.js world posed per frame from the story
// timeline (story.js): world.update(id, f) is a pure function of the shot and the frame, so the same t always draws
// the same picture.
//
// Why one page and not one page per shot: OpenFilm opens every page clip of a film at once to export or check it,
// and each shot page would hold its own copy of the whole town and its own WebGL context (Chrome keeps ~16 per tab,
// and a page's memory is capped). One page keeps one world and one context; cuts, crossfades (story.js XFADE) and the
// white flash (FLASH_AT) are drawn here, exactly as the Remotion original drew them.
//
// Crossfade: the outgoing shot is drawn, copied to a 2D canvas underneath, then the incoming shot is drawn on the
// WebGL canvas above it at the fade's opacity (the original stacked two canvases the same way).
// Post chain: ink (own pass) -> lens blur pre -> lens blur main -> [bloom + NEUTRAL tone map + grade] -> [grain, off],
// MSAA 4, half-float buffers. Pixel-sized parameters scale with output height / 1920, so any export size matches.
import * as THREE from "three";
import { EffectComposer, RenderPass, EffectPass, Effect, EffectAttribute, BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { World, loadKit } from "./world.js";
import { InkPass, noInkFallback } from "./ink.js";
import { LensBlur, GrainEffect } from "./lensblur.js";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade.js";
import { SHOTS, FPS, TOTAL, FLASH_AT, layersAt, dofAt } from "./story.js";

/** Bloom for emissive sources only. Its MIP chain always starts at 1920 px tall, whatever the output size. */
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w, h) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const isConvolution = (e) => (e.getAttributes() & EffectAttribute.CONVOLUTION) === EffectAttribute.CONVOLUTION;
/** effects merged into EffectPasses as @react-three/postprocessing does (one convolution per pass) */
const passesOf = (camera, list) => {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!(c instanceof Effect)) { out.push(c); continue; }
    const fx = [c];
    if (!isConvolution(c)) while (list[i + 1] instanceof Effect && !isConvolution(list[i + 1])) fx.push(list[++i]);
    out.push(new EffectPass(camera, ...fx));
  }
  return out;
};

/** URL switches for test looks only: short.html?ink=0&lens=0&grain=1 */
const toggles = () => {
  const q = new URLSearchParams(location.search), on = (k, d) => (q.has(k) ? q.get(k) !== "0" : d);
  return { ink: on("ink", true), lens: on("lens", true), pre: on("pre", true), bloom: on("bloom", true), grade: on("grade", true), grain: on("grain", false) };
};

const FLASH = [1, 0.75, 0.45, 0.2];

export function short() {
  const W = window.innerWidth || 1080, H = window.innerHeight || 1920;
  const fill = "position:absolute;left:0;top:0;width:100%;height:100%;display:block";
  document.body.style.cssText = "margin:0;overflow:hidden;background:#cfe3f2";
  const under = document.createElement("canvas"); // the outgoing shot during a crossfade
  under.style.cssText = fill + ";visibility:hidden";
  const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.max(1, window.devicePixelRatio || 1));
  renderer.setSize(W, H, false);
  renderer.domElement.style.cssText = fill;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor("#cfe3f2", 1);
  const flash = document.createElement("div");
  flash.style.cssText = fill + ";background:#fff;opacity:0";
  document.body.append(under, renderer.domElement, flash);
  const gl = renderer.getContext();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, W / H, 0.2, 1500);
  const on = toggles();
  const fwd = new THREE.Vector3(), fpt = new THREE.Vector3(), target = new THREE.Vector3(), px = new Uint8Array(4);
  let world, fx, composer;

  const ready = loadKit().then((kit) => {
    world = new World(kit);
    scene.add(world.root);
    fx = {
      ink: new InkPass(scene, camera),
      lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
      bloom: makeBloom(),
      tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
      grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
      grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }),
    };
    composer = new EffectComposer(renderer, { multisampling: 4, frameBufferType: THREE.HalfFloatType });
    composer.addPass(new RenderPass(scene, camera));
    const chain = [on.ink && fx.ink, on.lens && on.pre && fx.lens.pre, on.lens && fx.lens.main, on.bloom && fx.bloom, fx.tone, on.grade && fx.grade, on.grain && fx.grain].filter(Boolean);
    for (const p of passesOf(camera, chain)) composer.addPass(p);
    composer.setSize(W, H, false);
    under.width = renderer.domElement.width; under.height = renderer.domElement.height;
  });

  /** draw shot `id` at story frame f on the WebGL canvas */
  const draw = (id, f) => {
    target.copy(world.update(id, f, camera, scene));
    noInkFallback(world.root);
    // thin-lens focus: distance along the view axis to the shot's focus point (default: the camera's look target)
    const d = dofAt(f);
    camera.getWorldDirection(fwd);
    if (d.focus) fpt.set(...d.focus(f)); else fpt.copy(target);
    fx.lens.focus = Math.max(0.3, fpt.sub(camera.position).dot(fwd));
    fx.lens.cInf = d.cInf;
    gradeFor(fx.grade, SHOTS[id - 1].light);
    fx.grain.seed = f;
    composer.render(1 / FPS);
  };

  return {
    duration: TOTAL / FPS,
    ready,
    frame(t) {
      const f = Math.min(TOTAL - 1, Math.max(0, Math.round(t * FPS)));
      const layers = layersAt(f);
      if (layers.length > 1) {
        draw(layers[0].id, f);
        under.getContext("2d").drawImage(renderer.domElement, 0, 0);
        under.style.visibility = "visible";
      } else under.style.visibility = "hidden";
      const top = layers[layers.length - 1];
      draw(top.id, f);
      renderer.domElement.style.opacity = String(layers.length > 1 ? top.alpha : 1);
      flash.style.opacity = String(FLASH_AT != null && f >= FLASH_AT && f < FLASH_AT + FLASH.length ? FLASH[f - FLASH_AT] : 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // wait for the GPU before the picture is taken
    },
  };
}
