import { BookmarkPlus, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FILTER_PRESETS, cloneRecipe, createDefaultRecipe } from '../data/presets';
import { processPixelBuffer } from '../engine/imagePipeline';
import type { EditRecipe, FilterCategory, PixelBuffer, UserPreset } from '../types/studio';
import { SliderControl } from './SliderControl';

interface FiltersPanelProps {
  sourceImage: HTMLImageElement | null;
  recipe: EditRecipe;
  userPresets: UserPreset[];
  favoriteFilters: string[];
  onUpdate: (updater: (prev: EditRecipe) => EditRecipe, recordHistory?: boolean) => void;
  onSnapshot: () => void;
  onToggleFavorite: (id: string) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
}

const CATEGORIES: Array<FilterCategory | 'Favorites' | 'My Presets'> = [
  'Film',
  'Cinema',
  'Editorial',
  'B&W',
  'Favorites',
  'My Presets',
];

export function FiltersPanel({
  sourceImage,
  recipe,
  userPresets,
  favoriteFilters,
  onUpdate,
  onSnapshot,
  onToggleFavorite,
  onSavePreset,
  onDeletePreset,
}: FiltersPanelProps) {
  const [category, setCategory] = useState<FilterCategory | 'Favorites' | 'My Presets'>('Film');
  const [presetName, setPresetName] = useState('');
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // Render genuine live miniature filter thumbnails from the active photo
  useEffect(() => {
    if (!sourceImage) return;
    const natW = sourceImage.naturalWidth || sourceImage.width;
    const natH = sourceImage.naturalHeight || sourceImage.height;
    if (natW === 0 || natH === 0) return;

    const tw = 112;
    const th = 84;
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const scale = Math.max(tw / natW, th / natH);
    const dw = natW * scale;
    const dh = natH * scale;
    ctx.drawImage(sourceImage, (tw - dw) / 2, (th - dh) / 2, dw, dh);
    const baseData = ctx.getImageData(0, 0, tw, th).data;
    const baseBuf: PixelBuffer = { width: tw, height: th, data: baseData };

    const handle = window.setTimeout(() => {
      const generated: Record<string, string> = {};
      generated.none = c.toDataURL('image/jpeg', 0.72);
      FILTER_PRESETS.forEach((preset) => {
        const rec = createDefaultRecipe();
        rec.filter = { id: preset.id, intensity: 100 };
        const res = processPixelBuffer(baseBuf, rec);
        ctx.putImageData(new ImageData(new Uint8ClampedArray(res.output.data), tw, th), 0, 0);
        generated[preset.id] = c.toDataURL('image/jpeg', 0.72);
      });
      setThumbs(generated);
    }, 30);

    return () => window.clearTimeout(handle);
  }, [sourceImage]);

  const visibleFilters =
    category === 'Favorites'
      ? FILTER_PRESETS.filter((p) => favoriteFilters.includes(p.id))
      : category === 'My Presets'
        ? []
        : FILTER_PRESETS.filter((p) => p.category === category);

  return (
    <div className="panel-stack">
      <div className="panel-header">
        <h2 className="panel-title">Filters &amp; Presets</h2>
        {recipe.filter.id !== 'none' && (
          <button
            type="button"
            className="chip"
            onClick={() => onUpdate((prev) => ({ ...prev, filter: { id: 'none', intensity: 100 } }))}
          >
            Clear Filter
          </button>
        )}
      </div>

      {recipe.filter.id !== 'none' && (
        <div className="control-group">
          <SliderControl
            label="Filter Strength"
            value={recipe.filter.intensity}
            min={0}
            max={100}
            defaultValue={100}
            unit="%"
            onDragStart={onSnapshot}
            onChange={(v) =>
              onUpdate((prev) => ({ ...prev, filter: { ...prev.filter, intensity: v } }), false)
            }
          />
        </div>
      )}

      <div className="subtabs" role="tablist" aria-label="Filter categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            className={`subtab-btn ${category === cat ? 'active' : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {category === 'My Presets' ? (
        <div className="panel-stack">
          <form
            className="row-gap"
            onSubmit={(e) => {
              e.preventDefault();
              if (presetName.trim()) {
                onSavePreset(presetName);
                setPresetName('');
              }
            }}
          >
            <input
              type="text"
              className="text-input"
              placeholder="Name current edit preset..."
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              aria-label="Custom preset name"
            />
            <button type="submit" className="btn btn-primary" disabled={!presetName.trim()}>
              <BookmarkPlus size={14} aria-hidden="true" />
              <span>Save</span>
            </button>
          </form>

          {userPresets.length === 0 ? (
            <p className="status-note">
              No saved presets yet. Dial in your Develop, Light Room, or Art look and save it here for 1-tap reuse.
            </p>
          ) : (
            <div className="seq-list">
              {userPresets.map((up) => (
                <div key={up.id} className="seq-item">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ flex: 1, justifyContent: 'flex-start' }}
                    onClick={() => onUpdate(() => cloneRecipe(up.recipe))}
                  >
                    {up.name}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Delete preset ${up.name}`}
                    onClick={() => onDeletePreset(up.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="filter-grid">
          <button
            type="button"
            className={`filter-card ${recipe.filter.id === 'none' ? 'active' : ''}`}
            onClick={() => onUpdate((prev) => ({ ...prev, filter: { id: 'none', intensity: 100 } }))}
          >
            <div className="filter-thumb-wrap">
              {thumbs.none && <img src={thumbs.none} alt="Original look" />}
            </div>
            <div className="filter-card-label">Original</div>
          </button>

          {visibleFilters.map((preset) => {
            const isFav = favoriteFilters.includes(preset.id);
            const isActive = recipe.filter.id === preset.id;
            return (
              <div
                key={preset.id}
                role="button"
                tabIndex={0}
                className={`filter-card ${isActive ? 'active' : ''}`}
                title={preset.description}
                aria-label={`Apply filter ${preset.name}`}
                onClick={() =>
                  onUpdate((prev) => ({
                    ...prev,
                    filter: { id: preset.id, intensity: isActive ? prev.filter.intensity : 100 },
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onUpdate((prev) => ({ ...prev, filter: { id: preset.id, intensity: 100 } }));
                  }
                }}
              >
                <div className="filter-thumb-wrap">
                  {thumbs[preset.id] && <img src={thumbs[preset.id]} alt={preset.name} />}
                  <button
                    type="button"
                    className={`filter-fav-btn ${isFav ? 'active' : ''}`}
                    aria-label={isFav ? `Remove ${preset.name} from favorites` : `Add ${preset.name} to favorites`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(preset.id);
                    }}
                  >
                    <Star size={12} fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>
                <div className="filter-card-label">{preset.name}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
