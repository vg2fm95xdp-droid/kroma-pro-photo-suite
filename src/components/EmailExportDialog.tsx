import { Copy, Download, ExternalLink, Mail, Share2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EMAIL_TEMPLATES } from '../data/presets';
import {
  canShareFiles,
  copyImageToClipboard,
  downloadBlob,
  formatBytes,
  openGmailCompose,
  openMailtoDraft,
  shareFileNative,
} from '../engine/emailShare';
import { renderPhotoToCanvas } from '../engine/imagePipeline';
import type { EditRecipe, GifResult, PhotoAsset } from '../types/studio';

interface EmailExportDialogProps {
  open: boolean;
  initialTab?: 'export' | 'email';
  preferGif?: boolean;
  sourceImage: HTMLImageElement | null;
  activePhoto: PhotoAsset;
  activeRecipe: EditRecipe;
  gifResult: GifResult | null;
  recentRecipients: string[];
  onAddRecipient: (email: string) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function EmailExportDialog({
  open,
  initialTab = 'email',
  preferGif = false,
  sourceImage,
  activePhoto,
  activeRecipe,
  gifResult,
  recentRecipients,
  onAddRecipient,
  onClose,
  onToast,
}: EmailExportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [tab, setTab] = useState<'export' | 'email'>(initialTab);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'>(
    preferGif && gifResult ? 'image/gif' : 'image/jpeg',
  );
  const [quality, setQuality] = useState(92);
  const [maxRes, setMaxRes] = useState(2048);
  const [stripMetadata, setStripMetadata] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [exportBlob, setExportBlob] = useState<Blob | null>(null);
  const [exportDims, setExportDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [includeSpecs, setIncludeSpecs] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const supportsFileShare = canShareFiles();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setTab(initialTab);
      if (preferGif && gifResult) setFormat('image/gif');
      else if (format === 'image/gif' && !gifResult) setFormat('image/jpeg');
      setSubject(`Final Photo — ${activePhoto.name}`);
      setBody(
        EMAIL_TEMPLATES[0].body.replaceAll('{name}', activePhoto.name),
      );
      setNotice(null);
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [activePhoto.name, format, gifResult, initialTab, open, preferGif]);

