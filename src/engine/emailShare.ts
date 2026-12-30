export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const probe = new File([new Uint8Array([0])], 'probe.jpg', { type: 'image/jpeg' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function shareFileNative(params: {
  blob: Blob;
  filename: string;
  title: string;
  text: string;
}): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }
  const file = new File([params.blob], params.filename, {
    type: params.blob.type || 'image/jpeg',
  });
  try {
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: params.title,
        text: params.text,
        files: [file],
      });
      return 'shared';
    }
    return 'unsupported';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

export function buildMailtoUrl(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}): string {
  const toClean = params.to.trim();
  const query = new URLSearchParams();
  if (params.cc?.trim()) query.set('cc', params.cc.trim());
  if (params.subject.trim()) query.set('subject', params.subject.trim());
  if (params.body.trim()) query.set('body', params.body.trim());
  const qs = query.toString().replace(/\+/g, '%20');
  return `mailto:${encodeURIComponent(toClean).replace(/%40/g, '@').replace(/%2C/g, ',')}${qs ? `?${qs}` : ''}`;
}

export function openMailtoDraft(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}): void {
  window.location.href = buildMailtoUrl(params);
}

export function openGmailCompose(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}): void {
  const url = new URL('https://mail.google.com/mail/');
  url.searchParams.set('view', 'cm');
  url.searchParams.set('fs', '1');
  if (params.to.trim()) url.searchParams.set('to', params.to.trim());
  if (params.cc?.trim()) url.searchParams.set('cc', params.cc.trim());
  if (params.subject.trim()) url.searchParams.set('su', params.subject.trim());
  if (params.body.trim()) url.searchParams.set('body', params.body.trim());
  window.open(url.toString(), '_blank', 'noopener,noreferrer');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function copyImageToClipboard(blob: Blob): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
    return false;
  }
  try {
    let pngBlob = blob;
    if (blob.type !== 'image/png') {
      const bitmap = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bitmap.width;
      c.height = bitmap.height;
      const ctx = c.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(bitmap, 0, 0);
      pngBlob = await new Promise<Blob>((resolve, reject) =>
        c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG conversion failed'))), 'image/png'),
      );
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return true;
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
