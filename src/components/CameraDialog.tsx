import { Camera, Grid3x3, RefreshCw, Timer, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface CameraDialogProps {
  open: boolean;
  onCapture: (dataUrl: string, width: number, height: number) => void;
  onImportFallback: (files: FileList) => void;
  onClose: () => void;
}

export function CameraDialog({
  open,
  onCapture,
  onImportFallback,
  onClose,
}: CameraDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackRef = useRef<HTMLInputElement | null>(null);

  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [showGrid, setShowGrid] = useState(true);
  const [timerSec, setTimerSec] = useState<0 | 3 | 10>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [camError, setCamError] = useState<string | null>(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      stopStream();
      dlg.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setCamError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('Live viewfinder is unavailable on this browser. Use the iPhone camera shortcut below.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (active) {
          setCamError('Camera permission was denied or no camera was found. Use the iPhone camera shortcut below.');
        }
      });

    return () => {
      active = false;
      stopStream();
    };
  }, [facing, open]);

  const snapNow = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    if (facing === 'user') {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    onCapture(c.toDataURL('image/jpeg', 0.92), c.width, c.height);
    onClose();
  };

  const triggerShutter = () => {
    if (timerSec === 0) {
      snapNow();
      return;
    }
    let rem = timerSec;
    setCountdown(rem);
    const id = window.setInterval(() => {
      rem -= 1;
      if (rem <= 0) {
        window.clearInterval(id);
        setCountdown(null);
        snapNow();
      } else {
        setCountdown(rem);
      }
    }, 1000);
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby="camera-dialog-title"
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
          <h2 id="camera-dialog-title">Pro Camera</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close camera"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="dialog-body">
          <div className="camera-stage">
            {camError ? (
              <div style={{ padding: '1.25rem', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.85rem', alignItems: 'center' }}>
                <p className="panel-desc">{camError}</p>
                <input
                  ref={fallbackRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="visually-hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onImportFallback(e.target.files);
                      onClose();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => fallbackRef.current?.click()}
                >
                  <Camera size={16} aria-hidden="true" />
                  <span>Open iPhone Camera</span>
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="camera-video"
                  style={{ transform: facing === 'user' ? 'scaleX(-1)' : 'none' }}
                />
                {showGrid && (
                  <div className="crop-grid" style={{ borderColor: 'transparent' }} aria-hidden="true">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <span key={idx} />
                    ))}
                  </div>
                )}
                {countdown !== null && (
                  <div className="camera-timer-overlay" aria-live="assertive">
                    {countdown}
                  </div>
                )}
              </>
            )}
          </div>

          {!camError && (
            <div className="camera-controls">
              <div className="row-gap">
                <button
                  type="button"
                  className={`btn btn-icon ${showGrid ? 'active' : ''}`}
                  aria-label="Toggle rule of thirds grid"
                  onClick={() => setShowGrid((g) => !g)}
                >
                  <Grid3x3 size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`btn ${timerSec > 0 ? 'active' : ''}`}
                  aria-label="Cycle self timer"
                  onClick={() =>
                    setTimerSec((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))
                  }
                >
                  <Timer size={14} aria-hidden="true" />
                  <span>{timerSec === 0 ? 'Off' : `${timerSec}s`}</span>
                </button>
              </div>

              <button
                type="button"
                className="shutter-btn"
                aria-label="Capture photo"
                onClick={triggerShutter}
              />

              <button
                type="button"
                className="btn btn-icon"
                aria-label="Switch front or rear camera"
                onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
              >
                <RefreshCw size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