  // Render export blob freshly whenever format/quality/resolution changes while open
  useEffect(() => {
    if (!open) return;
    if (format === 'image/gif' && gifResult) {
      setExportBlob(gifResult.blob);
      setPreviewUrl(gifResult.url);
      setExportDims({ w: gifResult.width, h: gifResult.height });
      return;
    }
    if (!sourceImage) return;

    let cancelled = false;
    const c = document.createElement('canvas');
    renderPhotoToCanvas(sourceImage, c, activeRecipe, maxRes, { exif: activePhoto.exif });
    setExportDims({ w: c.width, h: c.height });

    const mime = format === 'image/gif' ? 'image/jpeg' : format;
    c.toBlob(
      (blob) => {
        if (cancelled || !blob) return;
        setExportBlob(blob);
        const url = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev && prev !== gifResult?.url) URL.revokeObjectURL(prev);
          return url;
        });
      },
      mime,
      quality / 100,
    );

    return () => {
      cancelled = true;
    };
  }, [activePhoto.exif, activeRecipe, format, gifResult, maxRes, open, quality, sourceImage]);

  const ext =
    format === 'image/png'
      ? 'png'
      : format === 'image/webp'
        ? 'webp'
        : format === 'image/gif'
          ? 'gif'
          : 'jpg';
  const filename = `${activePhoto.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'kroma-photo'}.${ext}`;

  const composeBody = () => {
    if (!includeSpecs) return body;
    const specs = [
      '',
      '--- Photo Details ---',
      `Dimensions: ${exportDims.w} × ${exportDims.h} px`,
      activePhoto.exif.model ? `Camera: ${activePhoto.exif.model}` : null,
      activePhoto.exif.lensModel ? `Lens: ${activePhoto.exif.lensModel}` : null,
      [activePhoto.exif.fNumber, activePhoto.exif.exposureTime, activePhoto.exif.iso]
        .filter(Boolean)
        .join(' · ') || null,
      `Color Temp: ${Math.round(activeRecipe.lightRoom.kelvin)}K`,
      activeRecipe.filter.id !== 'none' ? `Filter: ${activeRecipe.filter.id}` : null,
      activeRecipe.art.mode !== 'none' ? `Art Style: ${activeRecipe.art.mode}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    return `${body}${specs}`;
  };

  const handleNativeAttachShare = async () => {
    if (!exportBlob) return;
    if (to.trim()) onAddRecipient(to);
    const outcome = await shareFileNative({
      blob: exportBlob,
      filename,
      title: subject || activePhoto.name,
      text: composeBody(),
    });
    if (outcome === 'shared') {
      setNotice('Share sheet opened — select Mail or Gmail to send with attachment.');
    } else if (outcome === 'unsupported') {
      downloadBlob(exportBlob, filename);
      openMailtoDraft({ to, cc, subject, body: composeBody() });
      setNotice(
        'File saved locally & email draft opened. Attach the downloaded file in your Mail app.',
      );
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby="export-dialog-title"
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
          <h2 id="export-dialog-title">Email &amp; Export Studio</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close export dialog"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="dialog-body">
          <div className="subtabs" role="tablist" aria-label="Export or Email mode">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'email'}
              className={`subtab-btn ${tab === 'email' ? 'active' : ''}`}
              onClick={() => setTab('email')}
            >
              Send via Email
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'export'}
              className={`subtab-btn ${tab === 'export' ? 'active' : ''}`}
              onClick={() => setTab('export')}
            >
              Export &amp; Save
            </button>
          </div>

          {previewUrl && (
            <img src={previewUrl} alt="Final export preview" className="export-preview-img" />
          )}

          <div className="gif-stats-row">
            <span>{filename}</span>
            <span>
              {exportDims.w}×{exportDims.h}px
            </span>
            <span>{exportBlob ? formatBytes(exportBlob.size) : '...'}</span>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="export-fmt">Format</label>
              <select
                id="export-fmt"
                className="select-input"
                value={format}
                onChange={(e) =>
                  setFormat(e.target.value as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif')
                }
              >
                <option value="image/jpeg">JPEG (.jpg)</option>
                <option value="image/png">PNG Lossless (.png)</option>
                <option value="image/webp">WebP (.webp)</option>
                {gifResult && <option value="image/gif">Animated GIF (.gif)</option>}
              </select>
            </div>

            {format !== 'image/gif' && (
              <div className="field">
                <label htmlFor="export-res">Resolution</label>
                <select
                  id="export-res"
                  className="select-input"
                  value={maxRes}
                  onChange={(e) => setMaxRes(Number(e.target.value))}
                >
                  <option value={1080}>Social (1080px)</option>
                  <option value={2048}>High (2048px)</option>
                  <option value={4096}>Master (4096px)</option>
                </select>
              </div>
            )}
          </div>

          {tab === 'export' ? (
            <div className="panel-stack">
              {format !== 'image/png' && format !== 'image/gif' && (
                <div className="field">
                  <label htmlFor="export-quality">Compression Quality: {quality}%</label>
                  <input
                    id="export-quality"
                    type="range"
                    className="slider-input"
                    min={40}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                  />
                </div>
              )}

              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={stripMetadata}
                  onChange={(e) => setStripMetadata(e.target.checked)}
                />
                <span>Strip GPS &amp; camera metadata for privacy</span>
              </label>

              <div className="grid-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!exportBlob}
                  onClick={() => {
                    if (!exportBlob) return;
                    downloadBlob(exportBlob, filename);
                    onToast(`Saved ${filename}`);
                  }}
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Save File</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={!exportBlob || format === 'image/gif'}
                  onClick={async () => {
                    if (!exportBlob) return;
                    const ok = await copyImageToClipboard(exportBlob);
                    onToast(ok ? 'Image copied to clipboard' : 'Clipboard copy unavailable');
                  }}
                >
                  <Copy size={15} aria-hidden="true" />
                  <span>Copy Image</span>
                </button>
              </div>

              <button
                type="button"
                className="btn btn-full"
                disabled={!exportBlob}
                onClick={handleNativeAttachShare}
              >
                <Share2 size={15} aria-hidden="true" />
                <span>Share to Photos / Mail / Messages</span>
              </button>
            </div>
          ) : (
            <div className="panel-stack">
              <div>
                <div className="section-label">Quick Email Templates</div>
                <div className="chip-row">
                  {EMAIL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className="chip"
                      onClick={() => {
                        setSubject(tpl.subject.replaceAll('{name}', activePhoto.name));
                        setBody(tpl.body.replaceAll('{name}', activePhoto.name));
                      }}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="email-to">To</label>
                <input
                  id="email-to"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className="text-input"
                  placeholder="client@example.com"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
                {recentRecipients.length > 0 && (
                  <div className="chip-row" style={{ marginTop: 4 }}>
                    {recentRecipients.map((r) => (
                      <button key={r} type="button" className="chip" onClick={() => setTo(r)}>
                        {r}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="field">
                <label htmlFor="email-cc">CC (optional)</label>
                <input
                  id="email-cc"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className="text-input"
                  placeholder="studio@example.com"
                  value={cc}
                  onChange={(e) => setCc(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="email-subject">Subject</label>
                <input
                  id="email-subject"
                  type="text"
                  className="text-input"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="email-body">Message</label>
                <textarea
                  id="email-body"
                  className="textarea-input"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </div>

              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={includeSpecs}
                  onChange={(e) => setIncludeSpecs(e.target.checked)}
                />
                <span>Include photo dimensions, lens &amp; color specs in email</span>
              </label>

              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={!exportBlob}
                onClick={handleNativeAttachShare}
              >
                <Share2 size={15} aria-hidden="true" />
                <span>
                  {supportsFileShare
                    ? 'Attach & Share to Mail / Gmail (iOS)'
                    : 'Download File & Open Mail Draft'}
                </span>
              </button>

              <div className="grid-2">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (to.trim()) onAddRecipient(to);
                    openMailtoDraft({ to, cc, subject, body: composeBody() });
                    setNotice('Opening Apple Mail draft. Save/copy image above to attach if needed.');
                  }}
                >
                  <Mail size={14} aria-hidden="true" />
                  <span>Apple Mail Draft</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (to.trim()) onAddRecipient(to);
                    if (exportBlob) downloadBlob(exportBlob, filename);
                    openGmailCompose({ to, cc, subject, body: composeBody() });
                    setNotice('Gmail opened and file saved for quick attachment.');
                  }}
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  <span>Gmail Compose</span>
                </button>
              </div>
            </div>
          )}

          {notice && <p className="status-note success">{notice}</p>}
        </div>
      </div>
    </dialog>
  );
}
