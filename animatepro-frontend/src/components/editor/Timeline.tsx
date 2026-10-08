'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, Lock, Pause, Play, Repeat, SkipBack, SkipForward, StepBack, StepForward, Unlock, ZoomIn, ZoomOut, Trash2, Copy, ClipboardPaste } from 'lucide-react';
import { useEditor } from '@/lib/editorStore';
import { PROP_META } from '@/lib/anim';
import { useUI } from '@/lib/uiStore';
import { cn, fmtMs } from '@/lib/utils';
import type { Keyframe, Obj } from '@/lib/types';

const LABEL_W = 210;
export function Timeline() {
  const s = useEditor(); const { tlZoom, set } = useUI();
  const { objects, tracks, kfs, selectedId, selectedKfs, time, playing, loop, scenes, sceneId, project } = s;
  const total = scenes.find((x) => x.id === sceneId)?.duration_ms ?? project?.duration_ms ?? 10000; const pps = tlZoom / 1000; const width = Math.max(total * pps + 80, 400);
  const [open, setOpen] = useState<Record<string, boolean>>({}); const [dragKf, setDragKf] = useState<{ id: string; x0: number; delta: number } | null>(null); const scrub = useRef(false); const lane = useRef<HTMLDivElement>(null);
  const fps = project?.frame_rate ?? 30; const step = 1000 / fps;
  const timeFromEvent = (e: { clientX: number }) => { const r = lane.current!.getBoundingClientRect(); return Math.min(total, Math.max(0, (e.clientX - r.left + lane.current!.scrollLeft) / pps)); };

  useEffect(() => {
    const mv = (e: PointerEvent) => { if (scrub.current) s.setTime(timeFromEvent(e)); if (dragKf) setDragKf({ ...dragKf, delta: Math.round((e.clientX - dragKf.x0) / pps) }); };
    const up = async () => { scrub.current = false; if (dragKf) { const d = dragKf; setDragKf(null); if (Math.abs(d.delta) > 15) await s.moveKfs(s.selectedKfs.includes(d.id) ? s.selectedKfs : [d.id], d.delta); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
  });

  const ordered = [...objects].sort((a, b) => b.z_index - a.z_index); const depth = (o: Obj) => { let d = 0, c: Obj | undefined = o; while (c?.parent_object_id && d < 6) { c = objects.find((x) => x.id === c!.parent_object_id); d++; } return d; };
  const ticks = Array.from({ length: Math.floor(total / 1000) + 1 }, (_, i) => i);
  const diamond = (k: Keyframe, y: string) => {
    const sel = selectedKfs.includes(k.id); const dx = dragKf && (dragKf.id === k.id || (sel && selectedKfs.includes(dragKf.id))) ? dragKf.delta : 0;
    return <button key={k.id} aria-label={`Keyframe at ${fmtMs(k.time_ms)}`} onPointerDown={(e) => { e.stopPropagation(); s.selectKf(k.id, e.shiftKey || e.metaKey); s.setTime(k.time_ms); setDragKf({ id: k.id, x0: e.clientX, delta: 0 }); }} onDoubleClick={(e) => e.stopPropagation()}
      className={cn('absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border', sel ? 'border-white bg-key-400' : y === 'ai' ? 'border-brand-300 bg-brand-400' : 'border-key-600 bg-key-500 hover:bg-key-400')} style={{ left: (k.time_ms + dx) * pps }} />;
  };
  return (
    <div className="flex h-full flex-col border-t border-ink-700 bg-ink-900">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-ink-700 px-3">
        <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => s.setTime(0)} aria-label="Jump to start"><SkipBack className="h-4 w-4" /></button>
        <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => s.setTime(time - step)} aria-label="Step back"><StepBack className="h-4 w-4" /></button>
        <button className="rounded bg-brand-500 p-1.5 hover:bg-brand-400" onClick={() => s.setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
        <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => s.setTime(time + step)} aria-label="Step forward"><StepForward className="h-4 w-4" /></button>
        <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => s.setTime(total)} aria-label="Jump to end"><SkipForward className="h-4 w-4" /></button>
        <button className={cn('rounded p-1.5 hover:bg-ink-700', loop && 'text-key-400')} onClick={() => s.setLoop(!loop)} aria-label="Loop" aria-pressed={loop}><Repeat className="h-4 w-4" /></button>
        <select className="field-sm !w-16" value={s.speed} onChange={(e) => s.setSpeed(+e.target.value)} aria-label="Playback speed">{[0.25, 0.5, 1, 1.5, 2].map((v) => <option key={v} value={v}>{v}×</option>)}</select>
        <span className="ml-2 font-mono text-xs tabular-nums text-mist-300">{fmtMs(time)} <span className="text-mist-700">/ {fmtMs(total)}</span></span>
        <div className="ml-auto flex items-center gap-1">
          {selectedKfs.length > 0 && <><span className="text-xs text-mist-500">{selectedKfs.length} selected</span><button className="rounded p-1.5 hover:bg-ink-700" onClick={() => s.copyKfs()} aria-label="Copy keyframes"><Copy className="h-4 w-4" /></button><button className="rounded p-1.5 text-bad hover:bg-ink-700" onClick={() => s.removeKfs(selectedKfs)} aria-label="Delete keyframes"><Trash2 className="h-4 w-4" /></button></>}
          <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => s.pasteKfs()} aria-label="Paste keyframes at playhead" title="Paste keyframes at playhead"><ClipboardPaste className="h-4 w-4" /></button>
          <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => set({ tlZoom: Math.max(20, tlZoom - 20) })} aria-label="Zoom timeline out"><ZoomOut className="h-4 w-4" /></button>
          <button className="rounded p-1.5 hover:bg-ink-700" onClick={() => set({ tlZoom: Math.min(400, tlZoom + 20) })} aria-label="Zoom timeline in"><ZoomIn className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="shrink-0 overflow-hidden border-r border-ink-700" style={{ width: LABEL_W }}>
          <div className="h-6 border-b border-ink-700 px-3 text-xs leading-6 text-mist-500">Layers</div>
          <div className="overflow-y-auto" style={{ height: 'calc(100% - 24px)' }} id="tl-labels" onScroll={(e) => { if (lane.current) lane.current.scrollTop = e.currentTarget.scrollTop; }}>
            {ordered.length === 0 && <p className="p-3 text-xs text-mist-700">Add something from the left panel to start animating.</p>}
            {ordered.map((o) => (
              <div key={o.id}>
                <div className={cn('group flex h-8 items-center gap-1 border-b border-ink-800 pr-1 text-xs', selectedId === o.id ? 'bg-brand-500/15' : 'hover:bg-ink-800')} style={{ paddingLeft: 6 + depth(o) * 12 }} onClick={() => s.select(o.id)}>
                  <button onClick={(e) => { e.stopPropagation(); setOpen({ ...open, [o.id]: !open[o.id] }); }} aria-label="Expand tracks" className="p-0.5">{open[o.id] ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}</button>
                  <span className="min-w-0 flex-1 truncate">{o.name || o.object_type}</span>
                  <span className="hidden gap-0.5 group-hover:flex"><button onClick={(e) => { e.stopPropagation(); s.reorder(o.id, 1); }} aria-label="Bring forward"><ChevronUp className="h-3 w-3" /></button><button onClick={(e) => { e.stopPropagation(); s.reorder(o.id, -1); }} aria-label="Send backward"><ChevronDown className="h-3 w-3" /></button></span>
                  <button onClick={(e) => { e.stopPropagation(); s.patchObject(o.id, { isVisible: !o.is_visible }); }} aria-label={o.is_visible ? 'Hide' : 'Show'}>{o.is_visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-mist-700" />}</button>
                  <button onClick={(e) => { e.stopPropagation(); s.patchObject(o.id, { isLocked: !o.is_locked }); }} aria-label={o.is_locked ? 'Unlock' : 'Lock'}>{o.is_locked ? <Lock className="h-3.5 w-3.5 text-key-400" /> : <Unlock className="h-3.5 w-3.5 text-mist-700" />}</button>
                </div>
                {open[o.id] && (tracks[o.id] || []).map((t) => <div key={t.id} className="flex h-7 items-center border-b border-ink-800 bg-ink-950/40 pl-9 text-xs text-mist-500">{PROP_META[t.property].label}{t.source === 'ai_generated' && <span className="ml-1 text-brand-300">✦</span>}</div>)}
              </div>
            ))}
          </div>
        </div>
        <div ref={lane} className="relative min-w-0 flex-1 overflow-auto" onScroll={(e) => { const l = document.getElementById('tl-labels'); if (l) l.scrollTop = e.currentTarget.scrollTop; }}>
          <div style={{ width, minHeight: '100%' }} className="relative">
            <div className="sticky top-0 z-10 h-6 cursor-ew-resize border-b border-ink-700 bg-ink-900" onPointerDown={(e) => { scrub.current = true; s.setTime(timeFromEvent(e)); }}>
              {ticks.map((t) => <div key={t} className="absolute top-0 h-full border-l border-ink-600 pl-1 text-[10px] leading-6 text-mist-500" style={{ left: t * 1000 * pps }}>{t}s</div>)}
            </div>
            {ordered.map((o) => (
              <div key={o.id}>
                <div className={cn('relative h-8 border-b border-ink-800', selectedId === o.id && 'bg-brand-500/5')} onClick={() => s.select(o.id)}>
                  {(tracks[o.id] || []).flatMap((t) => kfs[t.id] || []).map((k) => diamond(k, 'x'))}
                </div>
                {open[o.id] && (tracks[o.id] || []).map((t) => (
                  <div key={t.id} className="relative h-7 border-b border-ink-800 bg-ink-950/40" onDoubleClick={(e) => { s.select(o.id); s.upsertKf(t, Math.round(timeFromEvent(e)), Number(PROP_META[t.property].def)); }} title="Double-click to add a keyframe">
                    {(kfs[t.id] || []).map((k) => diamond(k, t.source === 'ai_generated' ? 'ai' : 'x'))}
                  </div>
                ))}
              </div>
            ))}
            <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-px bg-key-500" style={{ left: time * pps }}><div className="absolute -left-[5px] top-0 h-3 w-[11px] rounded-b bg-key-500" /></div>
          </div>
        </div>
      </div>
    </div>
  );
}
