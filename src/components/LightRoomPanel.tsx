import { Pipette } from 'lucide-react';
import { useState } from 'react';
import { KELVIN_PRESETS } from '../data/presets';
import type {
  EditRecipe,
  LightLeakPreset,
  RelightPreset,
  SurfaceTexturePreset,
  TextureBlendMode,
} from '../types/studio';
import { SliderControl } from './SliderControl';

interface LightRoomPanelProps {
  recipe: EditRecipe;
  eyedropperActive: boolean;
  onToggleEyedropper: () => void;
  onUpdate: (updater: (prev: EditRecipe) => EditRecipe, recordHistory?: boolean) => void;
  onSnapshot: () => void;
}

const RELIGHT_PRESETS: Array<{ id: RelightPreset; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'golden-rim', label: 'Golden Rim' },
  { id: 'studio-key', label: 'Studio Key' },
  { id: 'neon-duotone', label: 'Duotone Glow' },
  { id: 'window-beam', label: 'Window Beam' },
  { id: 'spotlight', label: 'Spotlight' },
];

const LIGHT_LEAKS: Array<{ id: LightLeakPreset; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'prism-amber', label: 'Prism Amber' },
  { id: 'crimson-edge', label: 'Crimson Edge' },
  { id: 'sunburst', label: 'Sunburst' },
  { id: 'rainbow-flare', label: 'Rainbow Flare' },
  { id: 'anamorphic-streak', label: 'Anamorphic' },
];

const SURFACES: Array<{ id: SurfaceTexturePreset; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'cotton-paper', label: 'Cotton Paper' },
  { id: 'canvas', label: 'Woven Canvas' },
  { id: 'newsprint', label: 'Newsprint' },
  { id: 'bokeh', label: 'Soft Bokeh' },
  { id: 'frost', label: 'Edge Frost' },
];

const BLENDS: Array<{ id: TextureBlendMode; label: string }> = [
  { id: 'overlay', label: 'Overlay' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'screen', label: 'Screen' },
  { id: 'multiply', label: 'Multiply' },
];

