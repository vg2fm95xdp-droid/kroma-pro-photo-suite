import { useCallback, useEffect, useState } from 'react';
import { SAMPLE_PHOTOS, cloneRecipe, createDefaultRecipe } from '../data/presets';
import { parseExifFromJpeg } from '../engine/exifParser';
import type {
  EditRecipe,
  GifResult,
  GifSettings,
  PhotoAsset,
  StudioTab,
  UserPreset,
} from '../types/studio';

const LS_PRESETS = 'kroma_pro_user_presets_v1';
const LS_FAVS = 'kroma_pro_fav_filters_v1';
const LS_RECIPIENTS = 'kroma_pro_recent_recipients_v1';
const MAX_HISTORY = 40;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function useStudioState() {
  const [photos, setPhotos] = useState<PhotoAsset[]>(SAMPLE_PHOTOS);
  const [activePhotoId, setActivePhotoId] = useState<string>(SAMPLE_PHOTOS[0].id);
  const [recipes, setRecipes] = useState<Record<string, EditRecipe>>(() => {
    const initial: Record<string, EditRecipe> = {};
    SAMPLE_PHOTOS.forEach((p) => {
      initial[p.id] = createDefaultRecipe();
    });
    return initial;
  });

  const [history, setHistory] = useState<Record<string, { past: EditRecipe[]; future: EditRecipe[] }>>({});
  const [activeTab, setActiveTab] = useState<StudioTab>('develop');
  const [compareMode, setCompareMode] = useState<'off' | 'split' | 'original'>('off');
  const [showHistogram, setShowHistogram] = useState(true);
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [copiedRecipe, setCopiedRecipe] = useState<EditRecipe | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [userPresets, setUserPresets] = useState<UserPreset[]>(() =>
    readStorage<UserPreset[]>(LS_PRESETS, []),
  );
  const [favoriteFilters, setFavoriteFilters] = useState<string[]>(() =>
    readStorage<string[]>(LS_FAVS, ['portra-400', 'cinestill-800t', 'teal-orange']),
  );
  const [recentRecipients, setRecentRecipients] = useState<string[]>(() =>
    readStorage<string[]>(LS_RECIPIENTS, []),
  );

  const [gifSettings, setGifSettings] = useState<GifSettings>({
    mode: 'fx',
    motionPreset: 'pencil-reveal',
    fps: 10,
    frameCount: 12,
    boomerang: true,
    width: 420,
    maxColors: 128,
    sequenceIds: SAMPLE_PHOTOS.map((p) => p.id),
  });
  const [gifResult, setGifResult] = useState<GifResult | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_PRESETS, JSON.stringify(userPresets));
    } catch { /* ignore quota */ }
  }, [userPresets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_FAVS, JSON.stringify(favoriteFilters));
    } catch { /* ignore quota */ }
  }, [favoriteFilters]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_RECIPIENTS, JSON.stringify(recentRecipients));
    } catch { /* ignore quota */ }
  }, [recentRecipients]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((cur) => (cur === message ? null : cur));
    }, 2400);
  }, []);

  const activePhoto = photos.find((p) => p.id === activePhotoId) ?? photos[0];
  const activeRecipe = recipes[activePhoto.id] ?? createDefaultRecipe();

  const updateRecipe = useCallback(
    (updater: (prev: EditRecipe) => EditRecipe, recordHistory = true) => {
      setRecipes((prevMap) => {
        const current = prevMap[activePhotoId] ?? createDefaultRecipe();
        const next = updater(cloneRecipe(current));
        if (recordHistory) {
          setHistory((h) => {
            const slot = h[activePhotoId] ?? { past: [], future: [] };
            return {
              ...h,
              [activePhotoId]: {
                past: [...slot.past.slice(-(MAX_HISTORY - 1)), cloneRecipe(current)],
                future: [],
              },
            };
          });
        }
        return { ...prevMap, [activePhotoId]: next };
      });
    },
    [activePhotoId],
  );

  const commitHistorySnapshot = useCallback(
    (snapshot: EditRecipe) => {
      setHistory((h) => {
        const slot = h[activePhotoId] ?? { past: [], future: [] };
        return {
          ...h,
          [activePhotoId]: {
            past: [...slot.past.slice(-(MAX_HISTORY - 1)), cloneRecipe(snapshot)],
            future: [],
          },
        };
      });
    },
    [activePhotoId],
  );

  const undo = useCallback(() => {
    const slot = history[activePhotoId];
    if (!slot || slot.past.length === 0) return;
    const previous = slot.past[slot.past.length - 1];
    const current = recipes[activePhotoId] ?? createDefaultRecipe();
    setRecipes((prev) => ({ ...prev, [activePhotoId]: cloneRecipe(previous) }));
    setHistory((h) => ({
      ...h,
      [activePhotoId]: {
        past: slot.past.slice(0, -1),
        future: [cloneRecipe(current), ...slot.future].slice(0, MAX_HISTORY),
      },
    }));
  }, [activePhotoId, history, recipes]);

  const redo = useCallback(() => {
    const slot = history[activePhotoId];
    if (!slot || slot.future.length === 0) return;
    const next = slot.future[0];
    const current = recipes[activePhotoId] ?? createDefaultRecipe();
    setRecipes((prev) => ({ ...prev, [activePhotoId]: cloneRecipe(next) }));
    setHistory((h) => ({
      ...h,
      [activePhotoId]: {
        past: [...slot.past, cloneRecipe(current)].slice(-MAX_HISTORY),
        future: slot.future.slice(1),
      },
    }));
  }, [activePhotoId, history, recipes]);

  const resetActiveRecipe = useCallback(() => {
    updateRecipe(() => createDefaultRecipe());
    showToast('Edits reset to original');
  }, [showToast, updateRecipe]);

  const copyRecipe = useCallback(() => {
    setCopiedRecipe(cloneRecipe(activeRecipe));
    showToast('Edit recipe copied');
  }, [activeRecipe, showToast]);

  const pasteRecipe = useCallback(() => {
    if (!copiedRecipe) return;
    updateRecipe(() => cloneRecipe(copiedRecipe));
    showToast('Edit recipe pasted');
  }, [copiedRecipe, showToast, updateRecipe]);

  const importFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) return;

      const added: PhotoAsset[] = [];
      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const url = URL.createObjectURL(file);
        const dims = await new Promise<{ width: number; height: number }>((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
          img.onerror = () => resolve({ width: 1200, height: 900 });
          img.src = url;
        });

        const exif = parseExifFromJpeg(buffer, {
          width: dims.width,
          height: dims.height,
          fileSize: file.size,
          mimeType: file.type,
        });

        added.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name.replace(/\.[^/.]+$/, '') || 'Imported Photo',
          src: url,
          width: dims.width,
          height: dims.height,
          exif,
        });
      }

      if (added.length > 0) {
        setPhotos((prev) => [...prev, ...added]);
        setRecipes((prev) => {
          const next = { ...prev };
          added.forEach((a) => {
            next[a.id] = createDefaultRecipe();
          });
          return next;
        });
        setActivePhotoId(added[added.length - 1].id);
        setGifSettings((prev) => ({
          ...prev,
          sequenceIds: [...prev.sequenceIds, ...added.map((a) => a.id)],
        }));
        showToast(added.length === 1 ? `Loaded "${added[0].name}"` : `Loaded ${added.length} photos`);
      }
    },
    [showToast],
  );

  const addCapturedPhoto = useCallback(
    (dataUrl: string, width: number, height: number) => {
      const photo: PhotoAsset = {
        id: `cam-${Date.now()}`,
        name: `Capture ${new Date().toLocaleTimeString('en-US', { hour12: false }).replace(/:/g, '-')}`,
        src: dataUrl,
        width,
        height,
        exif: {
          make: 'Kroma Pro',
          model: 'Mobile Camera Capture',
          dateTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
          width,
          height,
          mimeType: 'image/jpeg',
          hasGps: false,
        },
      };
      setPhotos((prev) => [...prev, photo]);
      setRecipes((prev) => ({ ...prev, [photo.id]: createDefaultRecipe() }));
      setActivePhotoId(photo.id);
      setGifSettings((prev) => ({ ...prev, sequenceIds: [...prev.sequenceIds, photo.id] }));
      showToast('Photo captured into filmstrip');
    },
    [showToast],
  );

  const toggleFavoriteFilter = useCallback((id: string) => {
    setFavoriteFilters((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }, []);

  const saveUserPreset = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const preset: UserPreset = {
        id: `user-${Date.now()}`,
        name: trimmed,
        createdAt: Date.now(),
        recipe: cloneRecipe(activeRecipe),
      };
      setUserPresets((prev) => [preset, ...prev]);
      showToast(`Saved preset "${trimmed}"`);
    },
    [activeRecipe, showToast],
  );

  const deleteUserPreset = useCallback(
    (id: string) => {
      setUserPresets((prev) => prev.filter((p) => p.id !== id));
      showToast('Preset deleted');
    },
    [showToast],
  );

  const addRecentRecipient = useCallback((email: string) => {
    const clean = email.trim();
    if (!clean || !clean.includes('@')) return;
    setRecentRecipients((prev) => [clean, ...prev.filter((e) => e !== clean)].slice(0, 6));
  }, []);

  const canUndo = (history[activePhotoId]?.past.length ?? 0) > 0;
  const canRedo = (history[activePhotoId]?.future.length ?? 0) > 0;

  return {
    photos,
    activePhoto,
    activePhotoId,
    setActivePhotoId,
    recipes,
    activeRecipe,
    updateRecipe,
    commitHistorySnapshot,
    undo,
    redo,
    canUndo,
    canRedo,
    resetActiveRecipe,
    copyRecipe,
    pasteRecipe,
    copiedRecipe,
    activeTab,
    setActiveTab,
    compareMode,
    setCompareMode,
    showHistogram,
    setShowHistogram,
    eyedropperActive,
    setEyedropperActive,
    importFiles,
    addCapturedPhoto,
    userPresets,
    saveUserPreset,
    deleteUserPreset,
    favoriteFilters,
    toggleFavoriteFilter,
    recentRecipients,
    addRecentRecipient,
    gifSettings,
    setGifSettings,
    gifResult,
    setGifResult,
    toast,
    showToast,
  };
}
