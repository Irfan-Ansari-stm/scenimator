'use client';
import { useEffect, useRef, useState } from 'react';
import { Grid3x3, Maximize, Minus, Plus, Magnet } from 'lucide-react';
import { SceneView } from './SceneView';
import { useEditor } from '@/lib/editorStore';
import { useUI } from '@/lib/uiStore';
import { cn } from '@/lib/utils';

export function Canvas({ assetMap }: { assetMap: Record<string, any> }) {
  const project = useEditor((s) => s.project); const { zoom, grid, snap, set } = useUI();
  const box = useRef<HTMLDivElement>(null); const [size, setSize] = useState({ w: 800, h: 500 });
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect(); }, []);
  if (!project) return null;
  const fit = Math.max(0.05, Math.min((size.w - 64) / project.canvas_width, (size.h - 64) / project.canvas_height));
  const scale = zoom === 'fit' ? fit : zoom;
  const bump = (d: number) => set({ zoom: Math.min(4, Math.max(0.1, +(scale + d).toFixed(2))) });
  return (
    <div className="relative min-h-0 flex-1 bg-ink-950">
      <div ref={box} className="absolute inset-0 overflow-auto"><div className="flex min-h-full min-w-full items-center justify-center p-8"><SceneView interactive scale={scale} assetMap={assetMap} /></div></div>
      <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border border-ink-600 bg-ink-900/95 p-1 text-xs shadow-lg">
        <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => bump(-0.1)} aria-label="Zoom out"><Minus className="h-3.5 w-3.5" /></button>
        <span className="w-12 text-center tabular-nums">{Math.round(scale * 100)}%</span>
        <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => bump(0.1)} aria-label="Zoom in"><Plus className="h-3.5 w-3.5" /></button>
        <button className={cn('rounded p-1.5 hover:bg-ink-700', zoom === 'fit' && 'text-brand-300')} onClick={() => set({ zoom: 'fit' })} aria-label="Fit to screen" title="Fit to screen"><Maximize className="h-3.5 w-3.5" /></button>
        <span className="mx-1 h-4 w-px bg-ink-600" />
        <button className={cn('rounded p-1.5 hover:bg-ink-700', grid && 'text-brand-300')} onClick={() => set({ grid: !grid })} aria-label="Toggle grid" title="Grid (snaps to 10px)"><Grid3x3 className="h-3.5 w-3.5" /></button>
        <button className={cn('rounded p-1.5 hover:bg-ink-700', snap && 'text-brand-300')} onClick={() => set({ snap: !snap })} aria-label="Toggle snapping" title="Snapping"><Magnet className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}