export function LightRoomPanel({
  recipe,
  eyedropperActive,
  onToggleEyedropper,
  onUpdate,
  onSnapshot,
}: LightRoomPanelProps) {
  const [sub, setSub] = useState<'temp' | 'studio' | 'split' | 'textures'>('temp');

  const setLr = <K extends keyof EditRecipe['lightRoom']>(
    key: K,
    val: EditRecipe['lightRoom'][K],
    recordHistory = false,
  ) => {
    onUpdate((prev) => ({ ...prev, lightRoom: { ...prev.lightRoom, [key]: val } }), recordHistory);
  };

  const setTex = <K extends keyof EditRecipe['textures']>(
    key: K,
    val: EditRecipe['textures'][K],
    recordHistory = false,
  ) => {
    onUpdate((prev) => ({ ...prev, textures: { ...prev.textures, [key]: val } }), recordHistory);
  };

  const updateLightPos = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ly = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    onUpdate(
      (prev) => ({ ...prev, lightRoom: { ...prev.lightRoom, relightX: lx, relightY: ly } }),
      false,
    );
  };

  return (
    <div className="panel-stack">
      <div className="panel-header">
        <h2 className="panel-title">Light Room</h2>
        <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent-amber)' }}>
          {Math.round(recipe.lightRoom.kelvin)}K
        </span>
      </div>

      <div className="subtabs" role="tablist" aria-label="Light room sections">
        {(
          [
            ['temp', 'Temperature'],
            ['studio', 'Studio Light'],
            ['split', 'Split Tone'],
            ['textures', 'Textures'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={sub === id}
            className={`subtab-btn ${sub === id ? 'active' : ''}`}
            onClick={() => setSub(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {sub === 'temp' && (
        <div className="control-group">
          <div className="row-split">
            <span className="section-label" style={{ marginBottom: 0 }}>White Balance</span>
            <button
              type="button"
              className={`chip ${eyedropperActive ? 'active' : ''}`}
              onClick={onToggleEyedropper}
            >
              <Pipette size={12} style={{ marginRight: 4, verticalAlign: '-2px' }} aria-hidden="true" />
              <span>{eyedropperActive ? 'Sampling...' : 'Eyedropper'}</span>
            </button>
          </div>

          <SliderControl
            label="Temperature"
            value={recipe.lightRoom.kelvin}
            min={2000}
            max={10000}
            step={50}
            defaultValue={5500}
            unit=" K"
            trackVariant="kelvin"
            onDragStart={onSnapshot}
            onChange={(v) => setLr('kelvin', v)}
          />
          <SliderControl
            label="Tint (Green / Magenta)"
            value={recipe.lightRoom.tint}
            min={-100}
            max={100}
            trackVariant="tint"
            onDragStart={onSnapshot}
            onChange={(v) => setLr('tint', v)}
          />

          <div className="section-label" style={{ marginTop: '0.25rem', marginBottom: 0 }}>
            Kelvin Presets
          </div>
          <div className="chip-row">
            {KELVIN_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className={`chip ${Math.abs(recipe.lightRoom.kelvin - p.kelvin) < 60 ? 'active' : ''}`}
                onClick={() =>
                  onUpdate((prev) => ({
                    ...prev,
                    lightRoom: { ...prev.lightRoom, kelvin: p.kelvin, tint: p.tint },
                  }))
                }
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {sub === 'studio' && (
        <>
          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Directional Relight</div>
            <div className="chip-row">
              {RELIGHT_PRESETS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`chip ${recipe.lightRoom.relightPreset === r.id ? 'active' : ''}`}
                  onClick={() =>
                    onUpdate((prev) => ({
                      ...prev,
                      lightRoom: {
                        ...prev.lightRoom,
                        relightPreset: r.id,
                        relightIntensity:
                          r.id === 'none' ? 0 : prev.lightRoom.relightIntensity || 55,
                      },
                    }))
                  }
                >
                  {r.label}
                </button>
              ))}
            </div>

            {recipe.lightRoom.relightPreset !== 'none' && (
              <>
                <div className="section-label" style={{ marginBottom: 0 }}>
                  Drag Light Origin
                </div>
                <div
                  className="relight-pad"
                  role="application"
                  aria-label="Drag to reposition studio light source"
                  style={
                    {
                      '--lx': `${Math.round(recipe.lightRoom.relightX * 100)}%`,
                      '--ly': `${Math.round(recipe.lightRoom.relightY * 100)}%`,
                    } as React.CSSProperties
                  }
                  onPointerDown={(e) => {
                    onSnapshot();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateLightPos(e);
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons === 1) updateLightPos(e);
                  }}
                >
                  <span className="relight-dot" aria-hidden="true" />
                </div>
                <SliderControl
                  label="Intensity"
                  value={recipe.lightRoom.relightIntensity}
                  min={0}
                  max={100}
                  unit="%"
                  onDragStart={onSnapshot}
                  onChange={(v) => setLr('relightIntensity', v)}
                />
                <SliderControl
                  label="Light Warmth"
                  value={recipe.lightRoom.relightWarmth}
                  min={-100}
                  max={100}
                  defaultValue={25}
                  trackVariant="kelvin"
                  onDragStart={onSnapshot}
                  onChange={(v) => setLr('relightWarmth', v)}
                />
              </>
            )}
          </div>

          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Optical Light Leaks</div>
            <div className="chip-row">
              {LIGHT_LEAKS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={`chip ${recipe.lightRoom.lightLeakPreset === l.id ? 'active' : ''}`}
                  onClick={() =>
                    onUpdate((prev) => ({
                      ...prev,
                      lightRoom: {
                        ...prev.lightRoom,
                        lightLeakPreset: l.id,
                        lightLeakIntensity:
                          l.id === 'none' ? 0 : prev.lightRoom.lightLeakIntensity || 48,
                      },
                    }))
                  }
                >
                  {l.label}
                </button>
              ))}
            </div>
            {recipe.lightRoom.lightLeakPreset !== 'none' && (
              <SliderControl
                label="Leak Strength"
                value={recipe.lightRoom.lightLeakIntensity}
                min={0}
                max={100}
                unit="%"
                onDragStart={onSnapshot}
                onChange={(v) => setLr('lightLeakIntensity', v)}
              />
            )}
          </div>
        </>
      )}

      {sub === 'split' && (
        <div className="panel-stack">
          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Highlights Grade</div>
            <SliderControl
              label="Hue"
              value={recipe.lightRoom.splitHighlightsHue}
              min={0}
              max={360}
              defaultValue={42}
              unit="°"
              trackVariant="hue"
              onDragStart={onSnapshot}
              onChange={(v) => setLr('splitHighlightsHue', v)}
            />
            <SliderControl
              label="Saturation"
              value={recipe.lightRoom.splitHighlightsSat}
              min={0}
              max={100}
              unit="%"
              onDragStart={onSnapshot}
              onChange={(v) => setLr('splitHighlightsSat', v)}
            />
          </div>

          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Midtones Grade</div>
            <SliderControl
              label="Hue"
              value={recipe.lightRoom.splitMidtonesHue}
              min={0}
              max={360}
              defaultValue={28}
              unit="°"
              trackVariant="hue"
              onDragStart={onSnapshot}
              onChange={(v) => setLr('splitMidtonesHue', v)}
            />
            <SliderControl
              label="Saturation"
              value={recipe.lightRoom.splitMidtonesSat}
              min={0}
              max={100}
              unit="%"
              onDragStart={onSnapshot}
              onChange={(v) => setLr('splitMidtonesSat', v)}
            />
          </div>

          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Shadows Grade</div>
            <SliderControl
              label="Hue"
              value={recipe.lightRoom.splitShadowsHue}
              min={0}
              max={360}
              defaultValue={215}
              unit="°"
              trackVariant="hue"
              onDragStart={onSnapshot}
              onChange={(v) => setLr('splitShadowsHue', v)}
            />
            <SliderControl
              label="Saturation"
              value={recipe.lightRoom.splitShadowsSat}
              min={0}
              max={100}
              unit="%"
              onDragStart={onSnapshot}
              onChange={(v) => setLr('splitShadowsSat', v)}
            />
            <SliderControl
              label="Zone Balance"
              value={recipe.lightRoom.splitBalance}
              min={-100}
              max={100}
              onDragStart={onSnapshot}
              onChange={(v) => setLr('splitBalance', v)}
            />
          </div>
        </div>
      )}

      {sub === 'textures' && (
        <>
          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Analog Film Grain &amp; Dust</div>
            <SliderControl
              label="Film Grain"
              value={recipe.textures.grainAmount}
              min={0}
              max={100}
              unit="%"
              onDragStart={onSnapshot}
              onChange={(v) => setTex('grainAmount', v)}
            />
            <SliderControl
              label="Grain Size"
              value={recipe.textures.grainSize}
              min={1}
              max={3}
              step={0.2}
              decimals={1}
              defaultValue={1.4}
              onDragStart={onSnapshot}
              onChange={(v) => setTex('grainSize', v)}
            />
            <SliderControl
              label="Dust &amp; Scratches"
              value={recipe.textures.dustAmount}
              min={0}
              max={100}
              unit="%"
              onDragStart={onSnapshot}
              onChange={(v) => setTex('dustAmount', v)}
            />
          </div>

          <div className="control-group">
            <div className="section-label" style={{ marginBottom: 0 }}>Surface Texture Overlay</div>
            <div className="chip-row">
              {SURFACES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`chip ${recipe.textures.surfacePreset === s.id ? 'active' : ''}`}
                  onClick={() =>
                    onUpdate((prev) => ({
                      ...prev,
                      textures: {
                        ...prev.textures,
                        surfacePreset: s.id,
                        surfaceOpacity:
                          s.id === 'none' ? 0 : prev.textures.surfaceOpacity || 42,
                      },
                    }))
                  }
                >
                  {s.label}
                </button>
              ))}
            </div>
            {recipe.textures.surfacePreset !== 'none' && (
              <>
                <SliderControl
                  label="Texture Opacity"
                  value={recipe.textures.surfaceOpacity}
                  min={0}
                  max={100}
                  unit="%"
                  onDragStart={onSnapshot}
                  onChange={(v) => setTex('surfaceOpacity', v)}
                />
                <div className="chip-row">
                  {BLENDS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className={`chip ${recipe.textures.surfaceBlend === b.id ? 'active' : ''}`}
                      onClick={() => setTex('surfaceBlend', b.id, true)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
