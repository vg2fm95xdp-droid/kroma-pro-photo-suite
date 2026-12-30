import type { ExifMetadata } from '../types/studio';

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    if (offset + i >= view.byteLength) break;
    const c = view.getUint8(offset + i);
    if (c === 0) break;
    out += String.fromCharCode(c);
  }
  return out.trim();
}

function readTagString(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  littleEndian: boolean,
): string {
  const count = view.getUint32(entryOffset + 4, littleEndian);
  const valueOffset =
    count <= 4 ? entryOffset + 8 : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  return readAscii(view, valueOffset, count);
}

function readTagRational(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  littleEndian: boolean,
): number | null {
  const ptr = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  if (ptr + 8 > view.byteLength) return null;
  const num = view.getUint32(ptr, littleEndian);
  const den = view.getUint32(ptr + 4, littleEndian);
  if (den === 0) return null;
  return num / den;
}

function readIfd(
  view: DataView,
  tiffStart: number,
  ifdOffset: number,
  littleEndian: boolean,
  out: Partial<ExifMetadata>,
): number | null {
  if (ifdOffset + 2 > view.byteLength) return null;
  const entries = view.getUint16(ifdOffset, littleEndian);
  let exifIfdPtr: number | null = null;

  for (let i = 0; i < entries; i++) {
    const entry = ifdOffset + 2 + i * 12;
    if (entry + 12 > view.byteLength) break;
    const tag = view.getUint16(entry, littleEndian);
    const type = view.getUint16(entry + 2, littleEndian);

    if (tag === 0x010f && type === 2) {
      out.make = readTagString(view, tiffStart, entry, littleEndian);
    } else if (tag === 0x0110 && type === 2) {
      out.model = readTagString(view, tiffStart, entry, littleEndian);
    } else if (tag === 0x0131 && type === 2) {
      out.software = readTagString(view, tiffStart, entry, littleEndian);
    } else if (tag === 0x0132 && type === 2 && !out.dateTime) {
      out.dateTime = readTagString(view, tiffStart, entry, littleEndian);
    } else if (tag === 0x9003 && type === 2) {
      out.dateTime = readTagString(view, tiffStart, entry, littleEndian);
    } else if (tag === 0xa434 && type === 2) {
      out.lensModel = readTagString(view, tiffStart, entry, littleEndian);
    } else if (tag === 0x829a && type === 5) {
      const val = readTagRational(view, tiffStart, entry, littleEndian);
      if (val && val > 0) {
        out.exposureTime = val < 1 ? `1/${Math.round(1 / val)}s` : `${val.toFixed(1)}s`;
      }
    } else if (tag === 0x829d && type === 5) {
      const val = readTagRational(view, tiffStart, entry, littleEndian);
      if (val && val > 0) {
        out.fNumber = `f/${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}`;
      }
    } else if (tag === 0x8827 && type === 3) {
      const iso = view.getUint16(entry + 8, littleEndian);
      if (iso > 0) out.iso = `ISO ${iso}`;
    } else if (tag === 0x920a && type === 5) {
      const val = readTagRational(view, tiffStart, entry, littleEndian);
      if (val && val > 0) {
        out.focalLength = `${Math.round(val)} mm`;
      }
    } else if (tag === 0x8769 && type === 4) {
      exifIfdPtr = tiffStart + view.getUint32(entry + 8, littleEndian);
    } else if (tag === 0x8825) {
      out.hasGps = true;
    }
  }
  return exifIfdPtr;
}

/**
 * Parses binary JPEG APP1 EXIF headers into structured camera metadata.
 * Non-JPEG or metadata-free buffers return base dimension metadata safely.
 */
export function parseExifFromJpeg(
  buffer: ArrayBuffer,
  fallback: Pick<ExifMetadata, 'width' | 'height' | 'fileSize' | 'mimeType'>,
): ExifMetadata {
  const result: ExifMetadata = {
    width: fallback.width,
    height: fallback.height,
    fileSize: fallback.fileSize,
    mimeType: fallback.mimeType,
    hasGps: false,
  };

  if (buffer.byteLength < 12) return result;
  const view = new DataView(buffer);

  // Check JPEG SOI marker (0xFFD8)
  if (view.getUint16(0, false) !== 0xffd8) return result;

  let offset = 2;
  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset, false);
    if (marker === 0xffda || marker === 0xffd9) break;
    const length = view.getUint16(offset + 2, false);
    if (length < 2) break;

    if (marker === 0xffe1 && offset + 10 < view.byteLength) {
      const header = readAscii(view, offset + 4, 6);
      if (header === 'Exif') {
        const tiffStart = offset + 10;
        const endianMark = view.getUint16(tiffStart, false);
        const littleEndian = endianMark === 0x4949;
        if (!littleEndian && endianMark !== 0x4d4d) return result;

        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const exifPtr = readIfd(view, tiffStart, tiffStart + firstIfdOffset, littleEndian, result);
        if (exifPtr) {
          readIfd(view, tiffStart, exifPtr, littleEndian, result);
        }
        return result;
      }
    }
    offset += 2 + length;
  }

  return result;
}
