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
export const assetUrl = (a: { thumbnail_url?: string | null; storage_key?: string; mime_type?: string }) => {
  if (a.thumbnail_url) return a.thumbnail_url;
  const base = process.env.NEXT_PUBLIC_ASSET_BASE_URL;
  if (base && a.storage_key && a.mime_type?.startsWith('image/')) return `${base.replace(/\/$/, '')}/${a.storage_key.replace(/^\/+/, '')}`;
  return null;
};
