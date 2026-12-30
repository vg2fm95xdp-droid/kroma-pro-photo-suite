import { FILTER_PRESETS, createDefaultRecipe } from '../data/presets';
import type {
  EditRecipe,
  ExifMetadata,
  HSLChannelKey,
  HistogramData,
  PixelBuffer,
} from '../types/studio';
import {
  HSL_BAND_CENTERS,
  angularWeight,
  buildToneCurveLUT,
  clamp,
  hslToRgb,
  kelvinToRgbMultipliers,
  rgbToHsl,
} from './colorMath';

/**
 * Deterministic hash noise in [-1, 1] so film grain is repeatable per pixel
 * and animates smoothly when seeded per frame.
 */
function hashNoise(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return (((n ^ (n >>> 16)) >>> 0) / 2147483647.5) - 1;
}

/**
 * Merges the selected Filter preset (blended by filter.intensity 0..100)
 * underneath the user's explicit EditRecipe adjustments.
 */
export function resolveEffectiveRecipe(recipe: EditRecipe): EditRecipe {
  const preset = FILTER_PRESETS.find((p) => p.id === recipe.filter.id);
  const w = clamp(recipe.filter.intensity, 0, 100) / 100;
  if (!preset || w <= 0.001) return recipe;

  const base = createDefaultRecipe();
  const pr = preset.recipe;
  const lerpNum = (a: number, b: number, t: number) => a + (b - a) * t;

  const develop = { ...recipe.develop };
  if (pr.develop) {
    (Object.keys(pr.develop) as Array<keyof typeof develop>).forEach((k) => {
      const pv = pr.develop?.[k];
      if (typeof pv === 'number') {
        develop[k] = develop[k] + pv * w;
      }
    });
  }

  const lightRoom = { ...recipe.lightRoom };
  if (pr.lightRoom) {
    if (typeof pr.lightRoom.kelvin === 'number' && Math.abs(recipe.lightRoom.kelvin - base.lightRoom.kelvin) < 1) {
      lightRoom.kelvin = lerpNum(base.lightRoom.kelvin, pr.lightRoom.kelvin, w);
    } else if (typeof pr.lightRoom.kelvin === 'number') {
      lightRoom.kelvin = clamp(recipe.lightRoom.kelvin + (pr.lightRoom.kelvin - 5500) * w, 2000, 10000);
    }
    if (typeof pr.lightRoom.tint === 'number') lightRoom.tint = clamp(lightRoom.tint + pr.lightRoom.tint * w, -100, 100);
    if (typeof pr.lightRoom.splitBalance === 'number') lightRoom.splitBalance = clamp(lightRoom.splitBalance + pr.lightRoom.splitBalance * w, -100, 100);

    if (pr.lightRoom.splitHighlightsSat && recipe.lightRoom.splitHighlightsSat === 0) {
      lightRoom.splitHighlightsHue = pr.lightRoom.splitHighlightsHue ?? lightRoom.splitHighlightsHue;
      lightRoom.splitHighlightsSat = pr.lightRoom.splitHighlightsSat * w;
    }
    if (pr.lightRoom.splitMidtonesSat && recipe.lightRoom.splitMidtonesSat === 0) {
      lightRoom.splitMidtonesHue = pr.lightRoom.splitMidtonesHue ?? lightRoom.splitMidtonesHue;
      lightRoom.splitMidtonesSat = pr.lightRoom.splitMidtonesSat * w;
    }
    if (pr.lightRoom.splitShadowsSat && recipe.lightRoom.splitShadowsSat === 0) {
      lightRoom.splitShadowsHue = pr.lightRoom.splitShadowsHue ?? lightRoom.splitShadowsHue;
      lightRoom.splitShadowsSat = pr.lightRoom.splitShadowsSat * w;
    }
    if (pr.lightRoom.relightPreset && pr.lightRoom.relightPreset !== 'none' && recipe.lightRoom.relightPreset === 'none') {
      lightRoom.relightPreset = pr.lightRoom.relightPreset;
      lightRoom.relightIntensity = (pr.lightRoom.relightIntensity ?? 0) * w;
      lightRoom.relightWarmth = pr.lightRoom.relightWarmth ?? lightRoom.relightWarmth;
      lightRoom.relightX = pr.lightRoom.relightX ?? lightRoom.relightX;
      lightRoom.relightY = pr.lightRoom.relightY ?? lightRoom.relightY;
    }
    if (pr.lightRoom.lightLeakPreset && pr.lightRoom.lightLeakPreset !== 'none' && recipe.lightRoom.lightLeakPreset === 'none') {
      lightRoom.lightLeakPreset = pr.lightRoom.lightLeakPreset;
      lightRoom.lightLeakIntensity = (pr.lightRoom.lightLeakIntensity ?? 0) * w;
    }
  }

  const hsl = {
    red: { ...recipe.hsl.red },
    orange: { ...recipe.hsl.orange },
    yellow: { ...recipe.hsl.yellow },
    green: { ...recipe.hsl.green },
    aqua: { ...recipe.hsl.aqua },
    blue: { ...recipe.hsl.blue },
    purple: { ...recipe.hsl.purple },
    magenta: { ...recipe.hsl.magenta },
  };
  if (pr.hsl) {
    (Object.keys(pr.hsl) as HSLChannelKey[]).forEach((k) => {
      const ch = pr.hsl?.[k];
      if (!ch) return;
      hsl[k].h = clamp(hsl[k].h + ch.h * w, -100, 100);
      hsl[k].s = clamp(hsl[k].s + ch.s * w, -100, 100);
      hsl[k].l = clamp(hsl[k].l + ch.l * w, -100, 100);
    });
  }

  const textures = { ...recipe.textures };
  if (pr.textures) {
    if (typeof pr.textures.grainAmount === 'number') {
      textures.grainAmount = clamp(Math.max(textures.grainAmount, pr.textures.grainAmount * w), 0, 100);
    }
    if (typeof pr.textures.grainSize === 'number' && recipe.textures.grainAmount === 0) {
      textures.grainSize = pr.textures.grainSize;
    }
    if (pr.textures.surfacePreset && pr.textures.surfacePreset !== 'none' && recipe.textures.surfacePreset === 'none') {
      textures.surfacePreset = pr.textures.surfacePreset;
      textures.surfaceOpacity = (pr.textures.surfaceOpacity ?? 0) * w;
      textures.surfaceBlend = pr.textures.surfaceBlend ?? textures.surfaceBlend;
    }
  }

  const curves = {
    rgb:
      pr.curves?.rgb &&
      recipe.curves.rgb.length === 2 &&
      recipe.curves.rgb[0].y === 0 &&
      recipe.curves.rgb[1].y === 255
        ? pr.curves.rgb.map((p) => ({ x: p.x, y: p.x + (p.y - p.x) * w }))
        : recipe.curves.rgb,
    r: recipe.curves.r,
    g: recipe.curves.g,
    b: recipe.curves.b,
  };

  return {
    ...recipe,
    develop,
    curves,
    hsl,
    lightRoom,
    textures,
  };
}

