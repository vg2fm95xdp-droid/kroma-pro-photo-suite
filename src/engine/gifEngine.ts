import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { cloneRecipe } from '../data/presets';
import type {
  EditRecipe,
  GifResult,
  GifSettings,
  PhotoAsset,
  PixelBuffer,
} from '../types/studio';
import { renderPhotoToCanvas } from './imagePipeline';

export interface GifFrameInput {
  buffer: PixelBuffer;
  delayMs: number;
}

/**
 * Pure framework-agnostic GIF89a encoder built on gifenc.
 * Safe to invoke directly in browser OR Node/Vitest tests.
 */
export function encodeFramesToGif(
  frames: GifFrameInput[],
  maxColors = 128,
): Uint8Array {
  if (frames.length === 0) {
    throw new Error('At least one frame is required to encode a GIF.');
  }

  const width = frames[0].buffer.width;
  const height = frames[0].buffer.height;
  const colors = Math.max(16, Math.min(256, maxColors));
  const gif = GIFEncoder();

  frames.forEach((frame, idx) => {
    const palette = quantize(frame.buffer.data, colors);
    const index = applyPalette(frame.buffer.data, palette);
    gif.writeFrame(index, width, height, {
      palette,
      delay: Math.max(30, Math.round(frame.delayMs)),
      repeat: idx === 0 ? 0 : undefined,
    });
  });

  gif.finish();
  return new Uint8Array(gif.bytes());
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Unable to load image: ${src}`));
    img.src = src;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  dstW: number,
  dstH: number,
  zoom = 1,
  panX = 0,
  panY = 0,
) {
  ctx.fillStyle = '#0b0c0e';
  ctx.fillRect(0, 0, dstW, dstH);
  const scale = Math.max(dstW / src.width, dstH / src.height) * zoom;
  const dw = src.width * scale;
  const dh = src.height * scale;
  const maxShiftX = Math.max(0, (dw - dstW) / 2);
  const maxShiftY = Math.max(0, (dh - dstH) / 2);
  const ox = (dstW - dw) / 2 + panX * maxShiftX;
  const oy = (dstH - dh) / 2 + panY * maxShiftY;
  ctx.drawImage(src, ox, oy, dw, dh);
}

/**
 * Generates an animated GIF Blob from either a multi-photo sequence
 * or a single edited photo using one of 7 kinetic Motion FX generators.
 */
export async function generateAnimatedGif(
  settings: GifSettings,
  photos: PhotoAsset[],
  recipes: Record<string, EditRecipe>,
  activePhoto: PhotoAsset,
  activeRecipe: EditRecipe,
  onProgress?: (pct: number) => void,
): Promise<GifResult> {
  const delayMs = Math.max(40, Math.round(1000 / Math.max(1, settings.fps)));
  const maxW = Math.max(200, Math.min(640, settings.width));
  const rawFrames: GifFrameInput[] = [];

  if (settings.mode === 'sequence') {
    const selected = settings.sequenceIds
      .map((id) => photos.find((p) => p.id === id))
      .filter((p): p is PhotoAsset => Boolean(p));
    const list = selected.length > 0 ? selected : [activePhoto];

    const firstImg = await loadImage(list[0].src);
    const ratio = firstImg.naturalHeight / Math.max(1, firstImg.naturalWidth);
    const targetW = maxW;
    const targetH = Math.max(160, Math.min(640, Math.round(targetW * ratio)));

    for (let i = 0; i < list.length; i++) {
      onProgress?.(((i + 1) / list.length) * 0.65);
      const photo = list[i];
      const img = i === 0 ? firstImg : await loadImage(photo.src);
      const rec = recipes[photo.id] ?? activeRecipe;
      const rendered = document.createElement('canvas');
      renderPhotoToCanvas(img, rendered, rec, targetW, { exif: photo.exif });

      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = targetW;
      frameCanvas.height = targetH;
      const fctx = frameCanvas.getContext('2d', { willReadFrequently: true });
      if (!fctx) continue;
      drawCover(fctx, rendered, targetW, targetH, 1, 0, 0);
      const data = fctx.getImageData(0, 0, targetW, targetH).data;
      rawFrames.push({
        buffer: { width: targetW, height: targetH, data },
        delayMs,
      });
    }
  } else {
    const img = await loadImage(activePhoto.src);
    const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
    const targetW = maxW;
    const targetH = Math.max(160, Math.min(640, Math.round(targetW * ratio)));
    const count = Math.max(4, Math.min(20, settings.frameCount));

    if (settings.motionPreset === 'ken-burns' || settings.motionPreset === 'cinematic-pan') {
      const rendered = document.createElement('canvas');
      renderPhotoToCanvas(img, rendered, activeRecipe, Math.max(targetW, 560), { exif: activePhoto.exif });

      for (let i = 0; i < count; i++) {
        onProgress?.(((i + 1) / count) * 0.65);
        const t = count === 1 ? 0 : i / (count - 1);
        const frameCanvas = document.createElement('canvas');
        frameCanvas.width = targetW;
        frameCanvas.height = targetH;
        const fctx = frameCanvas.getContext('2d', { willReadFrequently: true });
        if (!fctx) continue;

        if (settings.motionPreset === 'ken-burns') {
          drawCover(fctx, rendered, targetW, targetH, 1 + t * 0.24, Math.sin(t * Math.PI) * 0.2, 0);
        } else {
          drawCover(fctx, rendered, targetW, targetH, 1.24, -1 + t * 2, Math.sin(t * Math.PI) * 0.15);
        }
        rawFrames.push({
          buffer: { width: targetW, height: targetH, data: fctx.getImageData(0, 0, targetW, targetH).data },
          delayMs,
        });
      }
    } else if (settings.motionPreset === 'pencil-reveal' || settings.motionPreset === 'anime-morph') {
      const baseRec = cloneRecipe(activeRecipe);
      baseRec.art.mode = 'none';
      const styledRec = cloneRecipe(activeRecipe);
      styledRec.art.mode = settings.motionPreset === 'pencil-reveal' ? 'pencil' : 'anime';
      styledRec.art.intensity = 100;

      const cA = document.createElement('canvas');
      renderPhotoToCanvas(img, cA, baseRec, targetW, { exif: activePhoto.exif });
      const cB = document.createElement('canvas');
      renderPhotoToCanvas(img, cB, styledRec, targetW, { exif: activePhoto.exif });

      const w = cA.width;
      const h = cA.height;

      for (let i = 0; i < count; i++) {
        onProgress?.(((i + 1) / count) * 0.65);
        const t = count === 1 ? 1 : i / (count - 1);
        const frameCanvas = document.createElement('canvas');
        frameCanvas.width = w;
        frameCanvas.height = h;
        const fctx = frameCanvas.getContext('2d', { willReadFrequently: true });
        if (!fctx) continue;

        if (settings.motionPreset === 'pencil-reveal') {
          // Wipe reveal from left to right with crisp graphite divider line
          fctx.drawImage(cA, 0, 0);
          const wipeX = Math.round(w * t);
          if (wipeX > 0) {
            fctx.save();
            fctx.beginPath();
            fctx.rect(0, 0, wipeX, h);
            fctx.clip();
            fctx.drawImage(cB, 0, 0);
            fctx.restore();
            fctx.fillStyle = '#e5a93c';
            fctx.fillRect(Math.max(0, wipeX - 1), 0, 2, h);
          }
        } else {
          // Smooth cross-dissolve morph into Anime Cel
          fctx.drawImage(cA, 0, 0);
          fctx.globalAlpha = t;
          fctx.drawImage(cB, 0, 0);
          fctx.globalAlpha = 1;
        }
        rawFrames.push({
          buffer: { width: w, height: h, data: fctx.getImageData(0, 0, w, h).data },
          delayMs,
        });
      }
    } else {
      // Per-frame live procedural FX: sketch-boil, film-flicker, neon-pulse
      for (let i = 0; i < count; i++) {
        onProgress?.(((i + 1) / count) * 0.65);
        const t = count === 1 ? 0 : i / (count - 1);
        const rec = cloneRecipe(activeRecipe);
        if (settings.motionPreset === 'sketch-boil') {
          if (rec.art.mode === 'none') rec.art.mode = 'pencil';
          rec.art.paperGrain = Math.min(100, 35 + ((i * 19) % 45));
          rec.textures.grainAmount = Math.max(rec.textures.grainAmount, 18);
        } else if (settings.motionPreset === 'film-flicker') {
          rec.develop.exposure = activeRecipe.develop.exposure + Math.sin(i * 2.7) * 0.14;
          rec.textures.grainAmount = Math.max(rec.textures.grainAmount, 32);
          rec.textures.dustAmount = Math.max(rec.textures.dustAmount, 45);
          rec.lightRoom.lightLeakPreset = 'prism-amber';
          rec.lightRoom.lightLeakIntensity = 18 + Math.abs(Math.sin(t * Math.PI)) * 38;
        } else if (settings.motionPreset === 'neon-pulse') {
          rec.lightRoom.relightPreset = 'neon-duotone';
          rec.lightRoom.relightIntensity = 38 + Math.sin(t * Math.PI * 2) * 32;
          rec.lightRoom.relightX = 0.25 + 0.5 * (0.5 + 0.5 * Math.cos(t * Math.PI * 2));
          rec.lightRoom.relightY = 0.3 + 0.3 * Math.sin(t * Math.PI * 2);
          rec.develop.bloom = Math.max(rec.develop.bloom, 24 + Math.sin(t * Math.PI * 2) * 18);
        }
        const frameCanvas = document.createElement('canvas');
        renderPhotoToCanvas(img, frameCanvas, rec, targetW, {
          exif: activePhoto.exif,
          frameSeed: i * 17,
        });
        const fctx = frameCanvas.getContext('2d', { willReadFrequently: true });
        if (!fctx) continue;
        rawFrames.push({
          buffer: {
            width: frameCanvas.width,
            height: frameCanvas.height,
            data: fctx.getImageData(0, 0, frameCanvas.width, frameCanvas.height).data,
          },
          delayMs,
        });
      }
    }
  }

  let frames = rawFrames;
  if (settings.boomerang && rawFrames.length > 2) {
    frames = [...rawFrames, ...rawFrames.slice(1, -1).reverse()];
  }

  onProgress?.(0.8);
  const bytes = encodeFramesToGif(frames, settings.maxColors);
  const blob = new Blob([bytes as BlobPart], { type: 'image/gif' });
  const url = URL.createObjectURL(blob);
  onProgress?.(1);

  return {
    blob,
    url,
    width: frames[0].buffer.width,
    height: frames[0].buffer.height,
    frameCount: frames.length,
    byteSize: blob.size,
  };
}
