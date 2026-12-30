import { Smartphone, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { formatBytes } from '../engine/emailShare';
import type { PhotoAsset } from '../types/studio';

interface ExifInfoDialogProps {
  open: boolean;
  photo: PhotoAsset;
  onClose: () => void;
}

export function ExifInfoDialog({ open, photo, onClose }: ExifInfoDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  const ex = photo.exif;

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby="exif-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-header">
          <h2 id="exif-dialog-title">Photo Metadata &amp; iPhone App Setup</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close info dialog"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="dialog-body">
          <div>
            <div className="section-label">EXIF &amp; Optical Details — {photo.name}</div>
            <dl className="exif-grid">
              <div className="exif-cell">
                <dt>Dimensions</dt>
                <dd>
                  {ex.width} × {ex.height} px
                </dd>
              </div>
              <div className="exif-cell">
                <dt>File Size</dt>
                <dd>{ex.fileSize ? formatBytes(ex.fileSize) : 'Studio Sample'}</dd>
              </div>
              <div className="exif-cell">
                <dt>Camera</dt>
                <dd>{[ex.make, ex.model].filter(Boolean).join(' ') || '—'}</dd>
              </div>
              <div className="exif-cell">
                <dt>Lens</dt>
                <dd>{ex.lensModel || '—'}</dd>
              </div>
              <div className="exif-cell">
                <dt>Aperture</dt>
                <dd>{ex.fNumber || '—'}</dd>
              </div>
              <div className="exif-cell">
                <dt>Shutter</dt>
                <dd>{ex.exposureTime || '—'}</dd>
              </div>
              <div className="exif-cell">
                <dt>ISO</dt>
                <dd>{ex.iso || '—'}</dd>
              </div>
              <div className="exif-cell">
                <dt>Focal Length</dt>
                <dd>{ex.focalLength || '—'}</dd>
              </div>
              <div className="exif-cell">
                <dt>Captured</dt>
                <dd>{ex.dateTime || '—'}</dd>
              </div>
              <div className="exif-cell">
                <dt>Location GPS</dt>
                <dd>{ex.hasGps ? 'Present (stripped on export)' : 'None'}</dd>
              </div>
            </dl>
          </div>

          <div className="control-group">
            <div className="row-gap" style={{ color: 'var(--accent-amber)' }}>
              <Smartphone size={16} aria-hidden="true" />
              <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                Install on iPhone Home Screen
              </span>
            </div>
            <ol style={{ margin: 0, paddingLeft: '1.15rem', fontSize: '0.78rem', lineHeight: 1.55, color: 'var(--text-secondary)' }}>
              <li>Open Kroma Pro in Safari on your iPhone.</li>
              <li>Tap the Share button at the bottom of Safari.</li>
              <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              <li>Launch full-screen with offline darkroom support and direct Mail / Gmail photo sharing.</li>
            </ol>
          </div>
        </div>
      </div>
    </dialog>
  );
}