/** Fast separable box blur (2 passes approximates Gaussian) on single float channel. */
function boxBlurFloat(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(1, Math.min(24, Math.round(radius)));
  const temp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const win = r * 2 + 1;

  for (let pass = 0; pass < 2; pass++) {
    const input = pass === 0 ? src : dst;
    // Horizontal
    for (let y = 0; y < height; y++) {
      const row = y * width;
      let sum = input[row] * (r + 1);
      for (let x = 1; x <= r; x++) sum += input[row + Math.min(x, width - 1)];
      for (let x = 0; x < width; x++) {
        temp[row + x] = sum / win;
        const removeIdx = Math.max(0, x - r);
        const addIdx = Math.min(width - 1, x + r + 1);
        sum += input[row + addIdx] - input[row + removeIdx];
      }
    }
    // Vertical
    for (let x = 0; x < width; x++) {
      let sum = temp[x] * (r + 1);
      for (let y = 1; y <= r; y++) sum += temp[Math.min(y, height - 1) * width + x];
      for (let y = 0; y < height; y++) {
        dst[y * width + x] = sum / win;
        const removeY = Math.max(0, y - r);
        const addY = Math.min(height - 1, y + r + 1);
        sum += temp[addY * width + x] - temp[removeY * width + x];
      }
    }
  }
  return dst;
}

/** Fast separable box blur over interleaved RGBA Uint8ClampedArray. */
function blurRGBA(src: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  const r = Math.max(1, Math.min(18, Math.round(radius)));
  const temp = new Float32Array(width * height * 3);
  const dst = new Uint8ClampedArray(src.length);
  const win = r * 2 + 1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sr = src[row * 4] * (r + 1);
    let sg = src[row * 4 + 1] * (r + 1);
    let sb = src[row * 4 + 2] * (r + 1);
    for (let x = 1; x <= r; x++) {
      const idx = (row + Math.min(x, width - 1)) * 4;
      sr += src[idx];
      sg += src[idx + 1];
      sb += src[idx + 2];
    }
    for (let x = 0; x < width; x++) {
      const out = (row + x) * 3;
      temp[out] = sr / win;
      temp[out + 1] = sg / win;
      temp[out + 2] = sb / win;
      const rem = (row + Math.max(0, x - r)) * 4;
      const add = (row + Math.min(width - 1, x + r + 1)) * 4;
      sr += src[add] - src[rem];
      sg += src[add + 1] - src[rem + 1];
      sb += src[add + 2] - src[rem + 2];
    }
  }

  for (let x = 0; x < width; x++) {
    let sr = temp[x * 3] * (r + 1);
    let sg = temp[x * 3 + 1] * (r + 1);
    let sb = temp[x * 3 + 2] * (r + 1);
    for (let y = 1; y <= r; y++) {
      const idx = (Math.min(y, height - 1) * width + x) * 3;
      sr += temp[idx];
      sg += temp[idx + 1];
      sb += temp[idx + 2];
    }
    for (let y = 0; y < height; y++) {
      const out = (y * width + x) * 4;
      dst[out] = sr / win;
      dst[out + 1] = sg / win;
      dst[out + 2] = sb / win;
      dst[out + 3] = src[out + 3];
      const rem = (Math.max(0, y - r) * width + x) * 3;
      const add = (Math.min(height - 1, y + r + 1) * width + x) * 3;
      sr += temp[add] - temp[rem];
      sg += temp[add + 1] - temp[rem + 1];
      sb += temp[add + 2] - temp[rem + 2];
    }
  }
  return dst;
}

/** Fast edge-preserving bilateral-lite smoothing for anime cel & watercolor regions. */
function edgeAwareSmooth(src: Uint8ClampedArray, width: number, height: number, radius: number, threshold: number): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(src.length);
  const r = Math.max(1, Math.min(3, radius));
  const invT = 1 / Math.max(8, threshold);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ci = (y * width + x) * 4;
      const cr = src[ci];
      const cg = src[ci + 1];
      const cb = src[ci + 2];
      let sr = cr;
      let sg = cg;
      let sb = cb;
      let sw = 1;

      for (let dy = -r; dy <= r; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -r; dx <= r; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const ni = (ny * width + nx) * 4;
          const dr = src[ni] - cr;
          const dg = src[ni + 1] - cg;
          const db = src[ni + 2] - cb;
          const dist = Math.abs(dr) + Math.abs(dg) + Math.abs(db);
          const w = dist < threshold ? 1 - dist * invT * 0.6 : Math.max(0, 0.12 - dist * 0.0008);
          if (w > 0) {
            sr += src[ni] * w;
            sg += src[ni + 1] * w;
            sb += src[ni + 2] * w;
            sw += w;
          }
        }
      }

      dst[ci] = sr / sw;
      dst[ci + 1] = sg / sw;
      dst[ci + 2] = sb / sw;
      dst[ci + 3] = src[ci + 3];
    }
  }
  return dst;
}

function blendValue(base: number, blend: number, mode: EditRecipe['textures']['surfaceBlend']): number {
  const b = base / 255;
  const f = blend / 255;
  let out = b;
  if (mode === 'screen') out = 1 - (1 - b) * (1 - f);
  else if (mode === 'multiply') out = b * f;
  else if (mode === 'soft-light') out = f < 0.5 ? b - (1 - 2 * f) * b * (1 - b) : b + (2 * f - 1) * (Math.sqrt(b) - b);
  else out = b < 0.5 ? 2 * b * f : 1 - 2 * (1 - b) * (1 - f);
  return out * 255;
}

