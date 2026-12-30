import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Film,
  Mail,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { downloadBlob, formatBytes, shareFileNative } from '../engine/emailShare';
import { generateAnimatedGif } from '../engine/gifEngine';
import type {
  EditRecipe,
  GifMotionPreset,
  GifResult,
  GifSettings,
  PhotoAsset,
} from '../types/studio';
import { SliderControl } from './SliderControl';

interface GifStudioPanelProps {
  photos: PhotoAsset[];
  recipes: Record<string, EditRecipe>;
  activePhoto: PhotoAsset;
  activeRecipe: EditRecipe;
  settings: GifSettings;
  result: GifResult | null;
  onChangeSettings: (updater: (prev: GifSettings) => GifSettings) => void;
  onResultChange: (res: GifResult | null) => void;
  onEmailGif: () => void;
  onToast: (msg: string) => void;
}

const MOTION_FX: Array<{ id: GifMotionPreset; title: string; desc: string }> = [
  { id: 'pencil-reveal', title: 'Pencil Reveal', desc: 'Wipes photo to sketch' },
  { id: 'anime-morph', title: 'Anime Morph', desc: 'Blends into cel art' },
  { id: 'ken-burns', title: 'Ken Burns Zoom', desc: 'Slow cinematic zoom' },
  { id: 'cinematic-pan', title: 'Cinematic Pan', desc: 'Smooth horizontal glide' },
  { id: 'sketch-boil', title: 'Sketch Boil', desc: 'Animated paper jitter' },
  { id: 'film-flicker', title: '8mm Flicker', desc: 'Vintage dust & leak' },
  { id: 'neon-pulse', title: 'Neon Pulse', desc: 'Sweeping duotone glow' },
];

