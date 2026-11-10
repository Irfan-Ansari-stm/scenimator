'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, CloudOff, Download, Eye, Loader2, Pause, Play, Layers, UserCheck, Sliders, Volume2, Film } from 'lucide-react';
import { toast } from 'sonner';
import { useEditor } from '@/lib/editorStore';
import { useUI, StudioMode } from '@/lib/uiStore';
import { api } from '@/lib/api';
import { RATIOS } from '../ProjectParts';
import { Logo } from '../Logo';
import { HeaderProfile } from '../HeaderProfile';
import { ThemeToggle } from '../ThemeToggle';
import { timeAgo, cn } from '@/lib/utils';

type Item = { label: string; kbd?: string; run: () => void; disabled?: boolean } | 'sep';
function Menu({ name, items }: { name: string; items: Item[] }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  return (
    <div ref={ref} className="relative"><button className={cn('rounded px-2.5 py-1 text-sm hover:bg-ink-700', open && 'bg-ink-700')} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}>{name}</button>
      {open && <div role="menu" className="absolute left-0 top-full z-50 mt-1 w-56 rounded-lg border border-ink-600 bg-ink-900 p-1 shadow-2xl">{items.map((it, i) => it === 'sep' ? <div key={i} className="my-1 h-px bg-ink-700" /> : <button key={i} role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.run(); }} className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-sm hover:bg-ink-700 disabled:opacity-40">{it.label}{it.kbd && <span className="text-xs text-mist-700">{it.kbd}</span>}</button>)}</div>}
    </div>
  );
}

const STUDIO_MODES = [
  { id: 'canvas' as StudioMode, label: 'Canvas', icon: Film },
  { id: 'timeline' as StudioMode, label: 'Timeline', icon: Layers },
  { id: 'rigging' as StudioMode, label: 'Rigging', icon: UserCheck },
  { id: 'scenes' as StudioMode, label: 'Camera & Scenes', icon: Sliders },
  { id: 'audio' as StudioMode, label: 'Audio', icon: Volume2 },
];

