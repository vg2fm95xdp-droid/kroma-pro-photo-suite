import { Film } from 'lucide-react';
import type { ArtMode, EditRecipe, GifMotionPreset } from '../types/studio';
import { SliderControl } from './SliderControl';

interface ArtStudioPanelProps {
  recipe: EditRecipe;
  onUpdate: (updater: (prev: EditRecipe) => EditRecipe, recordHistory?: boolean) => void;
  onSnapshot: () => void;
  onAnimateAsGif: (preset: GifMotionPreset) => void;
}

const ART_MODES: Array<{ id: ArtMode; title: string; desc: string }> = [
  { id: 'none', title: 'Original', desc: 'True photograph' },
  { id: 'pencil', title: 'Graphite Pencil', desc: 'Cross-hatch sketch & paper' },
  { id: 'charcoal', title: 'Charcoal', desc: 'Bold dark smudged strokes' },
  { id: 'color-pencil', title: 'Color Pencil', desc: 'Pigment strokes on tooth' },
  { id: 'anime', title: 'Anime Cel', desc: 'Smooth shading & ink lines' },
  { id: 'manga', title: 'Manga Tone', desc: 'Halftone screentone ink' },
  { id: 'comic', title: 'Comic Pop', desc: 'Posterized ink & dots' },
  { id: 'watercolor', title: 'Watercolor', desc: 'Soft wet-edge wash' },
];

export function ArtStudioPanel({
  recipe,
  onUpdate,
  onSnapshot,
  onAnimateAsGif,
}: ArtStudioPanelProps) {
  const art = recipe.art;
  const setArt = <K extends keyof EditRecipe['art']>(key: K, val: EditRecipe['art'][K]) => {
    onUpdate((prev) => ({ ...prev, art: { ...prev.art, [key]: val } }), false);
  };

  const isSketch = art.mode === 'pencil' || art.mode === 'charcoal' || art.mode === 'color-pencil';
  const isCel = art.mode === 'anime' || art.mode === 'comic' || art.mode === 'watercolor';

  return (
    <div className="panel-stack">
      <div className="panel-header">
        <h2 className="panel-title">Art Studio</h2>
        {art.mode !== 'none' && (
          <button
            type="button"
            className="chip"
            onClick={() => onUpdate((prev) => ({ ...prev, art: { ...prev.art, mode: 'none' } }))}
          >
            Disable
          </button>
        )}
      </div>

      <p className="panel-desc">
        Transform photographs into hand-drawn graphite sketches, charcoal studies, manga screentones, or cel-shaded anime illustrations directly on device.
      </p>

      <div className="art-grid" role="radiogroup" aria-label="Art illustration styles">
        {ART_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={art.mode === m.id}
            className={`art-card ${art.mode === m.id ? 'active' : ''}`}
            onClick={() =>
              onUpdate((prev) => ({
                ...prev,
                art: { ...prev.art, mode: m.id, intensity: m.id === 'none' ? 100 : prev.art.intensity || 100 },
              }))
            }
          >
            <span className="art-card-title">{m.title}</span>
            <span className="art-card-desc">{m.desc}</span>
          </button>
        ))}
      </div>

      {art.mode !== 'none' && (
        <div className="control-group">
          <SliderControl
            label="Style Strength"
            value={art.intensity}
            min={0}
            max={100}
            defaultValue={100}
            unit="%"
            onDragStart={onSnapshot}
            onChange={(v) => setArt('intensity', v)}
          />
          {isSketch && (
            <SliderControl
              label="Stroke Detail"
              value={art.strokeDetail}
              min={5}
              max={100}
              defaultValue={52}
              onDragStart={onSnapshot}
              onChange={(v) => setArt('strokeDetail', v)}
            />
          )}
          <SliderControl
            label="Ink Outline"
            value={art.inkOutline}
            min={0}
            max={100}
            defaultValue={55}
            onDragStart={onSnapshot}
            onChange={(v) => setArt('inkOutline', v)}
          />
          {(art.mode === 'pencil' || art.mode === 'color-pencil' || art.mode === 'watercolor') && (
            <SliderControl
              label="Color Wash"
              value={art.colorWash}
              min={0}
              max={100}
              defaultValue={20}
              unit="%"
              onDragStart={onSnapshot}
              onChange={(v) => setArt('colorWash', v)}
            />
          )}
          {isCel && art.mode !== 'watercolor' && (
            <SliderControl
              label="Shading Levels"
              value={art.colorLevels}
              min={2}
              max={12}
              step={1}
              defaultValue={5}
              onDragStart={onSnapshot}
              onChange={(v) => setArt('colorLevels', v)}
            />
          )}
          <SliderControl
            label="Paper Tooth"
            value={art.paperGrain}
            min={0}
            max={100}
            defaultValue={35}
            unit="%"
            onDragStart={onSnapshot}
            onChange={(v) => setArt('paperGrain', v)}
          />
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary btn-full"
        onClick={() => onAnimateAsGif(isCel ? 'anime-morph' : 'pencil-reveal')}
      >
        <Film size={15} aria-hidden="true" />
        <span>
          {isCel ? 'Animate Photo → Anime GIF' : 'Animate Photo → Pencil GIF'}
        </span>
      </button>
    </div>
  );
}
