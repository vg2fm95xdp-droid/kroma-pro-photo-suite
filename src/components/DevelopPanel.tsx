import { FlipHorizontal2, FlipVertical2, RotateCw, Wand2 } from 'lucide-react';
import { useState } from 'react';
import type {
  AspectPreset,
  CurveChannel,
  CurvePoint,
  EditRecipe,
  FrameStyle,
  HSLChannelKey,
  WatermarkPosition,
} from '../types/studio';
import { SliderControl } from './SliderControl';
import { ToneCurveEditor } from './ToneCurveEditor';

interface DevelopPanelProps {
  recipe: EditRecipe;
  onUpdate: (updater: (prev: EditRecipe) => EditRecipe, recordHistory?: boolean) => void;
  onSnapshot: () => void;
  onAutoEnhance: () => void;
  onCropTabActive: (active: boolean) => void;
}

const HSL_SWATCHES: Array<{ key: HSLChannelKey; label: string; color: string }> = [
  { key: 'red', label: 'Red', color: '#ef4444' },
  { key: 'orange', label: 'Orange', color: '#f97316' },
  { key: 'yellow', label: 'Yellow', color: '#eab308' },
  { key: 'green', label: 'Green', color: '#22c55e' },
  { key: 'aqua', label: 'Aqua', color: '#06b6d4' },
  { key: 'blue', label: 'Blue', color: '#3b82f6' },
  { key: 'purple', label: 'Purple', color: '#94a3b8' },
  { key: 'magenta', label: 'Magenta', color: '#ec4899' },
];

const ASPECTS: Array<{ id: AspectPreset; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '3:4', label: '3:4' },
  { id: '9:16', label: '9:16' },
  { id: '16:9', label: '16:9' },
  { id: '3:2', label: '3:2' },
  { id: '2.39:1', label: '2.39:1' },
];

const FRAMES: Array<{ id: FrameStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'gallery-white', label: 'Gallery White' },
  { id: 'obsidian', label: 'Obsidian' },
  { id: 'archival-cream', label: 'Archival Cream' },
  { id: 'polaroid', label: 'Instant Frame' },
  { id: 'exif-strip', label: 'EXIF Print' },
];

