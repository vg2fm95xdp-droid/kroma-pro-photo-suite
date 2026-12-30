import type { CurvePoint, HSLChannelKey, PixelBuffer } from '../types/studio';

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

/**
 * Calibrated blackbody Kelvin RGB gain multipliers normalized so 5500K (daylight)
 * yields (1, 1, 1). Warmer values (>5500K) shift image warmer (boosting red,
 * cooling blue), matching camera white balance sliders photographers expect.
 */
function blackbodyRgb(kelvin: number): [number, number, number] {
  const temp = clamp(kelvin, 1500, 15000) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, 0.0755148492);
    b = 255;
  }

  return [clamp(r, 1, 255), clamp(g, 1, 255), clamp(b, 1, 255)];
}

export function kelvinToRgbMultipliers(
  kelvin: number,
  tint: number,
): [number, number, number] {
  const target = blackbodyRgb(kelvin);
  const ref = blackbodyRgb(5500);
  // Photographic WB intuition: setting slider higher than 5500K warms the scene
  // (compensating for cooler light), so invert ratio relative to daylight.
  let rGain = ref[0] / target[0];
  let gGain = ref[1] / target[1];
  let bGain = ref[2] / target[2];

  // Blend slightly to keep extreme values natural & preserve highlights
  const strength = 0.85;
  rGain = 1 + (rGain - 1) * strength;
  gGain = 1 + (gGain - 1) * strength;
  bGain = 1 + (bGain - 1) * strength;

  // Normalize average luminance gain around 1
  const lumaGain = 0.2126 * rGain + 0.7152 * gGain + 0.0722 * bGain;
  if (lumaGain > 0.001) {
    rGain /= lumaGain;
    gGain /= lumaGain;
    bGain /= lumaGain;
  }

  // Tint: negative -> green, positive -> magenta
  const t = clamp(tint, -100, 100) / 100;
  rGain *= 1 + t * 0.14;
  gGain *= 1 - t * 0.18;
  bGain *= 1 + t * 0.14;

  return [clamp(rGain, 0.4, 2.2), clamp(gGain, 0.4, 2.2), clamp(bGain, 0.4, 2.2)];
}

/**
 * Monotone cubic Hermite interpolation (Fritsch-Carlson) for smooth, overshoot-free
 * 256-entry tone curve lookup tables.
 */
export function buildToneCurveLUT(points: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const sorted = [...points]
    .map((p) => ({ x: clamp(p.x, 0, 255), y: clamp(p.y, 0, 255) }))
    .sort((a, b) => a.x - b.x);

  // Deduplicate identical x values
  const pts: CurvePoint[] = [];
  for (const p of sorted) {
    if (pts.length > 0 && Math.abs(p.x - pts[pts.length - 1].x) < 0.5) {
      pts[pts.length - 1] = p;
    } else {
      pts.push(p);
    }
  }

  if (pts.length === 0) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }
  if (pts.length === 1) {
    lut.fill(Math.round(pts[0].y));
    return lut;
  }
  if (pts.length === 2) {
    const [p0, p1] = pts;
    const dx = Math.max(1e-5, p1.x - p0.x);
    for (let i = 0; i < 256; i++) {
      if (i <= p0.x) lut[i] = Math.round(p0.y);
      else if (i >= p1.x) lut[i] = Math.round(p1.y);
      else {
        const t = (i - p0.x) / dx;
        lut[i] = Math.round(clamp(p0.y + (p1.y - p0.y) * t, 0, 255));
      }
    }
    return lut;
  }

  const n = pts.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(Math.max(1e-5, pts[i + 1].x - pts[i].x));
    dy.push(pts[i + 1].y - pts[i].y);
    m.push(dy[i] / dx[i]);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) * 0.5;
    }
  }

  // Enforce monotonicity
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const scale = 3 / h;
        tangents[i] = scale * a * m[i];
        tangents[i + 1] = scale * b * m[i];
      }
    }
  }

  let seg = 0;
  for (let i = 0; i < 256; i++) {
    if (i <= pts[0].x) {
      lut[i] = Math.round(pts[0].y);
      continue;
    }
    if (i >= pts[n - 1].x) {
      lut[i] = Math.round(pts[n - 1].y);
      continue;
    }
    while (seg < n - 2 && i > pts[seg + 1].x) {
      seg++;
    }
    const h = dx[seg];
    const t = (i - pts[seg].x) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const val =
      h00 * pts[seg].y +
      h10 * h * tangents[seg] +
      h01 * pts[seg + 1].y +
      h11 * h * tangents[seg + 1];
    lut[i] = Math.round(clamp(val, 0, 255));
  }

  return lut;
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  const d = max - min;

  if (d < 1e-6) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;

  return [h * 360, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 1);
  const ln = clamp(l, 0, 1);

  if (sn < 1e-6) {
    const v = ln * 255;
    return [v, v, v];
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return [
    hueToRgb(p, q, hn + 1 / 3) * 255,
    hueToRgb(p, q, hn) * 255,
    hueToRgb(p, q, hn - 1 / 3) * 255,
  ];
}

