import { describe, expect, it } from 'vitest';
import { createDefaultRecipe } from '../../data/presets';
import {
  buildToneCurveLUT,
  computeWhiteBalanceFromSample,
  kelvinToRgbMultipliers,
} from '../colorMath';
import { parseExifFromJpeg } from '../exifParser';
import { encodeFramesToGif } from '../gifEngine';
import { processPixelBuffer } from '../imagePipeline';
import type { PixelBuffer } from '../../types/studio';

function makeTestGradient(width = 32, height = 24): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const gx = x / (width - 1);
      const gy = y / (height - 1);
      // Create varied color + edge contrast for shader verification
      const stripe = (x + y) % 8 < 4 ? 22 : -14;
      data[i] = Math.max(0, Math.min(255, Math.round(gx * 230 + stripe)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(gy * 210 + 18)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round((1 - gx) * 200 + 25)));
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

function bufferDiffSum(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) {
    diff +=
      Math.abs(a[i] - b[i]) +
      Math.abs(a[i + 1] - b[i + 1]) +
      Math.abs(a[i + 2] - b[i + 2]);
  }
  return diff;
}

describe('colorMath', () => {
  it('returns neutral multipliers near 5500K daylight', () => {
    const [r, g, b] = kelvinToRgbMultipliers(5500, 0);
    expect(r).toBeCloseTo(1, 2);
    expect(g).toBeCloseTo(1, 2);
    expect(b).toBeCloseTo(1, 2);
  });

  it('warms at 8500K (red > blue) and cools at 3000K (blue > red)', () => {
    const warm = kelvinToRgbMultipliers(8500, 0);
    const cool = kelvinToRgbMultipliers(3000, 0);
    expect(warm[0]).toBeGreaterThan(warm[2]);
    expect(cool[2]).toBeGreaterThan(cool[0]);
  });

  it('shifts green channel down with positive magenta tint', () => {
    const neutral = kelvinToRgbMultipliers(5500, 0);
    const magenta = kelvinToRgbMultipliers(5500, 60);
    expect(magenta[1]).toBeLessThan(neutral[1]);
  });

  it('builds identity and clamped S-curve lookup tables', () => {
    const idLut = buildToneCurveLUT([
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ]);
    expect(idLut.length).toBe(256);
    expect(idLut[0]).toBe(0);
    expect(idLut[128]).toBe(128);
    expect(idLut[255]).toBe(255);

    const sLut = buildToneCurveLUT([
      { x: 0, y: 0 },
      { x: 64, y: 40 },
      { x: 192, y: 215 },
      { x: 255, y: 255 },
    ]);
    expect(sLut[64]).toBeLessThan(64);
    expect(sLut[192]).toBeGreaterThan(192);
    expect(sLut[255]).toBe(255);
  });

  it('estimates warmer kelvin when sampling a blue cast', () => {
    const wb = computeWhiteBalanceFromSample(100, 120, 190);
    expect(wb.kelvin).toBeGreaterThan(5500);
  });
});

describe('imagePipeline', () => {
  it('processes neutral buffer with accurate histogram bin totals', () => {
    const src = makeTestGradient();
    const res = processPixelBuffer(src, createDefaultRecipe());
    expect(res.output.width).toBe(src.width);
    expect(res.output.height).toBe(src.height);
    const sumLuma = res.histogram.luma.reduce((acc, v) => acc + v, 0);
    expect(sumLuma).toBe(src.width * src.height);
  });

  it('produces distinct outputs for Film Filter, Light Room, Pencil Sketch, and Anime Cel', () => {
    const src = makeTestGradient(40, 30);
    const base = processPixelBuffer(src, createDefaultRecipe()).output.data;

    const filterRec = createDefaultRecipe();
    filterRec.filter = { id: 'cinestill-800t', intensity: 100 };
    const filterOut = processPixelBuffer(src, filterRec).output.data;
    expect(bufferDiffSum(base, filterOut)).toBeGreaterThan(5000);

    const lrRec = createDefaultRecipe();
    lrRec.lightRoom.kelvin = 7800;
    lrRec.lightRoom.lightLeakPreset = 'prism-amber';
    lrRec.lightRoom.lightLeakIntensity = 60;
    lrRec.textures.grainAmount = 40;
    const lrOut = processPixelBuffer(src, lrRec).output.data;
    expect(bufferDiffSum(base, lrOut)).toBeGreaterThan(10000);

    const pencilRec = createDefaultRecipe();
    pencilRec.art.mode = 'pencil';
    pencilRec.art.intensity = 100;
    const pencilOut = processPixelBuffer(src, pencilRec).output.data;
    expect(bufferDiffSum(base, pencilOut)).toBeGreaterThan(20000);

    const animeRec = createDefaultRecipe();
    animeRec.art.mode = 'anime';
    animeRec.art.intensity = 100;
    const animeOut = processPixelBuffer(src, animeRec).output.data;
    expect(bufferDiffSum(base, animeOut)).toBeGreaterThan(10000);
    expect(bufferDiffSum(pencilOut, animeOut)).toBeGreaterThan(20000);
  });
});

