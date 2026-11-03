'use client';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** Numeric field: typing, steppers (arrow keys) and drag-to-scrub on the label. */
export function NumField({ label, value, onChange, step = 1, min, max, className, suffix }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; className?: string; suffix?: string }) {
  const [text, setText] = useState(String(round(value))); const focus = useRef(false); const drag = useRef<{ x: number; v: number } | null>(null);
  useEffect(() => { if (!focus.current) setText(String(round(value))); }, [value]);
  const clampV = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  const commit = (v: number) => { if (Number.isFinite(v)) onChange(clampV(+v.toFixed(3))); };
  useEffect(() => {
    const mv = (e: PointerEvent) => { if (!drag.current) return; const v = clampV(drag.current.v + Math.round((e.clientX - drag.current.x) / 2) * step); setText(String(round(v))); commit(v); };
    const up = () => (drag.current = null);
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
  });
  return (
    <label className={cn('block', className)}>
      <span className="mb-0.5 block cursor-ew-resize select-none text-[11px] text-mist-500" onPointerDown={(e) => { e.preventDefault(); drag.current = { x: e.clientX, v: value }; }}>{label}</span>
      <div className="relative"><input className="field-sm pr-5" inputMode="decimal" value={text}
        onFocus={() => (focus.current = true)} onBlur={() => { focus.current = false; commit(parseFloat(text)); setText(String(round(value))); }}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = clampV((parseFloat(text) || 0) + (e.key === 'ArrowUp' ? step : -step) * (e.shiftKey ? 10 : 1)); setText(String(round(v))); commit(v); } }} />
        {suffix && <span className="pointer-events-none absolute right-1.5 top-1 text-[10px] text-mist-700">{suffix}</span>}</div>
    </label>
  );
}
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Slider with local live value; commits once when released. */
export function Slide({ label, value, min, max, step = 1, onCommit, suffix = '' }: { label: string; value: number; min: number; max: number; step?: number; onCommit: (v: number) => void; suffix?: string }) {
  const [v, setV] = useState(value); useEffect(() => setV(value), [value]);
  return (
    <label className="block"><span className="mb-0.5 flex justify-between text-[11px] text-mist-500"><span>{label}</span><span className="tabular-nums">{round(v)}{suffix}</span></span>
      <input type="range" className="w-full" min={min} max={max} step={step} value={v} onChange={(e) => setV(+e.target.value)} onPointerUp={() => onCommit(v)} onKeyUp={() => onCommit(v)} /></label>
  );
}
export function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return <section className="border-b border-ink-700 px-3 py-3"><div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-semibold text-mist-300">{title}</h3>{right}</div>{children}</section>;
}
