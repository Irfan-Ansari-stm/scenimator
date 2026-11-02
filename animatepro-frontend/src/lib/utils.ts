import clsx, { type ClassValue } from 'clsx';
export const cn = (...a: ClassValue[]) => clsx(a);
export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');
export const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString() : '—');
export function timeAgo(s?: string | null) {
  if (!s) return 'never';
  const d = (Date.now() - new Date(s).getTime()) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
}
export const money = (cents: number | null | undefined, cur = 'USD') => cents == null ? 'Custom' : cents === 0 ? 'Free' : new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(cents / 100);
export const fmtMs = (ms: number) => { const s = Math.max(0, ms) / 1000; const m = Math.floor(s / 60); return `${m}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
export const fmtBytes = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const limitLabel = (n: number | null | undefined) => (n == null ? 'Unlimited' : n.toLocaleString());
export function svgToDataUri(svgStr: string): string {
  if (!svgStr) return '';
  const trimmed = svgStr.trim();
  if (trimmed.startsWith('data:')) return trimmed;
  let clean = trimmed;
  if (!clean.includes('xmlns=')) {
    clean = clean.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
}

export const assetUrl = (
  a?: {
    thumbnail_url?: string | null;
    preview_url?: string | null;
    download_url?: string | null;
    storage_key?: string | null;
    mime_type?: string | null;
    thumbnailUrl?: string | null;
    previewUrl?: string | null;
    downloadUrl?: string | null;
    storageKey?: string | null;
    svgData?: string | null;
    svg_data?: string | null;
    src?: string | null;
    url?: string | null;
    [key: string]: any;
  } | string | null
): string | null => {
  if (!a) return null;
  if (typeof a === 'string') {
    if (a.startsWith('data:') || a.startsWith('blob:') || a.startsWith('http://') || a.startsWith('https://')) return a;
    if (a.trim().startsWith('<svg')) return svgToDataUri(a);
    const base = process.env.NEXT_PUBLIC_ASSET_BASE_URL || 'http://localhost:4000';
    return `${base.replace(/\/$/, '')}/${a.replace(/^\/+/, '')}`;
  }

  // 1. Direct SVG Vector data
  const rawSvg = a.svgData || a.svg_data;
  if (rawSvg && typeof rawSvg === 'string') {
    return svgToDataUri(rawSvg);
  }

  // 2. High-resolution preview or download URLs
  const candidate =
    a.previewUrl ||
    a.preview_url ||
    a.downloadUrl ||
    a.download_url ||
    a.thumbnailUrl ||
    a.thumbnail_url ||
    a.src ||
    a.url ||
    a.storage_key ||
    a.storageKey;

  if (candidate && typeof candidate === 'string') {
    if (candidate.startsWith('data:') || candidate.startsWith('blob:') || candidate.startsWith('http://') || candidate.startsWith('https://')) {
      return candidate;
    }
    if (candidate.trim().startsWith('<svg')) {
      return svgToDataUri(candidate);
    }
    const base = process.env.NEXT_PUBLIC_ASSET_BASE_URL || 'http://localhost:4000';
    return `${base.replace(/\/$/, '')}/${candidate.replace(/^\/+/, '')}`;
  }

  return null;
};