function applyArtShader(data: Uint8ClampedArray, width: number, height: number, art: EditRecipe['art'], seed: number): void {
  if (art.mode === 'none' || art.intensity <= 0.5) return;

  const strength = clamp(art.intensity / 100, 0, 1);
  const original = new Uint8ClampedArray(data);
  const count = width * height;
  const luma = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = i * 4;
    luma[i] = 0.2126 * original[p] + 0.7152 * original[p + 1] + 0.0722 * original[p + 2];
  }

  const edgeStrength = new Float32Array(count);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const gx =
        -luma[idx - width - 1] + luma[idx - width + 1] +
        -2 * luma[idx - 1] + 2 * luma[idx + 1] +
        -luma[idx + width - 1] + luma[idx + width + 1];
      const gy =
        -luma[idx - width - 1] - 2 * luma[idx - width] - luma[idx - width + 1] +
        luma[idx + width - 1] + 2 * luma[idx + width] + luma[idx + width + 1];
      edgeStrength[idx] = Math.min(255, Math.hypot(gx, gy) * 0.65);
    }
  }

  const paperAmt = art.paperGrain / 100;
  const detailRadius = clamp(2 + (art.strokeDetail / 100) * 14, 2, 16);
  const inkThresh = 140 - (art.inkOutline / 100) * 110;
  const levels = clamp(Math.round(art.colorLevels), 2, 12);

  if (art.mode === 'pencil' || art.mode === 'charcoal' || art.mode === 'color-pencil') {
    const inverted = new Float32Array(count);
    for (let i = 0; i < count; i++) inverted[i] = 255 - luma[i];
    const blurred = boxBlurFloat(inverted, width, height, detailRadius);
    const wash = art.colorWash / 100;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const p = i * 4;
        const denom = Math.max(1, 255 - blurred[i]);
        let dodge = Math.min(255, (luma[i] * 256) / denom);

        // Directional graphite hatching texture
        const hatchA = Math.sin((x + y * 0.72) * 1.15) * 0.5 + 0.5;
        const hatchB = Math.sin((x * 0.68 - y) * 1.45) * 0.5 + 0.5;
        const tooth = hashNoise(x, y, 17 + seed) * 14 * paperAmt;

        if (art.mode === 'pencil') {
          const shadowHatch = dodge < 175 ? (1 - dodge / 175) * hatchA * 38 : 0;
          const crossHatch = dodge < 105 ? (1 - dodge / 105) * hatchB * 34 : 0;
          let g = clamp(dodge - shadowHatch - crossHatch + tooth, 16, 252);
          // Mix crisp fine edges
          const e = edgeStrength[i] * (art.inkOutline / 100) * 0.55;
          g = clamp(g - e, 12, 252);
          // Warm cotton paper tint
          const targetR = g * 0.99;
          const targetG = g * 0.985;
          const targetB = g * 0.96;
          const r = targetR * (1 - wash) + original[p] * wash;
          const gr = targetG * (1 - wash) + original[p + 1] * wash;
          const b = targetB * (1 - wash) + original[p + 2] * wash;
          data[p] = original[p] + (r - original[p]) * strength;
          data[p + 1] = original[p + 1] + (gr - original[p + 1]) * strength;
          data[p + 2] = original[p + 2] + (b - original[p + 2]) * strength;
        } else if (art.mode === 'charcoal') {
          const heavy = clamp((dodge - 128) * 1.7 + 128, 0, 255);
          const edgeDark = edgeStrength[i] * (0.4 + art.inkOutline / 100);
          const grain = hashNoise(x >> 1, y >> 1, 91 + seed) * 32 * Math.max(0.35, paperAmt);
          const smudge = heavy < 140 ? (1 - heavy / 140) * hatchA * 48 : 0;
          const c = clamp(heavy - edgeDark - smudge + grain, 8, 246);
          data[p] = original[p] + (c * 0.98 - original[p]) * strength;
          data[p + 1] = original[p + 1] + (c * 0.97 - original[p + 1]) * strength;
          data[p + 2] = original[p + 2] + (c * 0.94 - original[p + 2]) * strength;
        } else {
          // color-pencil: pencil luminance + boosted chromatic pencil pigment
          const [h, s] = rgbToHsl(original[p], original[p + 1], original[p + 2]);
          const pencilL = clamp((dodge - (dodge < 165 ? (1 - dodge / 165) * hatchA * 28 : 0) + tooth) / 255, 0.08, 0.97);
          const [cr, cg, cb] = hslToRgb(h, clamp(s * (1.15 + wash * 0.65), 0, 1), pencilL * 0.9 + (luma[i] / 255) * 0.1);
          const e = edgeStrength[i] * (art.inkOutline / 100) * 0.4;
          data[p] = original[p] + (clamp(cr - e, 0, 255) - original[p]) * strength;
          data[p + 1] = original[p + 1] + (clamp(cg - e, 0, 255) - original[p + 1]) * strength;
          data[p + 2] = original[p + 2] + (clamp(cb - e, 0, 255) - original[p + 2]) * strength;
        }
      }
    }
    return;
  }

  // Cel / Illustration Modes
  const smoothed = edgeAwareSmooth(
    original,
    width,
    height,
    art.mode === 'watercolor' ? 3 : 2,
    art.mode === 'watercolor' ? 58 : 44,
  );
  const smoothed2 =
    art.mode === 'anime' || art.mode === 'watercolor'
      ? edgeAwareSmooth(smoothed, width, height, 2, 36)
      : smoothed;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const p = i * 4;
      const sr = smoothed2[p];
      const sg = smoothed2[p + 1];
      const sb = smoothed2[p + 2];
      const edge = edgeStrength[i];
      const isInk = edge > inkThresh;
      const inkDark = clamp(1 - (edge - inkThresh) / 60, 0, 1);

      let rr = sr;
      let gg = sg;
      let bb = sb;

      if (art.mode === 'anime') {
        const [h, s, l] = rgbToHsl(sr, sg, sb);
        const ql = Math.round(l * levels) / levels;
        const blendedL = l * 0.28 + ql * 0.72;
        [rr, gg, bb] = hslToRgb(h, clamp(s * 1.28 + 0.06, 0, 1), clamp(blendedL * 1.03, 0, 0.98));
        if (isInk && art.inkOutline > 5) {
          const k = (art.inkOutline / 100) * (1 - inkDark);
          rr = rr * (1 - k) + 22 * k;
          gg = gg * (1 - k) + 19 * k;
          bb = bb * (1 - k) + 28 * k;
        }
      } else if (art.mode === 'manga') {
        // Halftone screentone dot matrix on crisp white paper
        const cell = 6;
        const gx = ((x + y) % cell) / cell - 0.5;
        const gy = ((x - y + height * 4) % cell) / cell - 0.5;
        const dist = Math.hypot(gx, gy) * 1.45;
        const lNorm = (0.2126 * sr + 0.7152 * sg + 0.0722 * sb) / 255;
        let v = 250;
        if (lNorm < 0.22) v = 22;
        else if (lNorm < 0.78) {
          const dotRadius = (1 - lNorm) * 0.78;
          v = dist < dotRadius ? 28 : 248;
        }
        if (isInk && art.inkOutline > 5) v = Math.min(v, 20);
        const tooth = hashNoise(x, y, 31) * 10 * paperAmt;
        rr = clamp(v + tooth, 14, 252);
        gg = clamp(v * 0.99 + tooth, 14, 250);
        bb = clamp(v * 0.97 + tooth, 14, 246);
      } else if (art.mode === 'comic') {
        const step = 255 / Math.max(2, levels - 1);
        rr = Math.round(sr / step) * step;
        gg = Math.round(sg / step) * step;
        bb = Math.round(sb / step) * step;
        const [h, s, l] = rgbToHsl(rr, gg, bb);
        [rr, gg, bb] = hslToRgb(h, clamp(s * 1.35 + 0.08, 0, 1), clamp(l, 0.08, 0.95));
        // Subtle pop halftone dots in mid-shadows
        const lum = l;
        if (lum < 0.55) {
          const dot = ((x % 6) - 2.5) ** 2 + ((y % 6) - 2.5) ** 2;
          if (dot < (0.55 - lum) * 7.5) {
            rr *= 0.76;
            gg *= 0.76;
            bb *= 0.76;
          }
        }
        if (isInk && art.inkOutline > 5) {
          rr *= 0.14;
          gg *= 0.14;
          bb *= 0.14;
        }
      } else if (art.mode === 'watercolor') {
        const [h, s, l] = rgbToHsl(sr, sg, sb);
        [rr, gg, bb] = hslToRgb(h, clamp(s * (0.9 + art.colorWash / 220), 0, 1), clamp(l * 1.06 + 0.03, 0, 0.97));
        // Wet-edge pigment pooling along edges
        const pool = clamp((edge / 160) * 0.25, 0, 0.32);
        rr *= 1 - pool;
        gg *= 1 - pool * 0.92;
        bb *= 1 - pool * 0.85;
        // Cold-press paper grain
        const paper = (hashNoise(x >> 1, y >> 1, 53) * 0.65 + Math.sin(x * 0.25) * Math.cos(y * 0.21) * 0.35) * 18 * Math.max(0.25, paperAmt);
        rr = clamp(rr + paper + 6, 0, 255);
        gg = clamp(gg + paper + 4, 0, 255);
        bb = clamp(bb + paper, 0, 255);
      }

      data[p] = original[p] + (rr - original[p]) * strength;
      data[p + 1] = original[p + 1] + (gg - original[p + 1]) * strength;
      data[p + 2] = original[p + 2] + (bb - original[p + 2]) * strength;
    }
  }
}

