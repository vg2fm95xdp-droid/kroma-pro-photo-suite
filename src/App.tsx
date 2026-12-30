import {
  Film,
  Palette,
  PenTool,
  SlidersHorizontal,
  SunMedium,
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { ArtStudioPanel } from './components/ArtStudioPanel';
import { CameraDialog } from './components/CameraDialog';
import { CanvasViewport } from './components/CanvasViewport';
import { DevelopPanel } from './components/DevelopPanel';
import { EmailExportDialog } from './components/EmailExportDialog';
import { ExifInfoDialog } from './components/ExifInfoDialog';
import { FiltersPanel } from './components/FiltersPanel';
import { GifStudioPanel } from './components/GifStudioPanel';
import { LightRoomPanel } from './components/LightRoomPanel';
import { TopBar } from './components/TopBar';
import { analyzeAutoEnhance } from './engine/colorMath';
import { useStudioState } from './hooks/useStudioState';
import type { GifMotionPreset, StudioTab } from './types/studio';

const NAV_ITEMS: Array<{ id: StudioTab; label: string; Icon: typeof SlidersHorizontal }> = [
  { id: 'develop', label: 'Develop', Icon: SlidersHorizontal },
  { id: 'filters', label: 'Filters', Icon: Palette },
  { id: 'lightroom', label: 'Light Room', Icon: SunMedium },
  { id: 'art', label: 'Art Studio', Icon: PenTool },
  { id: 'gif', label: 'GIF Studio', Icon: Film },
];

export default function App() {
  const studio = useStudioState();
  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const [sourceImageState, setSourceImageState] = useState<HTMLImageElement | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportInitialTab, setExportInitialTab] = useState<'export' | 'email'>('email');
  const [exportPreferGif, setExportPreferGif] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [cropTabActive, setCropTabActive] = useState(false);

  const handleSourceReady = useCallback((img: HTMLImageElement) => {
    sourceImageRef.current = img;
    setSourceImageState(img);
  }, []);

  const handleSnapshot = useCallback(() => {
    studio.commitHistorySnapshot(studio.activeRecipe);
  }, [studio]);

  const handleAutoEnhance = useCallback(() => {
    const img = sourceImageRef.current;
    if (!img) return;
    const sampleW = 160;
    const sampleH = Math.max(80, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * sampleW));
    const c = document.createElement('canvas');
    c.width = sampleW;
    c.height = sampleH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
    const auto = analyzeAutoEnhance({ width: sampleW, height: sampleH, data });

    studio.updateRecipe((prev) => ({
      ...prev,
      develop: {
        ...prev.develop,
        exposure: auto.exposure,
        contrast: auto.contrast,
        highlights: auto.highlights,
        shadows: auto.shadows,
        whites: auto.whites,
        blacks: auto.blacks,
        vibrance: auto.vibrance,
      },
      lightRoom: {
        ...prev.lightRoom,
        kelvin: auto.kelvin,
        tint: auto.tint,
      },
    }));
    studio.showToast(`Auto balanced (${auto.kelvin}K, ${auto.exposure >= 0 ? '+' : ''}${auto.exposure} EV)`);
  }, [studio]);

  const handleAnimateAsGif = useCallback(
    (preset: GifMotionPreset) => {
      studio.setGifSettings((prev) => ({ ...prev, mode: 'fx', motionPreset: preset }));
      studio.setActiveTab('gif');
      studio.showToast(`Ready to animate: ${preset.replace('-', ' ')}`);
    },
    [studio],
  );

  const cycleCompare = () => {
    studio.setCompareMode((cur) =>
      cur === 'off' ? 'split' : cur === 'split' ? 'original' : 'off',
    );
  };

  return (
    <div className="studio-shell">
      <TopBar
        canUndo={studio.canUndo}
        canRedo={studio.canRedo}
        compareMode={studio.compareMode}
        onImportFiles={studio.importFiles}
        onOpenCamera={() => setCameraOpen(true)}
        onUndo={studio.undo}
        onRedo={studio.redo}
        onCycleCompare={cycleCompare}
        onReset={studio.resetActiveRecipe}
        onOpenInfo={() => setInfoOpen(true)}
        onOpenExport={() => {
          setExportInitialTab('email');
          setExportPreferGif(false);
          setExportOpen(true);
        }}
      />

      <main className="studio-workspace">
        <CanvasViewport
          photos={studio.photos}
          activePhoto={studio.activePhoto}
          activeRecipe={studio.activeRecipe}
          compareMode={studio.compareMode}
          showHistogram={studio.showHistogram}
          showCropGrid={studio.activeTab === 'develop' && cropTabActive}
          eyedropperActive={studio.eyedropperActive}
          canPasteRecipe={Boolean(studio.copiedRecipe)}
          onSelectPhoto={studio.setActivePhotoId}
          onImportFiles={studio.importFiles}
          onToggleHistogram={() => studio.setShowHistogram((s) => !s)}
          onCopyRecipe={studio.copyRecipe}
          onPasteRecipe={studio.pasteRecipe}
          onSampleWhiteBalance={(kelvin, tint) => {
            studio.updateRecipe((prev) => ({
              ...prev,
              lightRoom: { ...prev.lightRoom, kelvin, tint },
            }));
            studio.setEyedropperActive(false);
            studio.showToast(`Calibrated ${kelvin}K, tint ${tint >= 0 ? '+' : ''}${tint}`);
          }}
          onSourceImageReady={handleSourceReady}
        />

        <aside className="inspector-section" aria-label="Editing controls">
          {studio.activeTab === 'develop' && (
            <DevelopPanel
              recipe={studio.activeRecipe}
              onUpdate={studio.updateRecipe}
              onSnapshot={handleSnapshot}
              onAutoEnhance={handleAutoEnhance}
              onCropTabActive={setCropTabActive}
            />
          )}

          {studio.activeTab === 'filters' && (
            <FiltersPanel
              sourceImage={sourceImageState}
              recipe={studio.activeRecipe}
              userPresets={studio.userPresets}
              favoriteFilters={studio.favoriteFilters}
              onUpdate={studio.updateRecipe}
              onSnapshot={handleSnapshot}
              onToggleFavorite={studio.toggleFavoriteFilter}
              onSavePreset={studio.saveUserPreset}
              onDeletePreset={studio.deleteUserPreset}
            />
          )}

          {studio.activeTab === 'lightroom' && (
            <LightRoomPanel
              recipe={studio.activeRecipe}
              eyedropperActive={studio.eyedropperActive}
              onToggleEyedropper={() => studio.setEyedropperActive((v) => !v)}
              onUpdate={studio.updateRecipe}
              onSnapshot={handleSnapshot}
            />
          )}

          {studio.activeTab === 'art' && (
            <ArtStudioPanel
              recipe={studio.activeRecipe}
              onUpdate={studio.updateRecipe}
              onSnapshot={handleSnapshot}
              onAnimateAsGif={handleAnimateAsGif}
            />
          )}

          {studio.activeTab === 'gif' && (
            <GifStudioPanel
              photos={studio.photos}
              recipes={studio.recipes}
              activePhoto={studio.activePhoto}
              activeRecipe={studio.activeRecipe}
              settings={studio.gifSettings}
              result={studio.gifResult}
              onChangeSettings={studio.setGifSettings}
              onResultChange={studio.setGifResult}
              onEmailGif={() => {
                setExportInitialTab('email');
                setExportPreferGif(true);
                setExportOpen(true);
              }}
              onToast={studio.showToast}
            />
          )}
        </aside>
      </main>

      <nav className="studio-nav" aria-label="Studio tools">
        {NAV_ITEMS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`studio-nav-btn ${studio.activeTab === id ? 'active' : ''}`}
            aria-current={studio.activeTab === id ? 'page' : undefined}
            onClick={() => {
              studio.setActiveTab(id);
              if (id !== 'develop') setCropTabActive(false);
              if (id !== 'lightroom') studio.setEyedropperActive(false);
            }}
          >
            <Icon size={19} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <EmailExportDialog
        open={exportOpen}
        initialTab={exportInitialTab}
        preferGif={exportPreferGif}
        sourceImage={sourceImageState}
        activePhoto={studio.activePhoto}
        activeRecipe={studio.activeRecipe}
        gifResult={studio.gifResult}
        recentRecipients={studio.recentRecipients}
        onAddRecipient={studio.addRecentRecipient}
        onClose={() => setExportOpen(false)}
        onToast={studio.showToast}
      />

      <CameraDialog
        open={cameraOpen}
        onCapture={studio.addCapturedPhoto}
        onImportFallback={studio.importFiles}
        onClose={() => setCameraOpen(false)}
      />

      <ExifInfoDialog
        open={infoOpen}
        photo={studio.activePhoto}
        onClose={() => setInfoOpen(false)}
      />

      {studio.toast && (
        <div className="toast" role="status" aria-live="polite">
          {studio.toast}
        </div>
      )}
    </div>
  );
}
