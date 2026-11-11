'use client';
import { useEffect, type ReactNode } from 'react';
import { Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn('h-4 w-4 animate-spin', className)} aria-label="Loading" />;
export const PageLoader = () => <div className="flex h-64 items-center justify-center text-mist-500"><Spinner className="h-6 w-6" /></div>;

export function Modal({ open, onClose, title, children, wide, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={title}>
      <div className={cn('flex max-h-[90vh] w-full flex-col rounded-xl border border-ink-600 bg-ink-900 shadow-2xl transition-colors', wide ? 'max-w-3xl' : 'max-w-md')}>
        <div className="flex items-center justify-between border-b border-ink-700 px-5 py-3">
          <h2 className="font-display text-lg font-semibold text-mist-100">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-mist-500 hover:bg-ink-700 hover:text-mist-100 transition-colors" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-ink-700 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'ok' | 'bad' | 'brand' | 'key' | 'good' | 'warn'; className?: string }) {
  const t = {
    neutral: 'bg-ink-800 text-mist-300 border border-ink-700',
    ok: 'bg-ok/15 text-ok border border-ok/30',
    good: 'bg-ok/15 text-ok border border-ok/30',
    bad: 'bg-bad/15 text-bad border border-bad/30',
    warn: 'bg-amber-500/15 text-amber-500 dark:text-amber-300 border border-amber-500/30',
    brand: 'bg-brand-500/20 text-brand-600 dark:text-brand-300 border border-brand-500/30',
    key: 'bg-key-500/15 text-key-600 dark:text-key-400 border border-key-500/30'
  }[tone] || 'bg-ink-800 text-mist-300 border border-ink-700';
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', t, className)}>{children}</span>;
}
export const statusTone = (s: string) => (['succeeded', 'active', 'paid', 'approved'].includes(s) ? 'ok' : ['failed', 'rejected', 'past_due', 'void'].includes(s) ? 'bad' : ['processing', 'queued', 'pending'].includes(s) ? 'key' : 'neutral') as 'ok' | 'bad' | 'key' | 'neutral';

export function Field({ label, children, hint, description, required }: { label: string; children: ReactNode; hint?: string; description?: string; required?: boolean }) {
  const note = hint || description;
  return (
    <label className="block">
      <span className="label">
        {label}
        {required && <span className="text-rose-400 ml-0.5">*</span>}
      </span>
      {children}
      {note && <span className="mt-1 block text-xs text-mist-500">{note}</span>}
    </label>
  );
}
export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-600 bg-ink-900/50 px-6 py-14 text-center">
      {icon && <div className="mb-3 text-mist-500">{icon}</div>}
      <p className="font-display text-lg font-semibold text-mist-100">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-mist-500">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function Meter({ label, used, limit, unit }: { label: string; used: number; limit: number | null; unit?: string }) {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm"><span className="text-mist-200">{label}</span><span className="text-mist-500">{Math.round(used * 10) / 10}{unit} / {limit == null ? 'Unlimited' : `${limit.toLocaleString()}${unit ?? ''}`}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-700"><div className={cn('h-full rounded-full', pct > 90 ? 'bg-bad' : 'bg-brand-500')} style={{ width: limit ? `${pct}%` : '4%' }} /></div>
    </div>
  );
}
export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="font-display text-3xl font-semibold tracking-tight text-mist-100">{title}</h1>{sub && <p className="mt-1 text-sm text-mist-500">{sub}</p>}</div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-ink-700" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)} className={cn('whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors', value === t.id ? 'border-brand-500 text-brand-600 dark:text-brand-300 font-semibold' : 'border-transparent text-mist-500 hover:text-mist-100')}>{t.label}</button>
      ))}
    </div>
  );
}
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
