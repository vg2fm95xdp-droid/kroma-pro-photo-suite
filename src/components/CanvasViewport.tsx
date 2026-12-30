import {
  Activity,
  Clipboard,
  Copy,
  MoveHorizontal,
  Plus,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { computeWhiteBalanceFromSample } from '../engine/colorMath';
import { renderPhotoToCanvas } from '../engine/imagePipeline';
import type { EditRecipe, HistogramData, PhotoAsset } from '../types/studio';

interface CanvasViewportProps {
  photos: PhotoAsset[];
  activePhoto: PhotoAsset;
  activeRecipe: EditRecipe;
  compareMode: 'off' | 'split' | 'original';
  showHistogram: boolean;
  showCropGrid: boolean;
  eyedropperActive: boolean;
  canPasteRecipe: boolean;
  onSelectPhoto: (id: string) => void;
  onImportFiles: (files: FileList) => void;
  onToggleHistogram: () => void;
  onCopyRecipe: () => void;
  onPasteRecipe: () => void;
  onSampleWhiteBalance: (kelvin: number, tint: number) => void;
  onSourceImageReady: (img: HTMLImageElement) => void;
}

export function CanvasViewport({
  photos,
  activePhoto,
  activeRecipe,
  compareMode,
  showHistogram,
  showCropGrid,
  eyedropperActive,
  canPasteRecipe,
  onSelectPhoto,
  onImportFiles,
  onToggleHistogram,
  onCopyRecipe,
  onPasteRecipe,
  onSampleWhiteBalance,
  onSourceImageReady,
}: CanvasViewportProps) {
  const editedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageFileRef = useRef<HTMLInputElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [splitPct, setSplitPct] = useState(50);
  const [isPeeking, setIsPeeking] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [histogram, setHistogram] = useState<HistogramData | null>(null);

  // Load source image safely when active photo changes
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      imgRef.current = img;
      setLoadedSrc(activePhoto.src);
      onSourceImageReady(img);
    };
    img.src = activePhoto.src;
    return () => {
      active = false;
    };
  }, [activePhoto.src, onSourceImageReady]);

  // Render live edited preview via RAF debounce
  useEffect(() => {
    if (!loadedSrc || !imgRef.current || !editedCanvasRef.current) return;
    const img = imgRef.current;
    const handle = window.requestAnimationFrame(() => {
      if (!editedCanvasRef.current) return;
      // Preview cap keeps sliders silky smooth on mobile Safari
      const maxDim = window.innerWidth >= 960 ? 920 : 680;
      const hist = renderPhotoToCanvas(img, editedCanvasRef.current, activeRecipe, maxDim, {
        exif: activePhoto.exif,
      });
      setHistogram(hist);

      if (originalCanvasRef.current) {
        renderPhotoToCanvas(img, originalCanvasRef.current, activeRecipe, maxDim, {
          bypassEdits: true,
        });
      }
    });
    return () => window.cancelAnimationFrame(handle);
  }, [activePhoto.exif, activeRecipe, loadedSrc]);

  // Paint RGB + Luma histogram onto miniature canvas
  useEffect(() => {
    if (!showHistogram || !histogram || !histCanvasRef.current) return;
    const c = histCanvasRef.current;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);

    let maxVal = 1;
    for (let i = 4; i < 252; i++) {
      maxVal = Math.max(maxVal, histogram.r[i], histogram.g[i], histogram.b[i], histogram.luma[i]);
    }

    const drawChannel = (bins: Uint32Array, fill: string) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * w;
        const y = h - Math.min(1, bins[i] / maxVal) * (h - 2);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    ctx.globalCompositeOperation = 'screen';
    drawChannel(histogram.r, 'rgba(239, 68, 68, 0.55)');
    drawChannel(histogram.g, 'rgba(34, 197, 94, 0.52)');
    drawChannel(histogram.b, 'rgba(59, 130, 246, 0.55)');
    ctx.globalCompositeOperation = 'source-over';
    drawChannel(histogram.luma, 'rgba(243, 244, 246, 0.22)');
  }, [histogram, showHistogram]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!eyedropperActive || !originalCanvasRef.current) return;
    const canvas = editedCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * originalCanvasRef.current.width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * originalCanvasRef.current.height);
    const ctx = originalCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const px = ctx.getImageData(
      Math.max(0, Math.min(originalCanvasRef.current.width - 1, x)),
      Math.max(0, Math.min(originalCanvasRef.current.height - 1, y)),
      1,
      1,
    ).data;
    const wb = computeWhiteBalanceFromSample(px[0], px[1], px[2]);
    onSampleWhiteBalance(wb.kelvin, wb.tint);
  };

  const handleSplitDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (compareMode !== 'split') return;
    const target = e.currentTarget.parentElement;
    if (!target) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const update = (clientX: number) => {
      const rect = target.getBoundingClientRect();
      const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitPct(Math.max(4, Math.min(96, pct)));
    };
    update(e.clientX);
    const move = (ev: PointerEvent) => update(ev.clientX);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const showOriginalFull = compareMode === 'original' || isPeeking;

  return (
    <section className="viewport-section" aria-label="Live photo preview">
      <div className="viewport-stage">
        <div className="viewport-hud-top">
          <div className="viewport-hud-group">
            <button
              type="button"
              className={`btn btn-hud ${showHistogram ? 'active' : ''}`}
              aria-label="Toggle live RGB histogram"
              onClick={onToggleHistogram}
            >
              <Activity size={14} aria-hidden="true" />
              <span>Hist</span>
            </button>
            <button
              type="button"
              className="btn btn-hud"
              aria-label={zoomed ? 'Fit photo to screen' : 'Zoom in photo'}
              onClick={() => setZoomed((z) => !z)}
            >
              {zoomed ? <ZoomOut size={14} aria-hidden="true" /> : <ZoomIn size={14} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="btn btn-hud"
              aria-label="Hold to peek original"
              onPointerDown={() => setIsPeeking(true)}
              onPointerUp={() => setIsPeeking(false)}
              onPointerLeave={() => setIsPeeking(false)}
              onPointerCancel={() => setIsPeeking(false)}
            >
              {isPeeking ? 'Original' : 'Peek'}
            </button>
          </div>

          {showHistogram && histogram && (
            <div className="histogram-card" aria-label="RGB luminance histogram">
              <canvas ref={histCanvasRef} width={256} height={80} className="histogram-canvas" />
              <div className="histogram-stats">
                <span className={histogram.shadowClipPct > 3 ? 'warn' : ''}>
                  SH {histogram.shadowClipPct.toFixed(1)}%
                </span>
                <span className={histogram.highlightClipPct > 3 ? 'warn' : ''}>
                  HI {histogram.highlightClipPct.toFixed(1)}%
                </span>
              </div>
            </div>
          )}
        </div>

        <div className={`canvas-frame ${zoomed ? 'zoomed' : ''}`}>
          <canvas
            ref={editedCanvasRef}
            className={`viewport-canvas ${zoomed ? 'zoomed' : ''} ${eyedropperActive ? 'eyedropper-active' : ''}`}
            onClick={handleCanvasClick}
            aria-label={`Edited preview of ${activePhoto.name}`}
          />

          <div
            className="compare-layer"
            style={{
              opacity: showOriginalFull || compareMode === 'split' ? 1 : 0,
              clipPath:
                compareMode === 'split' && !showOriginalFull
                  ? `inset(0 ${100 - splitPct}% 0 0)`
                  : showOriginalFull
                    ? 'inset(0 0 0 0)'
                    : 'inset(0 100% 0 0)',
            }}
          >
            <canvas ref={originalCanvasRef} className="compare-canvas" aria-hidden="true" />
          </div>

          {compareMode === 'split' && !showOriginalFull && (
            <>
              <span className="compare-badge before">Before</span>
              <span className="compare-badge after">After</span>
              <div
                className="compare-handle"
                style={{ left: `${splitPct}%` }}
                onPointerDown={handleSplitDrag}
                role="slider"
                aria-label="Before and after comparison wipe"
                aria-valuemin={4}
                aria-valuemax={96}
                aria-valuenow={Math.round(splitPct)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') setSplitPct((v) => Math.max(4, v - 5));
                  if (e.key === 'ArrowRight') setSplitPct((v) => Math.min(96, v + 5));
                }}
              >
                <div className="compare-knob">
                  <MoveHorizontal size={14} aria-hidden="true" />
                </div>
              </div>
            </>
          )}

          {showCropGrid && (
            <div className="crop-grid" aria-hidden="true">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span key={idx} />
              ))}
            </div>
          )}
        </div>

        {eyedropperActive && (
          <div className="eyedropper-banner">
            Tap any neutral gray or white area on the photo to calibrate Kelvin
          </div>
        )}
      </div>

      {/* Filmstrip */}
      <div className="filmstrip-bar">
        <div className="filmstrip-scroll" role="list" aria-label="Filmstrip photos">
          {photos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              role="listitem"
              className={`filmstrip-thumb ${photo.id === activePhoto.id ? 'active' : ''}`}
              aria-label={`Select ${photo.name}`}
              onClick={() => onSelectPhoto(photo.id)}
            >
              <img src={photo.src} alt={photo.name} />
            </button>
          ))}
          <input
            ref={stageFileRef}
            type="file"
            accept="image/*"
            multiple
            className="visually-hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            className="filmstrip-thumb"
            aria-label="Add photo to filmstrip"
            onClick={() => stageFileRef.current?.click()}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="filmstrip-tools">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCopyRecipe}
            aria-label="Copy edit recipe"
            title="Copy edits"
            style={{ padding: '0.32rem 0.45rem', fontSize: '0.7rem' }}
          >
            <Copy size={13} aria-hidden="true" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onPasteRecipe}
            disabled={!canPasteRecipe}
            aria-label="Paste edit recipe"
            title="Paste edits"
            style={{ padding: '0.32rem 0.45rem', fontSize: '0.7rem' }}
          >
            <Clipboard size={13} aria-hidden="true" />
            <span>Paste</span>
          </button>
        </div>
      </div>
    </section>
  );
}