export function DevelopPanel({
  recipe,
  onUpdate,
  onSnapshot,
  onAutoEnhance,
  onCropTabActive,
}: DevelopPanelProps) {
  const [sub, setSub] = useState<'light' | 'curve' | 'color' | 'detail' | 'crop'>('light');
  const [hslKey, setHslKey] = useState<HSLChannelKey>('orange');

  const switchSub = (next: typeof sub) => {
    setSub(next);
    onCropTabActive(next === 'crop');
  };

  const setDev = <K extends keyof EditRecipe['develop']>(key: K, val: number) => {
    onUpdate((prev) => ({ ...prev, develop: { ...prev.develop, [key]: val } }), false);
  };

  const setCurve = (channel: CurveChannel, points: CurvePoint[], recordHistory = false) => {
    onUpdate((prev) => ({ ...prev, curves: { ...prev.curves, [channel]: points } }), recordHistory);
  };

  const activeHsl = recipe.hsl[hslKey];

  return (
    <div className="panel-stack">
      <div className="panel-header">
        <h2 className="panel-title">Develop</h2>
        <button type="button" className="btn" onClick={onAutoEnhance}>
          <Wand2 size={14} aria-hidden="true" />
          <span>Auto</span>
        </button>
      </div>

      <div className="subtabs" role="tablist" aria-label="Develop sections">
        {(
          [
            ['light', 'Light'],
            ['curve', 'Curve'],
            ['color', 'Color'],
            ['detail', 'Detail'],
            ['crop', 'Crop & Frame'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={sub === id}
            className={`subtab-btn ${sub === id ? 'active' : ''}`}
            onClick={() => switchSub(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {sub === 'light' && (
        <div className="control-group">
          <SliderControl
            label="Exposure"
            value={recipe.develop.exposure}
            min={-2}
            max={2}
            step={0.05}
            decimals={2}
            unit=" EV"
            onDragStart={onSnapshot}
            onChange={(v) => setDev('exposure', v)}
          />
          <SliderControl
            label="Contrast"
            value={recipe.develop.contrast}
            min={-100}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('contrast', v)}
          />
          <SliderControl
            label="Highlights"
            value={recipe.develop.highlights}
            min={-100}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('highlights', v)}
          />
          <SliderControl
            label="Shadows"
            value={recipe.develop.shadows}
            min={-100}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('shadows', v)}
          />
          <SliderControl
            label="Whites"
            value={recipe.develop.whites}
            min={-100}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('whites', v)}
          />
          <SliderControl
            label="Blacks"
            value={recipe.develop.blacks}
            min={-100}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('blacks', v)}
          />
        </div>
      )}

      {sub === 'curve' && (
        <ToneCurveEditor
          curves={recipe.curves}
          onChange={setCurve}
          onCommitStart={onSnapshot}
        />
      )}

      {sub === 'color' && (
        <>
          <div className="control-group">
            <SliderControl
              label="Vibrance"
              value={recipe.develop.vibrance}
              min={-100}
              max={100}
              onDragStart={onSnapshot}
              onChange={(v) => setDev('vibrance', v)}
            />
            <SliderControl
              label="Saturation"
              value={recipe.develop.saturation}
              min={-100}
              max={100}
              onDragStart={onSnapshot}
              onChange={(v) => setDev('saturation', v)}
            />
          </div>

          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>
              8-Channel HSL Mixer — {hslKey.toUpperCase()}
            </div>
            <div className="hsl-channels" role="radiogroup" aria-label="HSL color band">
              {HSL_SWATCHES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  role="radio"
                  aria-checked={hslKey === s.key}
                  aria-label={`${s.label} channel`}
                  className={`hsl-dot ${hslKey === s.key ? 'active' : ''}`}
                  style={{ '--swatch': s.color } as React.CSSProperties}
                  onClick={() => setHslKey(s.key)}
                >
                  <span />
                </button>
              ))}
            </div>
            <SliderControl
              label="Hue Shift"
              value={activeHsl.h}
              min={-100}
              max={100}
              onDragStart={onSnapshot}
              onChange={(v) =>
                onUpdate(
                  (prev) => ({ ...prev, hsl: { ...prev.hsl, [hslKey]: { ...prev.hsl[hslKey], h: v } } }),
                  false,
                )
              }
            />
            <SliderControl
              label="Saturation"
              value={activeHsl.s}
              min={-100}
              max={100}
              onDragStart={onSnapshot}
              onChange={(v) =>
                onUpdate(
                  (prev) => ({ ...prev, hsl: { ...prev.hsl, [hslKey]: { ...prev.hsl[hslKey], s: v } } }),
                  false,
                )
              }
            />
            <SliderControl
              label="Luminance"
              value={activeHsl.l}
              min={-100}
              max={100}
              onDragStart={onSnapshot}
              onChange={(v) =>
                onUpdate(
                  (prev) => ({ ...prev, hsl: { ...prev.hsl, [hslKey]: { ...prev.hsl[hslKey], l: v } } }),
                  false,
                )
              }
            />
          </div>
        </>
      )}

      {sub === 'detail' && (
        <div className="control-group">
          <SliderControl
            label="Clarity"
            value={recipe.develop.clarity}
            min={-100}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('clarity', v)}
          />
          <SliderControl
            label="Sharpen"
            value={recipe.develop.sharpen}
            min={0}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('sharpen', v)}
          />
          <SliderControl
            label="Dehaze"
            value={recipe.develop.dehaze}
            min={-100}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('dehaze', v)}
          />
          <SliderControl
            label="Noise Reduction"
            value={recipe.develop.denoise}
            min={0}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('denoise', v)}
          />
          <SliderControl
            label="Optical Bloom"
            value={recipe.develop.bloom}
            min={0}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('bloom', v)}
          />
          <SliderControl
            label="Vignette"
            value={recipe.develop.vignette}
            min={-100}
            max={100}
            onDragStart={onSnapshot}
            onChange={(v) => setDev('vignette', v)}
          />
        </div>
      )}

      {sub === 'crop' && (
        <>
          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Aspect Ratio</div>
            <div className="chip-row">
              {ASPECTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`chip ${recipe.crop.aspect === a.id ? 'active' : ''}`}
                  onClick={() =>
                    onUpdate((prev) => ({ ...prev, crop: { ...prev.crop, aspect: a.id } }))
                  }
                >
                  {a.label}
                </button>
              ))}
            </div>

            <SliderControl
              label="Straighten"
              value={recipe.crop.straighten}
              min={-45}
              max={45}
              step={0.5}
              decimals={1}
              unit="°"
              onDragStart={onSnapshot}
              onChange={(v) =>
                onUpdate((prev) => ({ ...prev, crop: { ...prev.crop, straighten: v } }), false)
              }
            />

            <div className="row-gap">
              <button
                type="button"
                className="btn"
                style={{ flex: 1 }}
                onClick={() =>
                  onUpdate((prev) => ({
                    ...prev,
                    crop: { ...prev.crop, rotate90: (prev.crop.rotate90 + 1) % 4 },
                  }))
                }
              >
                <RotateCw size={14} aria-hidden="true" />
                <span>Rotate 90°</span>
              </button>
              <button
                type="button"
                className={`btn ${recipe.crop.flipH ? 'active' : ''}`}
                aria-label="Flip horizontal"
                onClick={() =>
                  onUpdate((prev) => ({ ...prev, crop: { ...prev.crop, flipH: !prev.crop.flipH } }))
                }
              >
                <FlipHorizontal2 size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`btn ${recipe.crop.flipV ? 'active' : ''}`}
                aria-label="Flip vertical"
                onClick={() =>
                  onUpdate((prev) => ({ ...prev, crop: { ...prev.crop, flipV: !prev.crop.flipV } }))
                }
              >
                <FlipVertical2 size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Studio Frame</div>
            <div className="chip-row">
              {FRAMES.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`chip ${recipe.crop.frameStyle === f.id ? 'active' : ''}`}
                  onClick={() =>
                    onUpdate((prev) => ({ ...prev, crop: { ...prev.crop, frameStyle: f.id } }))
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
            {recipe.crop.frameStyle !== 'none' && (
              <SliderControl
                label="Border Width"
                value={recipe.crop.frameWidth}
                min={8}
                max={100}
                defaultValue={40}
                onDragStart={onSnapshot}
                onChange={(v) =>
                  onUpdate((prev) => ({ ...prev, crop: { ...prev.crop, frameWidth: v } }), false)
                }
              />
            )}
          </div>

          <div className="control-group">
            <div className="row-split">
              <div className="section-label" style={{ marginBottom: 0 }}>Watermark Stamp</div>
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={recipe.watermark.enabled}
                  onChange={(e) =>
                    onUpdate((prev) => ({
                      ...prev,
                      watermark: { ...prev.watermark, enabled: e.target.checked },
                    }))
                  }
                />
                <span>Enable</span>
              </label>
            </div>
            {recipe.watermark.enabled && (
              <>
                <div className="field">
                  <label htmlFor="wm-text">Signature Text</label>
                  <input
                    id="wm-text"
                    type="text"
                    className="text-input"
                    value={recipe.watermark.text}
                    onChange={(e) =>
                      onUpdate(
                        (prev) => ({ ...prev, watermark: { ...prev.watermark, text: e.target.value } }),
                        false,
                      )
                    }
                  />
                </div>
                <div className="chip-row">
                  {(
                    [
                      ['bottom-right', 'Bottom R'],
                      ['bottom-center', 'Center'],
                      ['bottom-left', 'Bottom L'],
                      ['top-right', 'Top R'],
                    ] as Array<[WatermarkPosition, string]>
                  ).map(([pos, label]) => (
                    <button
                      key={pos}
                      type="button"
                      className={`chip ${recipe.watermark.position === pos ? 'active' : ''}`}
                      onClick={() =>
                        onUpdate((prev) => ({
                          ...prev,
                          watermark: { ...prev.watermark, position: pos },
                        }))
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <SliderControl
                  label="Opacity"
                  value={recipe.watermark.opacity}
                  min={10}
                  max={100}
                  defaultValue={68}
                  unit="%"
                  onDragStart={onSnapshot}
                  onChange={(v) =>
                    onUpdate((prev) => ({ ...prev, watermark: { ...prev.watermark, opacity: v } }), false)
                  }
                />
                <SliderControl
                  label="Size"
                  value={recipe.watermark.size}
                  min={10}
                  max={48}
                  defaultValue={20}
                  onDragStart={onSnapshot}
                  onChange={(v) =>
                    onUpdate((prev) => ({ ...prev, watermark: { ...prev.watermark, size: v } }), false)
                  }
                />
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