describe('gifEngine', () => {
  it('encodes multi-frame buffers into a valid GIF89a binary payload', () => {
    const frameA = makeTestGradient(24, 18);
    const frameB = makeTestGradient(24, 18);
    for (let i = 0; i < frameB.data.length; i += 4) {
      frameB.data[i] = 255 - frameB.data[i];
    }

    const bytes = encodeFramesToGif(
      [
        { buffer: frameA, delayMs: 120 },
        { buffer: frameB, delayMs: 120 },
      ],
      64,
    );

    const header = String.fromCharCode(
      bytes[0],
      bytes[1],
      bytes[2],
      bytes[3],
      bytes[4],
      bytes[5],
    );
    expect(header).toBe('GIF89a');
    expect(bytes.byteLength).toBeGreaterThan(200);
    // GIF trailer byte 0x3B
    expect(bytes[bytes.byteLength - 1]).toBe(0x3b);
  });
});

describe('exifParser', () => {
  it('parses Make and Model from a minimal synthetic JPEG APP1 EXIF buffer', () => {
    const buf = new ArrayBuffer(128);
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);

    // JPEG SOI
    view.setUint16(0, 0xffd8, false);
    // APP1 marker + length
    view.setUint16(2, 0xffe1, false);
    view.setUint16(4, 96, false);
    // "Exif\0\0"
    'Exif\0\0'.split('').forEach((ch, idx) => {
      bytes[6 + idx] = ch.charCodeAt(0);
    });
    const tiff = 12;
    // Little endian "II"
    bytes[tiff] = 0x49;
    bytes[tiff + 1] = 0x49;
    view.setUint16(tiff + 2, 0x002a, true);
    view.setUint32(tiff + 4, 8, true); // IFD0 offset

    const ifd = tiff + 8;
    view.setUint16(ifd, 2, true); // 2 entries

    // Entry 0: Make (0x010F), ASCII (2), count 6 ("Apple\0")
    const e0 = ifd + 2;
    view.setUint16(e0, 0x010f, true);
    view.setUint16(e0 + 2, 2, true);
    view.setUint32(e0 + 4, 6, true);
    view.setUint32(e0 + 8, 40, true);
    'Apple\0'.split('').forEach((ch, idx) => {
      bytes[tiff + 40 + idx] = ch.charCodeAt(0);
    });

    // Entry 1: Model (0x0110), ASCII (2), count 10 ("iPhone 16\0")
    const e1 = ifd + 14;
    view.setUint16(e1, 0x0110, true);
    view.setUint16(e1 + 2, 2, true);
    view.setUint32(e1 + 4, 10, true);
    view.setUint32(e1 + 8, 50, true);
    'iPhone 16\0'.split('').forEach((ch, idx) => {
      bytes[tiff + 50 + idx] = ch.charCodeAt(0);
    });

    const meta = parseExifFromJpeg(buf, {
      width: 4032,
      height: 3024,
      fileSize: 2048000,
      mimeType: 'image/jpeg',
    });
    expect(meta.make).toBe('Apple');
    expect(meta.model).toBe('iPhone 16');
    expect(meta.width).toBe(4032);
  });
});
