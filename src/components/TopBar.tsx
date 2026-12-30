import {
  Camera,
  FolderOpen,
  Info,
  Mail,
  Redo2,
  RotateCcw,
  SplitSquareHorizontal,
  Undo2,
} from 'lucide-react';
import { useRef } from 'react';

interface TopBarProps {
  canUndo: boolean;
  canRedo: boolean;
  compareMode: 'off' | 'split' | 'original';
  onImportFiles: (files: FileList) => void;
  onOpenCamera: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCycleCompare: () => void;
  onReset: () => void;
  onOpenInfo: () => void;
  onOpenExport: () => void;
}

export function TopBar({
  canUndo,
  canRedo,
  compareMode,
  onImportFiles,
  onOpenCamera,
  onUndo,
  onRedo,
  onCycleCompare,
  onReset,
  onOpenInfo,
  onOpenExport,
}: TopBarProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <img
          src="./icons/icon-192.png"
          alt="Kroma Pro aperture icon"
          className="brand-mark"
          width={28}
          height={28}
        />
        <div>
          <h1 className="brand-title">Kroma Pro</h1>
          <div className="brand-subtitle">Mobile Darkroom</div>
        </div>
      </div>

      <div className="topbar-actions" role="toolbar" aria-label="Studio actions">
        <input
          ref={fileRef}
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
        <div className="topbar-primary-group">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Photo EXIF info and install guide"
            onClick={onOpenInfo}
          >
            <Info size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="btn btn-primary"
            aria-label="Email and export photo"
            onClick={onOpenExport}
          >
            <Mail size={15} aria-hidden="true" />
            <span>Export</span>
          </button>
        </div>

        <div className="topbar-tools-group">
          <button
            type="button"
            className="btn btn-ghost"
            aria-label="Import photos"
            onClick={() => fileRef.current?.click()}
          >
            <FolderOpen size={17} aria-hidden="true" />
            <span className="topbar-label-desktop">Import</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Open camera"
            onClick={onOpenCamera}
          >
            <Camera size={17} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2 size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={onRedo}
          >
            <Redo2 size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`btn btn-ghost btn-icon ${compareMode !== 'off' ? 'active' : ''}`}
            aria-label="Toggle before and after comparison"
            onClick={onCycleCompare}
          >
            <SplitSquareHorizontal size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Reset edits"
            onClick={onReset}
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