export function processPixelBuffer(
  source: PixelBuffer,
  rawRecipe: EditRecipe,
  frameSeed = 0,
): { output: PixelBuffer; histogram: HistogramData } {
  const { width, height } = source;
  const recipe = resolveEffectiveRecipe(rawRecipe);
  const dev = recipe.develop;
  const lr = recipe.lightRoom;
  const tex = recipe.textures;

  const out = new Uint8ClampedArray(source.data.length);
  const inData = source.data;
  const count = width * height;

  // Build Tone & Curves LUTs
  const rgbLUT = buildToneCurveLUT(recipe.curves.rgb);
  const rLUT = buildToneCurveLUT(recipe.curves.r);
  const gLUT = buildToneCurveLUT(recipe.curves.g);
  const bLUT = buildToneCurveLUT(recipe.curves.b);

  const expMul = Math.pow(2, clamp(dev.exposure, -3, 3));
  const contrastFactor = Math.pow((clamp(dev.contrast, -100, 100) + 100) / 100, 1.35);
  const [wbR, wbG, wbB] = kelvinToRgbMultipliers(lr.kelvin, lr.tint);
  const dehazeAmt = dev.dehaze / 100;
  const vibranceAmt = dev.vibrance / 100;
  const satAmt = (dev.saturation + 100) / 100;

  const hasHsl = HSL_BAND_CENTERS.some(({ key }) => {
    const c = recipe.hsl[key];
    return c.h !== 0 || c.s !== 0 || c.l !== 0;
  });

  const [shR, shG, shB] = hslToRgb(lr.splitShadowsHue, 1, 0.5);
  const [mdR, mdG, mdB] = hslToRgb(lr.splitMidtonesHue, 1, 0.5);
  const [hiR, hiG, hiB] = hslToRgb(lr.splitHighlightsHue, 1, 0.5);
  const shSat = lr.splitShadowsSat / 100;
  const mdSat = lr.splitMidtonesSat / 100;
  const hiSat = lr.splitHighlightsSat / 100;
  const splitBal = lr.splitBalance / 200; // -0.5..0.5

  const hasSplit = shSat > 0.005 || mdSat > 0.005 || hiSat > 0.005;

  const relightOn = lr.relightPreset !== 'none' && lr.relightIntensity > 0;
  const relightStr = lr.relightIntensity / 100;
  const relightWarm = lr.relightWarmth / 100;
  const relightTintR = relightWarm >= 0 ? 1 : 0.72 + 0.28 * (1 + relightWarm);
  const relightTintG = relightWarm >= 0 ? 0.92 - relightWarm * 0.14 : 0.9 + relightWarm * 0.08;
  const relightTintB = relightWarm >= 0 ? 0.78 - relightWarm * 0.34 : 1.15;

  const leakOn = lr.lightLeakPreset !== 'none' && lr.lightLeakIntensity > 0;
  const leakStr = lr.lightLeakIntensity / 100;

  // Stage 1: Per-pixel tone, color, WB, HSL, Split Tone, Light Room
  for (let y = 0; y < height; y++) {
    const ny = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const nx = x / Math.max(1, width - 1);
      const i = (y * width + x) * 4;

      let r = (inData[i] / 255) * expMul;
      let g = (inData[i + 1] / 255) * expMul;
      let b = (inData[i + 2] / 255) * expMul;

      // White balance
      r *= wbR;
      g *= wbG;
      b *= wbB;

      // Soft highlight roll-off
      r = r > 0.9 ? 0.9 + (r - 0.9) / (1 + (r - 0.9) * 2.2) : r;
      g = g > 0.9 ? 0.9 + (g - 0.9) / (1 + (g - 0.9) * 2.2) : g;
      b = b > 0.9 ? 0.9 + (b - 0.9) / (1 + (b - 0.9) * 2.2) : b;

      // Luma zone recovery (highlights/shadows/whites/blacks)
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const hiMask = clamp((l - 0.5) * 2, 0, 1);
      const shMask = clamp((0.5 - l) * 2, 0, 1);
      const wtMask = clamp((l - 0.72) / 0.28, 0, 1);
      const bkMask = clamp((0.28 - l) / 0.28, 0, 1);

      const zoneShift =
        (dev.highlights / 100) * 0.28 * hiMask +
        (dev.shadows / 100) * 0.3 * shMask +
        (dev.whites / 100) * 0.22 * wtMask +
        (dev.blacks / 100) * 0.22 * bkMask;

      r += zoneShift;
      g += zoneShift;
      b += zoneShift;

      // Dehaze
      if (dehazeAmt !== 0) {
        const hazePull = dehazeAmt * 0.16 * (1 - clamp(l, 0, 1));
        r = (r - 0.5) * (1 + dehazeAmt * 0.22) + 0.5 - hazePull;
        g = (g - 0.5) * (1 + dehazeAmt * 0.22) + 0.5 - hazePull;
        b = (b - 0.5) * (1 + dehazeAmt * 0.22) + 0.5 - hazePull;
      }

      // Contrast
      r = (r - 0.5) * contrastFactor + 0.5;
      g = (g - 0.5) * contrastFactor + 0.5;
      b = (b - 0.5) * contrastFactor + 0.5;

      // Curves LUTs
      let r255 = clamp(Math.round(r * 255), 0, 255);
      let g255 = clamp(Math.round(g * 255), 0, 255);
      let b255 = clamp(Math.round(b * 255), 0, 255);
      r255 = rLUT[rgbLUT[r255]];
      g255 = gLUT[rgbLUT[g255]];
      b255 = bLUT[rgbLUT[b255]];

      // Vibrance (protects saturated colors & skin) & Saturation
      const lOut = 0.2126 * r255 + 0.7152 * g255 + 0.0722 * b255;
      const mx = Math.max(r255, g255, b255);
      const mn = Math.min(r255, g255, b255);
      const curSat = (mx - mn) / 255;
      const skinDamp = r255 > g255 && g255 > b255 ? 0.55 : 1;
      const vibMul = 1 + vibranceAmt * (1 - curSat) * 0.85 * skinDamp;
      const effSat = Math.max(0, satAmt * vibMul);

      let rr = lOut + (r255 - lOut) * effSat;
      let gg = lOut + (g255 - lOut) * effSat;
      let bb = lOut + (b255 - lOut) * effSat;

      // 8-Channel Selective HSL Mixer
      if (hasHsl) {
        const [h, s, ll] = rgbToHsl(clamp(rr, 0, 255), clamp(gg, 0, 255), clamp(bb, 0, 255));
        if (s > 0.02) {
          let dh = 0;
          let ds = 0;
          let dl = 0;
          for (const band of HSL_BAND_CENTERS) {
            const adj = recipe.hsl[band.key];
            if (adj.h === 0 && adj.s === 0 && adj.l === 0) continue;
            const wt = angularWeight(h, band.center, band.width);
            if (wt > 0) {
              dh += adj.h * 0.35 * wt;
              ds += (adj.s / 100) * wt;
              dl += (adj.l / 100) * 0.25 * wt;
            }
          }
          if (dh !== 0 || ds !== 0 || dl !== 0) {
            [rr, gg, bb] = hslToRgb(h + dh, clamp(s * (1 + ds), 0, 1), clamp(ll + dl, 0, 1));
          }
        }
      }

      // 3-Way Split Toning
      if (hasSplit) {
        const lumN = clamp((0.2126 * rr + 0.7152 * gg + 0.0722 * bb) / 255 - splitBal, 0, 1);
        const wSh = clamp((0.52 - lumN) / 0.52, 0, 1);
        const wHi = clamp((lumN - 0.48) / 0.52, 0, 1);
        const wMd = clamp(1 - Math.abs(lumN - 0.5) * 2.2, 0, 1);
        const k = 0.26;
        if (shSat > 0.005) {
          const w = shSat * wSh * k;
          rr += (shR - 128) * w;
          gg += (shG - 128) * w;
          bb += (shB - 128) * w;
        }
        if (mdSat > 0.005) {
          const w = mdSat * wMd * k;
          rr += (mdR - 128) * w;
          gg += (mdG - 128) * w;
          bb += (mdB - 128) * w;
        }
        if (hiSat > 0.005) {
          const w = hiSat * wHi * k;
          rr += (hiR - 128) * w;
          gg += (hiG - 128) * w;
          bb += (hiB - 128) * w;
        }
      }

      // Directional Studio Relighting
      if (relightOn) {
        const dx = nx - lr.relightX;
        const dy = ny - lr.relightY;
        const dist = Math.hypot(dx * 1.05, dy);
        if (lr.relightPreset === 'spotlight') {
          const falloff = clamp(1 - dist * 1.25, 0, 1);
          const mul = 1 - relightStr * 0.62 * (1 - falloff * falloff);
          rr = rr * mul + falloff * relightStr * 44 * relightTintR;
          gg = gg * mul + falloff * relightStr * 40 * relightTintG;
          bb = bb * mul + falloff * relightStr * 36 * relightTintB;
        } else if (lr.relightPreset === 'golden-rim') {
          const glow = Math.pow(clamp(1 - dist * 1.15, 0, 1), 1.8) * relightStr;
          rr += glow * 92 * relightTintR;
          gg += glow * 64 * relightTintG;
          bb += glow * 26 * relightTintB;
        } else if (lr.relightPreset === 'studio-key') {
          const key = clamp(1 - dist * 1.1, 0, 1) * relightStr;
          const mul = 1 + key * 0.35 - (1 - key) * relightStr * 0.14;
          rr *= mul;
          gg *= mul;
          bb *= mul;
        } else if (lr.relightPreset === 'neon-duotone') {
          const sideA = clamp(1 - Math.hypot(nx - lr.relightX, ny - lr.relightY) * 1.1, 0, 1) * relightStr;
          const sideB = clamp(1 - Math.hypot(nx - (1 - lr.relightX), ny - (1 - lr.relightY)) * 1.1, 0, 1) * relightStr;
          rr += sideA * 85 - sideB * 12;
          gg += sideA * 18 + sideB * 48;
          bb += sideA * 68 + sideB * 92;
        } else if (lr.relightPreset === 'window-beam') {
          const beam = Math.sin((nx * 1.8 + ny * 0.65) * Math.PI * 3.1 + lr.relightX * 3);
          const slot = clamp((beam + 0.15) * 1.4, 0, 1) * relightStr;
          const shade = 1 - relightStr * 0.32;
          rr = rr * (shade + slot * 0.48 * relightTintR);
          gg = gg * (shade + slot * 0.44 * relightTintG);
          bb = bb * (shade + slot * 0.38 * relightTintB);
        }
      }

      // Procedural Optical Light Leaks
      if (leakOn) {
        let lrAdd = 0;
        let lgAdd = 0;
        let lbAdd = 0;
        if (lr.lightLeakPreset === 'prism-amber') {
          const f1 = Math.pow(clamp(1 - Math.hypot(nx + 0.05, ny - 0.15) * 1.15, 0, 1), 2.1);
          const f2 = Math.pow(clamp(1 - Math.abs(nx - 0.18) * 3.8, 0, 1), 2.2) * (1 - ny * 0.4);
          lrAdd = (f1 * 185 + f2 * 120) * leakStr;
          lgAdd = (f1 * 82 + f2 * 45) * leakStr;
          lbAdd = (f1 * 18) * leakStr;
        } else if (lr.lightLeakPreset === 'crimson-edge') {
          const f = Math.pow(clamp(1 - nx * 2.1, 0, 1), 1.9) * (0.65 + 0.35 * Math.sin(ny * 5.2));
          lrAdd = f * 175 * leakStr;
          lgAdd = f * 26 * leakStr;
          lbAdd = f * 32 * leakStr;
        } else if (lr.lightLeakPreset === 'sunburst') {
          const d = Math.hypot(nx - 0.88, ny - 0.08);
          const f = Math.pow(clamp(1 - d * 0.95, 0, 1), 2.2);
          lrAdd = f * 210 * leakStr;
          lgAdd = f * 145 * leakStr;
          lbAdd = f * 58 * leakStr;
        } else if (lr.lightLeakPreset === 'rainbow-flare') {
          const d = Math.hypot(nx - 0.25, ny - 0.22);
          const band = Math.exp(-Math.pow((d - 0.48) * 12, 2));
          lrAdd = band * (120 + 60 * Math.sin(d * 24)) * leakStr;
          lgAdd = band * (100 + 60 * Math.sin(d * 24 + 2.1)) * leakStr;
          lbAdd = band * (120 + 60 * Math.sin(d * 24 + 4.2)) * leakStr;
        } else if (lr.lightLeakPreset === 'anamorphic-streak') {
          const yBand = Math.exp(-Math.pow((ny - 0.36) * 14, 2));
          const xGlow = Math.exp(-Math.pow((nx - 0.52) * 1.4, 2));
          const f = yBand * xGlow * leakStr;
          lrAdd = f * 48;
          lgAdd = f * 135;
          lbAdd = f * 215;
        }
        // Screen blend add
        rr = 255 - ((255 - clamp(rr, 0, 255)) * (255 - clamp(lrAdd, 0, 255))) / 255;
        gg = 255 - ((255 - clamp(gg, 0, 255)) * (255 - clamp(lgAdd, 0, 255))) / 255;
        bb = 255 - ((255 - clamp(bb, 0, 255)) * (255 - clamp(lbAdd, 0, 255))) / 255;
      }

      out[i] = clamp(rr, 0, 255);
      out[i + 1] = clamp(gg, 0, 255);
      out[i + 2] = clamp(bb, 0, 255);
      out[i + 3] = inData[i + 3];
    }
  }

  // Stage 2: Spatial detail (Denoise, Clarity, Sharpen, Optical Bloom)
  if (dev.denoise > 1) {
    const rad = dev.denoise > 60 ? 2 : 1;
    const thr = 18 + dev.denoise * 0.45;
    const smoothed = edgeAwareSmooth(out, width, height, rad, thr);
    const blend = (dev.denoise / 100) * 0.78;
    for (let i = 0; i < out.length; i += 4) {
      out[i] = out[i] + (smoothed[i] - out[i]) * blend;
      out[i + 1] = out[i + 1] + (smoothed[i + 1] - out[i + 1]) * blend;
      out[i + 2] = out[i + 2] + (smoothed[i + 2] - out[i + 2]) * blend;
    }
  }

  if (Math.abs(dev.clarity) > 1 || dev.sharpen > 1) {
    const lumaBuf = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const p = i * 4;
      lumaBuf[i] = 0.2126 * out[p] + 0.7152 * out[p + 1] + 0.0722 * out[p + 2];
    }
    if (Math.abs(dev.clarity) > 1) {
      const midBlur = boxBlurFloat(lumaBuf, width, height, Math.max(3, Math.round(Math.min(width, height) * 0.015)));
      const k = (dev.clarity / 100) * 0.72;
      for (let i = 0; i < count; i++) {
        const p = i * 4;
        const lumN = lumaBuf[i] / 255;
        const midWt = 1 - Math.abs(lumN - 0.5) * 1.4;
        const delta = (lumaBuf[i] - midBlur[i]) * k * Math.max(0.2, midWt);
        out[p] = clamp(out[p] + delta, 0, 255);
        out[p + 1] = clamp(out[p + 1] + delta, 0, 255);
        out[p + 2] = clamp(out[p + 2] + delta, 0, 255);
      }
    }
    if (dev.sharpen > 1) {
      const fineBlur = boxBlurFloat(lumaBuf, width, height, 1);
      const k = (dev.sharpen / 100) * 1.25;
      for (let i = 0; i < count; i++) {
        const p = i * 4;
        const delta = (lumaBuf[i] - fineBlur[i]) * k;
        out[p] = clamp(out[p] + delta, 0, 255);
        out[p + 1] = clamp(out[p + 1] + delta, 0, 255);
        out[p + 2] = clamp(out[p + 2] + delta, 0, 255);
      }
    }
  }

  if (dev.bloom > 1) {
    const hiOnly = new Uint8ClampedArray(out.length);
    for (let i = 0; i < out.length; i += 4) {
      const l = 0.2126 * out[i] + 0.7152 * out[i + 1] + 0.0722 * out[i + 2];
      const f = clamp((l - 175) / 80, 0, 1);
      hiOnly[i] = out[i] * f;
      hiOnly[i + 1] = out[i + 1] * f;
      hiOnly[i + 2] = out[i + 2] * f;
      hiOnly[i + 3] = 255;
    }
    const glow = blurRGBA(hiOnly, width, height, Math.max(3, Math.round(Math.min(width, height) * 0.02)));
    const str = (dev.bloom / 100) * 0.85;
    for (let i = 0; i < out.length; i += 4) {
      out[i] = 255 - ((255 - out[i]) * (255 - glow[i] * str)) / 255;
      out[i + 1] = 255 - ((255 - out[i + 1]) * (255 - glow[i + 1] * str)) / 255;
      out[i + 2] = 255 - ((255 - out[i + 2]) * (255 - glow[i + 2] * str)) / 255;
    }
  }

  // Stage 3: Art Studio (Pencil Sketch, Charcoal, Color Pencil, Anime, Manga, Comic, Watercolor)
  applyArtShader(out, width, height, recipe.art, frameSeed);

  // Stage 4: Textures (Film Grain, Analog Dust/Scratches, Paper/Canvas/Bokeh/Frost) & Vignette
  const grainStr = tex.grainAmount * 0.58;
  const gScale = Math.max(1, Math.round(tex.grainSize));
  const surfOn = tex.surfacePreset !== 'none' && tex.surfaceOpacity > 0.5;
  const surfOp = tex.surfaceOpacity / 100;
  const vigStr = dev.vignette / 100;
  const dustOn = tex.dustAmount > 1;

  for (let y = 0; y < height; y++) {
    const dy = (y / Math.max(1, height - 1) - 0.5) * 2;
    for (let x = 0; x < width; x++) {
      const dx = (x / Math.max(1, width - 1) - 0.5) * 2;
      const p = (y * width + x) * 4;
      let r = out[p];
      let g = out[p + 1];
      let b = out[p + 2];

      if (surfOn) {
        let texVal = 128;
        if (tex.surfacePreset === 'cotton-paper') {
          const fiber = Math.sin(x * 0.22 + hashNoise(x >> 2, y >> 2, 7) * 2) * 16;
          texVal = clamp(128 + hashNoise(x >> 1, y >> 1, 13) * 46 + fiber, 30, 235);
        } else if (tex.surfacePreset === 'canvas') {
          const warp = Math.sin(x * 0.9) * 18;
          const weft = Math.sin(y * 0.9) * 18;
          texVal = clamp(128 + warp + weft + hashNoise(x, y, 21) * 18, 40, 225);
        } else if (tex.surfacePreset === 'newsprint') {
          const dot = Math.sin(x * 0.85) * Math.sin(y * 0.85) * 30;
          texVal = clamp(126 + dot + hashNoise(x >> 1, y >> 1, 33) * 34, 24, 238);
        } else if (tex.surfacePreset === 'bokeh') {
          const b1 = Math.max(0, 1 - Math.hypot(x / width - 0.18, y / height - 0.22) * 4.5);
          const b2 = Math.max(0, 1 - Math.hypot(x / width - 0.78, y / height - 0.18) * 5.2);
          const b3 = Math.max(0, 1 - Math.hypot(x / width - 0.82, y / height - 0.76) * 4.2);
          const b4 = Math.max(0, 1 - Math.hypot(x / width - 0.26, y / height - 0.78) * 6.0);
          const orb = Math.pow(b1, 0.5) * 0.65 + Math.pow(b2, 0.5) * 0.55 + Math.pow(b3, 0.5) * 0.6 + Math.pow(b4, 0.5) * 0.45;
          texVal = clamp(orb * 225, 0, 255);
        } else if (tex.surfacePreset === 'frost') {
          const edgeFrost = clamp(Math.hypot(dx, dy) - 0.42, 0, 1);
          const crystal = Math.abs(hashNoise(x >> 1, y >> 1, 41)) * 185;
          texVal = clamp(128 + edgeFrost * crystal, 80, 255);
        }
        r = r + (blendValue(r, texVal, tex.surfaceBlend) - r) * surfOp;
        g = g + (blendValue(g, texVal, tex.surfaceBlend) - g) * surfOp;
        b = b + (blendValue(b, texVal, tex.surfaceBlend) - b) * surfOp;
      }

      if (grainStr > 0.5) {
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        const grainWeight = 1 - Math.abs(lum - 0.45) * 0.55;
        const n = hashNoise(Math.floor(x / gScale), Math.floor(y / gScale), 101 + frameSeed) * grainStr * grainWeight;
        r += n;
        g += n * 0.98;
        b += n * 0.95;
      }

      if (vigStr !== 0) {
        const dist2 = dx * dx + dy * dy;
        const falloff = clamp((dist2 - 0.35) / 1.45, 0, 1);
        const vig = vigStr > 0 ? 1 - falloff * vigStr * 0.68 : 1 + falloff * (-vigStr) * 0.38;
        r *= vig;
        g *= vig;
        b *= vig;
      }

      out[p] = clamp(r, 0, 255);
      out[p + 1] = clamp(g, 0, 255);
      out[p + 2] = clamp(b, 0, 255);
    }
  }

  // Subtle deterministic analog dust specks & hairlines
  if (dustOn) {
    const speckCount = Math.round((tex.dustAmount / 100) * 85);
    for (let s = 0; s < speckCount; s++) {
      const sx = Math.floor(((hashNoise(s, 3, 211 + frameSeed) + 1) * 0.5) * (width - 2));
      const sy = Math.floor(((hashNoise(s, 7, 307 + frameSeed) + 1) * 0.5) * (height - 2));
      const bright = s % 3 !== 0;
      const p = (sy * width + sx) * 4;
      const v = bright ? 242 : 28;
      out[p] = out[p] * 0.2 + v * 0.8;
      out[p + 1] = out[p + 1] * 0.2 + v * 0.8;
      out[p + 2] = out[p + 2] * 0.2 + v * 0.8;
      if (s % 11 === 0) {
        // Fine micro-scratch
        const len = 8 + (s % 16);
        for (let k = 0; k < len; k++) {
          const yy = clamp(sy + k, 0, height - 1);
          const xx = clamp(sx + ((k >> 3) - 0), 0, width - 1);
          const sp = (yy * width + xx) * 4;
          out[sp] = Math.min(255, out[sp] + 68);
          out[sp + 1] = Math.min(255, out[sp + 1] + 64);
          out[sp + 2] = Math.min(255, out[sp + 2] + 58);
        }
      }
    }
  }

  // Stage 5: Compute accurate 256-bin Histogram & Clipping Warnings
  const hr = new Uint32Array(256);
  const hg = new Uint32Array(256);
  const hb = new Uint32Array(256);
  const hl = new Uint32Array(256);
  let hiClip = 0;
  let shClip = 0;

  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const l = Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b));
    hr[r]++;
    hg[g]++;
    hb[b]++;
    hl[l]++;
    if (r >= 253 || g >= 253 || b >= 253) hiClip++;
    if (r <= 2 && g <= 2 && b <= 2) shClip++;
  }

  return {
    output: { width, height, data: out },
    histogram: {
      r: hr,
      g: hg,
      b: hb,
      luma: hl,
      highlightClipPct: (hiClip / Math.max(1, count)) * 100,
      shadowClipPct: (shClip / Math.max(1, count)) * 100,
    },
  };
}