export const HSL_BAND_CENTERS: Array<{ key: HSLChannelKey; center: number; width: number }> = [
  { key: 'red', center: 0, width: 32 },
  { key: 'orange', center: 30, width: 30 },
  { key: 'yellow', center: 60, width: 34 },
  { key: 'green', center: 120, width: 48 },
  { key: 'aqua', center: 180, width: 38 },
  { key: 'blue', center: 225, width: 42 },
  { key: 'purple', center: 278, width: 38 },
  { key: 'magenta', center: 322, width: 36 },
];

export function angularWeight(hueDeg: number, centerDeg: number, halfWidth: number): number {
  let diff = Math.abs((((hueDeg - centerDeg) % 360) + 540) % 360 - 180);
  if (diff >= halfWidth) return 0;
  const t = 1 - diff / halfWidth;
  // Smooth raised cosine
  return t * t * (3 - 2 * t);
}

/**
 * Estimates optimal Exposure, Contrast, Highlights, Shadows, Whites, Blacks,
 * and subtle White Balance correction via percentile luminance and gray-world analysis.
 */
export function analyzeAutoEnhance(buffer: PixelBuffer): {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  vibrance: number;
  kelvin: number;
  tint: number;
} {
  const { data } = buffer;
  const hist = new Uint32Array(256);
  const stride = Math.max(1, Math.floor(data.length / (4 * 12000)));
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 4 * stride) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    hist[l]++;
    // Exclude clipped extremes from gray-world sample
    if (l > 24 && l < 232) {
      sumR += r;
      sumG += g;
      sumB += b;
    }
    count++;
  }

  let acc = 0;
  let p2 = 0;
  let p50 = 128;
  let p98 = 255;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (p2 === 0 && acc >= count * 0.02) p2 = i;
    if (acc <= count * 0.5) p50 = i;
    if (p98 === 255 && acc >= count * 0.98) p98 = i;
  }

  const exposure = clamp((124 - p50) / 110, -0.75, 0.75);
  const spread = p98 - p2;
  const contrast = clamp((185 - spread) * 0.35, -10, 32);
  const highlights = p98 > 235 ? -22 : -8;
  const shadows = p2 < 24 ? 22 : 12;
  const whites = p98 < 225 ? clamp((235 - p98) * 0.45, 0, 24) : 0;
  const blacks = p2 > 22 ? clamp(-(p2 - 12) * 0.55, -24, 0) : 0;

  let kelvin = 5500;
  let tint = 0;
  const midAvg = (sumR + sumG + sumB) / 3;
  if (midAvg > 10) {
    const rDiff = (midAvg - sumR) / midAvg;
    const gDiff = (midAvg - sumG) / midAvg;
    const bDiff = (midAvg - sumB) / midAvg;
    // Gentle 30% gray-world pull so sunsets remain natural
    kelvin = Math.round(clamp(5500 + (rDiff - bDiff) * 1800 * 0.35, 3600, 7400) / 50) * 50;
    tint = Math.round(clamp(-gDiff * 90 * 0.35, -24, 24));
  }

  return {
    exposure: Number(exposure.toFixed(2)),
    contrast: Math.round(contrast),
    highlights,
    shadows,
    whites: Math.round(whites),
    blacks: Math.round(blacks),
    vibrance: 14,
    kelvin,
    tint,
  };
}

/**
 * Converts a tapped neutral pixel (r, g, b) on the canvas into calibrated Kelvin & Tint.
 */
export function computeWhiteBalanceFromSample(
  r: number,
  g: number,
  b: number,
): { kelvin: number; tint: number } {
  const safeR = Math.max(8, r);
  const safeG = Math.max(8, g);
  const safeB = Math.max(8, b);
  // If sample looks blue-ish (b > r), we need warmer kelvin (>5500K) to neutralize
  const rbRatio = Math.log(safeB / safeR);
  const kelvin = Math.round(clamp(5500 + rbRatio * 2900, 2200, 9600) / 50) * 50;
  // If sample looks green-ish (g > avg(r,b)), increase magenta tint (+tint)
  const gmRatio = Math.log(safeG / ((safeR + safeB) * 0.5));
  const tint = Math.round(clamp(gmRatio * 120, -80, 80));
  return { kelvin, tint };
}