export function GifStudioPanel({
  photos,
  recipes,
  activePhoto,
  activeRecipe,
  settings,
  result,
  onChangeSettings,
  onResultChange,
  onEmailGif,
  onToast,
}: GifStudioPanelProps) {
  const [encoding, setEncoding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerate = async () => {
    setEncoding(true);
    setProgress(0.05);
    setErrorMsg(null);
    try {
      if (result?.url) URL.revokeObjectURL(result.url);
      const next = await generateAnimatedGif(
        settings,
        photos,
        recipes,
        activePhoto,
        activeRecipe,
        (p) => setProgress(p),
      );
      onResultChange(next);
      onToast(`GIF encoded (${formatBytes(next.byteSize)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to encode animated GIF.');
    } finally {
      setEncoding(false);
    }
  };

  const moveSeqItem = (index: number, delta: -1 | 1) => {
    onChangeSettings((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.sequenceIds.length) return prev;
      const next = [...prev.sequenceIds];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, sequenceIds: next };
    });
  };

  const seqItems = settings.sequenceIds
    .map((id) => photos.find((p) => p.id === id))
    .filter((p): p is PhotoAsset => Boolean(p));

  return (
    <div className="panel-stack">
      <div className="panel-header">
        <h2 className="panel-title">GIF Studio</h2>
        <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
          GIF89a Loop
        </span>
      </div>

      <div className="subtabs" role="tablist" aria-label="GIF mode">
        <button
          type="button"
          role="tab"
          aria-selected={settings.mode === 'fx'}
          className={`subtab-btn ${settings.mode === 'fx' ? 'active' : ''}`}
          onClick={() => onChangeSettings((p) => ({ ...p, mode: 'fx' }))}
        >
          Single-Photo FX
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={settings.mode === 'sequence'}
          className={`subtab-btn ${settings.mode === 'sequence' ? 'active' : ''}`}
          onClick={() => onChangeSettings((p) => ({ ...p, mode: 'sequence' }))}
        >
          Multi-Photo Sequence
        </button>
      </div>

      {settings.mode === 'fx' ? (
        <div className="art-grid" role="radiogroup" aria-label="Motion effect preset">
          {MOTION_FX.map((fx) => (
            <button
              key={fx.id}
              type="button"
              role="radio"
              aria-checked={settings.motionPreset === fx.id}
              className={`art-card ${settings.motionPreset === fx.id ? 'active' : ''}`}
              onClick={() => onChangeSettings((p) => ({ ...p, motionPreset: fx.id }))}
            >
              <span className="art-card-title">{fx.title}</span>
              <span className="art-card-desc">{fx.desc}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="control-group">
          <div className="row-split">
            <span className="section-label" style={{ marginBottom: 0 }}>
              Sequence Frames ({seqItems.length})
            </span>
            <button
              type="button"
              className="chip"
              onClick={() =>
                onChangeSettings((prev) => ({
                  ...prev,
                  sequenceIds: [...prev.sequenceIds, activePhoto.id],
                }))
              }
            >
              <Plus size={12} style={{ marginRight: 3, verticalAlign: '-2px' }} aria-hidden="true" />
              <span>Add Active</span>
            </button>
          </div>
          <div className="seq-list">
            {seqItems.map((photo, idx) => (
              <div key={`${photo.id}-${idx}`} className="seq-item">
                <img src={photo.src} alt={photo.name} />
                <span className="seq-item-name">
                  {idx + 1}. {photo.name}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  aria-label="Move frame up"
                  disabled={idx === 0}
                  onClick={() => moveSeqItem(idx, -1)}
                >
                  <ArrowUp size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  aria-label="Move frame down"
                  disabled={idx === seqItems.length - 1}
                  onClick={() => moveSeqItem(idx, 1)}
                >
                  <ArrowDown size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  aria-label="Duplicate frame"
                  onClick={() =>
                    onChangeSettings((prev) => {
                      const next = [...prev.sequenceIds];
                      next.splice(idx + 1, 0, photo.id);
                      return { ...prev, sequenceIds: next };
                    })
                  }
                >
                  <Copy size={12} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  aria-label="Remove frame"
                  disabled={seqItems.length <= 1}
                  onClick={() =>
                    onChangeSettings((prev) => ({
                      ...prev,
                      sequenceIds: prev.sequenceIds.filter((_, i) => i !== idx),
                    }))
                  }
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="control-group">
        <SliderControl
          label="Frame Rate (FPS)"
          value={settings.fps}
          min={2}
          max={18}
          step={1}
          defaultValue={10}
          unit=" fps"
          onChange={(v) => onChangeSettings((p) => ({ ...p, fps: v }))}
        />
        {settings.mode === 'fx' && (
          <SliderControl
            label="Frames"
            value={settings.frameCount}
            min={6}
            max={18}
            step={1}
            defaultValue={12}
            onChange={(v) => onChangeSettings((p) => ({ ...p, frameCount: v }))}
          />
        )}
        <SliderControl
          label="GIF Width"
          value={settings.width}
          min={240}
          max={640}
          step={40}
          defaultValue={420}
          unit=" px"
          onChange={(v) => onChangeSettings((p) => ({ ...p, width: v }))}
        />

        <div className="row-split">
          <label className="inline-check">
            <input
              type="checkbox"
              checked={settings.boomerang}
              onChange={(e) => onChangeSettings((p) => ({ ...p, boomerang: e.target.checked }))}
            />
            <span>Boomerang Loop</span>
          </label>

          <select
            aria-label="GIF color depth"
            className="select-input"
            style={{ width: 'auto', padding: '0.28rem 0.5rem', fontSize: '0.74rem' }}
            value={settings.maxColors}
            onChange={(e) => onChangeSettings((p) => ({ ...p, maxColors: Number(e.target.value) }))}
          >
            <option value={64}>64 Colors</option>
            <option value={128}>128 Colors</option>
            <option value={256}>256 Colors</option>
          </select>
        </div>
      </div>

      <button
        type="button"
        className="btn btn-primary btn-full"
        disabled={encoding}
        onClick={handleGenerate}
      >
        <Film size={15} aria-hidden="true" />
        <span>{encoding ? 'Encoding Animated GIF...' : 'Create Animated GIF'}</span>
      </button>

      {encoding && (
        <progress className="progress-bar" max={1} value={progress}>
          {Math.round(progress * 100)}%
        </progress>
      )}

      {errorMsg && (
        <p className="status-note" role="alert" style={{ color: 'var(--danger)' }}>
          {errorMsg}
        </p>
      )}

      {result && (
        <div className="gif-preview-card">
          <img src={result.url} alt="Encoded animated GIF preview" className="gif-preview-img" />
          <div className="gif-stats-row">
            <span>
              {result.width}×{result.height}px
            </span>
            <span>{result.frameCount} frames</span>
            <span>{formatBytes(result.byteSize)}</span>
          </div>
          <div className="grid-2">
            <button
              type="button"
              className="btn"
              onClick={() => {
                downloadBlob(result.blob, `${activePhoto.name.toLowerCase().replace(/\s+/g, '-')}.gif`);
                onToast('GIF downloaded');
              }}
            >
              <Download size={14} aria-hidden="true" />
              <span>Save GIF</span>
            </button>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const outcome = await shareFileNative({
                  blob: result.blob,
                  filename: `${activePhoto.name.toLowerCase().replace(/\s+/g, '-')}.gif`,
                  title: `${activePhoto.name} (GIF)`,
                  text: 'Created with Kroma Pro',
                });
                if (outcome === 'unsupported') {
                  downloadBlob(result.blob, `${activePhoto.name.toLowerCase().replace(/\s+/g, '-')}.gif`);
                  onToast('Saved GIF locally');
                }
              }}
            >
              <Share2 size={14} aria-hidden="true" />
              <span>Share</span>
            </button>
          </div>
          <button type="button" className="btn btn-primary btn-full" onClick={onEmailGif}>
            <Mail size={14} aria-hidden="true" />
            <span>Send GIF via Email</span>
          </button>
        </div>
      )}
    </div>
  );
}