export function TopBar({ onExport, onVersions, onTemplate, onNew, onPreview, onShortcuts }: { onExport: () => void; onVersions: () => void; onTemplate: () => void; onNew: () => void; onPreview: () => void; onShortcuts: () => void }) {
  const s = useEditor(); const ui = useUI(); const router = useRouter(); const p = s.project!; const [name, setName] = useState(p.name); useEffect(() => setName(p.name), [p.name]);
  const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(i); }, []);
  const ratio = RATIOS.find((r) => r.w === p.canvas_width && r.h === p.canvas_height)?.id ?? 'custom'; const hasSel = !!s.selectedId;
  const [cw, setCw] = useState(p.canvas_width), [ch, setCh] = useState(p.canvas_height);
  const setRatio = (id: string) => { const r = RATIOS.find((x) => x.id === id); if (!r) return; const sx = r.w / p.canvas_width, sy = r.h / p.canvas_height; s.updateProject({ canvasWidth: r.w, canvasHeight: r.h }); s.objects.filter((o) => !o.parent_object_id).forEach((o) => s.patchObject(o.id, { positionX: Math.round(o.position_x * sx), positionY: Math.round(o.position_y * sy) }, false)); };
  const saveNow = async () => { await s.updateProject({ name }); toast.success('Saved'); };
  return (
    <header className="relative z-40 flex h-12 shrink-0 items-center justify-between border-b border-ink-700 bg-ink-900 px-3">
      <div className="flex items-center gap-2">
        <Logo href="/dashboard" size={24} />
        <div className="ml-1 hidden items-center lg:flex">
          <Menu name="File" items={[{ label: 'New project…', run: onNew }, { label: 'Open projects', run: () => router.push('/projects') }, 'sep', { label: 'Save', kbd: 'Ctrl S', run: saveNow }, { label: 'Save as copy', run: async () => { const c = await api.projects.duplicate(p.id, `${p.name} (copy)`); router.push(`/editor/${c.id}`); } }, { label: 'Save version…', run: onVersions }, { label: 'Save as template…', run: onTemplate }, 'sep', { label: 'Import asset…', run: () => ui.set({ leftTab: 'uploads', left: true }) }, { label: 'Export…', run: onExport }]} />
          <Menu name="Edit" items={[
            { label: 'Undo', kbd: 'Ctrl Z', run: () => s.undo(), disabled: !s.past.length },
            { label: 'Redo', kbd: 'Ctrl Shift Z', run: () => s.redo(), disabled: !s.future.length },
            'sep',
            { label: 'Cut', kbd: 'Ctrl X', run: () => s.cut(), disabled: !hasSel },
            { label: 'Copy', kbd: 'Ctrl C', run: () => s.copy(), disabled: !hasSel },
            { label: 'Paste', kbd: 'Ctrl V', run: () => s.paste(), disabled: !s.clipboardObj },
            { label: 'Duplicate', kbd: 'Ctrl D', run: () => s.duplicateObject(), disabled: !hasSel },
            { label: 'Delete', kbd: 'Del', run: () => s.selectedId && s.removeObject(s.selectedId), disabled: !hasSel },
            'sep',
            { label: 'Group', kbd: 'Ctrl G', run: () => s.groupSelected(), disabled: !s.selectedId || s.objects.find((o) => o.id === s.selectedId)?.object_type === 'group' },
            { label: 'Ungroup', kbd: 'Ctrl Shift G', run: () => s.ungroup(), disabled: !s.selectedId || s.objects.find((o) => o.id === s.selectedId)?.object_type !== 'group' },
          ]} />
          <Menu name="View" items={[
            { label: 'Zoom in', kbd: '+', run: () => ui.set({ zoom: Math.min(4, (ui.zoom === 'fit' ? 0.5 : ui.zoom) + 0.1) }) },
            { label: 'Zoom out', kbd: '−', run: () => ui.set({ zoom: Math.max(0.1, (ui.zoom === 'fit' ? 0.5 : ui.zoom) - 0.1) }) },
            { label: 'Fit to screen', kbd: '0', run: () => ui.set({ zoom: 'fit' }) },
            'sep',
            { label: `${ui.grid ? 'Hide' : 'Show'} grid`, run: () => ui.set({ grid: !ui.grid }) },
            { label: `${ui.left ? 'Hide' : 'Show'} library`, run: () => ui.set({ left: !ui.left }) },
            { label: `${ui.right ? 'Hide' : 'Show'} inspector`, run: () => ui.set({ right: !ui.right }) },
            { label: `${ui.timeline ? 'Hide' : 'Show'} timeline`, run: () => ui.set({ timeline: !ui.timeline }) },
            'sep',
            { label: 'Reset workspace layout', run: () => { ui.resetLayout(); toast.success('Workspace layout reset to default'); } },
          ]} />
          <Menu name="Help" items={[{ label: 'Keyboard shortcuts', kbd: '?', run: onShortcuts }, { label: 'Back to dashboard', run: () => router.push('/dashboard') }]} />
        </div>
        <input className="w-32 truncate rounded bg-transparent px-2 py-1 text-sm font-semibold hover:bg-ink-800 focus:bg-ink-800 focus:outline-none sm:w-44" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== p.name && s.updateProject({ name })} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} aria-label="Project name" />
      </div>

      {/* Central Animation Studio Mode Switcher */}
      <div className="flex items-center rounded-lg border border-ink-700 bg-ink-950/80 p-0.5 shadow-inner">
        {STUDIO_MODES.map((m) => {
          const Icon = m.icon;
          const isActive = ui.studioMode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => {
                ui.setStudioMode(m.id);
                router.replace(`/editor/${p.id}?mode=${m.id}`, { scroll: false });
              }}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all',
                isActive
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'text-mist-400 hover:text-white hover:bg-ink-800'
              )}
              title={`Switch to ${m.label}`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-1 text-xs text-mist-500 2xl:flex" aria-live="polite">{s.save === 'saving' ? <><Loader2 className="h-3 w-3 animate-spin" />Saving…</> : s.save === 'error' ? <><CloudOff className="h-3 w-3 text-bad" />Not saved</> : <><Check className="h-3 w-3 text-ok" />Saved {s.savedAt ? timeAgo(new Date(s.savedAt).toISOString()) : ''}</>}</span>
        <select className="field-sm !w-24 text-xs" value={ratio} onChange={(e) => e.target.value !== 'custom' && setRatio(e.target.value)} aria-label="Canvas ratio">{RATIOS.map((r) => <option key={r.id} value={r.id}>{r.id}</option>)}<option value="custom">Custom</option></select>
        <button className="rounded p-2 hover:bg-ink-700 text-mist-200" onClick={() => s.setPlaying(!s.playing)} aria-label={s.playing ? 'Pause' : 'Play'}>{s.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
        <button className="btn-ghost !px-2.5 !py-1.5 text-xs" onClick={onPreview}><Eye className="h-3.5 w-3.5" /><span className="hidden sm:inline">Preview</span></button>
        <button className="btn-key !px-3 !py-1.5 text-xs" onClick={onExport}><Download className="h-3.5 w-3.5" />Export</button>
        <div className="ml-1 flex items-center gap-1.5 border-l border-ink-700 pl-2">
          <ThemeToggle />
          <HeaderProfile />
        </div>
      </div>
    </header>
  );
}