function getAspectRatioValue(aspect: EditRecipe['crop']['aspect'], fallbackRatio: number): number {
  switch (aspect) {
    case '1:1': return 1;
    case '4:5': return 4 / 5;
    case '3:4': return 3 / 4;
    case '9:16': return 9 / 16;
    case '16:9': return 16 / 9;
    case '3:2': return 3 / 2;
    case '2.39:1': return 2.39;
    default: return fallbackRatio;
  }
}

export function renderPhotoToCanvas(
  sourceImg: HTMLImageElement,
  targetCanvas: HTMLCanvasElement,
  recipe: EditRecipe,
  maxDimension: number,
  options?: { bypassEdits?: boolean; exif?: ExifMetadata; frameSeed?: number },
): HistogramData | null {
  const natW = sourceImg.naturalWidth || sourceImg.width;
  const natH = sourceImg.naturalHeight || sourceImg.height;
  if (natW === 0 || natH === 0) return null;

  const rot90 = ((recipe.crop.rotate90 % 4) + 4) % 4;
  const isSwapped = rot90 === 1 || rot90 === 3;
  const orientedW = isSwapped ? natH : natW;
  const orientedH = isSwapped ? natW : natH;
  const baseRatio = orientedW / orientedH;
  const targetRatio = getAspectRatioValue(recipe.crop.aspect, baseRatio);

  let cropW = orientedW;
  let cropH = orientedH;
  if (baseRatio > targetRatio) {
    cropW = orientedH * targetRatio;
  } else {
    cropH = orientedW / targetRatio;
  }

  const scale = Math.min(1, maxDimension / Math.max(cropW, cropH));
  const outW = Math.max(16, Math.round(cropW * scale));
  const outH = Math.max(16, Math.round(cropH * scale));

  // Render geometry-adjusted source into a working offscreen canvas
  const workCanvas = document.createElement('canvas');
  workCanvas.width = outW;
  workCanvas.height = outH;
  const wctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!wctx) return null;

  const rad = (recipe.crop.straighten * Math.PI) / 180;
  // Auto zoom when straightening so black triangles never appear at edges
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const straightenZoom =
    recipe.crop.straighten === 0
      ? 1
      : Math.max((outW * cos + outH * sin) / outW, (outW * sin + outH * cos) / outH);

  wctx.save();
  wctx.translate(outW / 2, outH / 2);
  wctx.scale(
    (recipe.crop.flipH ? -1 : 1) * straightenZoom,
    (recipe.crop.flipV ? -1 : 1) * straightenZoom,
  );
  wctx.rotate(rad + rot90 * (Math.PI / 2));

  const drawW = isSwapped ? (natW / natH) * (outH) : outW * (orientedW / cropW);
  const drawH = isSwapped ? outW * (orientedH / cropH) : outH * (orientedH / cropH);
  // Compute uniform scale to cover the target crop frame precisely
  const coverScale = Math.max(
    (isSwapped ? outH : outW) / natW,
    (isSwapped ? outW : outH) / natH,
  );
  const finalDrawW = Math.max(1, natW * coverScale || drawW);
  const finalDrawH = Math.max(1, natH * coverScale || drawH);
  wctx.drawImage(sourceImg, -finalDrawW / 2, -finalDrawH / 2, finalDrawW, finalDrawH);
  wctx.restore();

  let histogram: HistogramData | null = null;
  if (!options?.bypassEdits) {
    const imgData = wctx.getImageData(0, 0, outW, outH);
    const processed = processPixelBuffer(
      { width: outW, height: outH, data: imgData.data },
      recipe,
      options?.frameSeed ?? 0,
    );
    histogram = processed.histogram;
    const outImgData = new ImageData(
      new Uint8ClampedArray(processed.output.data),
      outW,
      outH,
    );
    wctx.putImageData(outImgData, 0, 0);
  }

  // Optional Photographer Watermark
  if (!options?.bypassEdits && recipe.watermark.enabled && recipe.watermark.text.trim()) {
    const fontSize = Math.max(10, Math.round((recipe.watermark.size / 1000) * Math.max(outW, outH) * 1.65));
    const pad = Math.round(Math.max(outW, outH) * 0.032);
    wctx.save();
    wctx.font = `500 ${fontSize}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
    wctx.globalAlpha = clamp(recipe.watermark.opacity / 100, 0.1, 1);
    wctx.fillStyle = '#ffffff';
    wctx.shadowColor = 'rgba(0,0,0,0.65)';
    wctx.shadowBlur = Math.max(4, fontSize * 0.35);
    wctx.textBaseline = 'bottom';

    let tx = outW - pad;
    let ty = outH - pad;
    wctx.textAlign = 'right';
    if (recipe.watermark.position === 'bottom-left') {
      tx = pad;
      wctx.textAlign = 'left';
    } else if (recipe.watermark.position === 'bottom-center') {
      tx = outW / 2;
      wctx.textAlign = 'center';
    } else if (recipe.watermark.position === 'top-right') {
      tx = outW - pad;
      ty = pad + fontSize;
      wctx.textBaseline = 'bottom';
    }
    wctx.fillText(recipe.watermark.text.trim(), tx, ty);
    wctx.restore();
  }

  // Optional Border / Frame Styles (Gallery White, Obsidian, Archival Cream, Polaroid, EXIF Strip)
  const frameStyle = options?.bypassEdits ? 'none' : recipe.crop.frameStyle;
  if (frameStyle === 'none' || recipe.crop.frameWidth <= 0) {
    targetCanvas.width = outW;
    targetCanvas.height = outH;
    const tctx = targetCanvas.getContext('2d');
    if (tctx) tctx.drawImage(workCanvas, 0, 0);
    return histogram;
  }

  const basePad = Math.max(10, Math.round(Math.max(outW, outH) * (0.02 + (recipe.crop.frameWidth / 100) * 0.08)));
  const extraBottom =
    frameStyle === 'polaroid'
      ? Math.round(basePad * 2.5)
      : frameStyle === 'exif-strip'
        ? Math.max(38, Math.round(Math.max(outW, outH) * 0.075))
        : 0;

  targetCanvas.width = outW + basePad * 2;
  targetCanvas.height = outH + basePad * 2 + extraBottom;
  const tctx = targetCanvas.getContext('2d');
  if (!tctx) return histogram;

  const bgMap: Record<typeof frameStyle, string> = {
    'gallery-white': '#f7f6f3',
    obsidian: '#0c0d10',
    'archival-cream': '#f0eadf',
    polaroid: '#f5f4f0',
    'exif-strip': '#faf9f7',
  };
  tctx.fillStyle = bgMap[frameStyle];
  tctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);

  // Crisp subtle hairline border inside matte frame
  tctx.drawImage(workCanvas, basePad, basePad);
  tctx.strokeStyle = frameStyle === 'obsidian' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  tctx.lineWidth = 1;
  tctx.strokeRect(basePad, basePad, outW, outH);

  if (frameStyle === 'exif-strip') {
    const ex = options?.exif;
    const titleSize = Math.max(11, Math.round(extraBottom * 0.28));
    const subSize = Math.max(9, Math.round(extraBottom * 0.22));
    const centerY = basePad + outH + (basePad + extraBottom) * 0.5;
    tctx.fillStyle = '#18181b';
    tctx.font = `600 ${titleSize}px "Inter", -apple-system, sans-serif`;
    tctx.textAlign = 'left';
    tctx.textBaseline = 'middle';
    tctx.fillText(ex?.model || 'Kroma Pro Studio', basePad, centerY - titleSize * 0.42);

    tctx.fillStyle = '#71717a';
    tctx.font = `400 ${subSize}px "JetBrains Mono", ui-monospace, monospace`;
    tctx.fillText(ex?.lensModel || `${outW} × ${outH} px`, basePad, centerY + titleSize * 0.62);

    const exposureLine = [ex?.focalLength, ex?.fNumber, ex?.exposureTime, ex?.iso]
      .filter(Boolean)
      .join('  ·  ');
    if (exposureLine) {
      tctx.textAlign = 'right';
      tctx.fillStyle = '#3f3f46';
      tctx.fillText(exposureLine, basePad + outW, centerY);
    }
  }

  return histogram;
}
