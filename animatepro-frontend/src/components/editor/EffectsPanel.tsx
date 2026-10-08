'use client';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Section, Slide } from './Inputs';
import { useEditor } from '@/lib/editorStore';
import { BLEND_MODES, DEFAULT_ADJUST, FILTER_PRESETS, GRADE_PRESETS, TOGGLES, TRANSITIONS, findFx } from '@/lib/effects';
import { cn } from '@/lib/utils';

export function EffectsPanel() {
  const s = useEditor(); const o = s.objects.find((x) => x.id === s.selectedId); const [scope, setScope] = useState<'object' | 'scene'>('object'); const [adv, setAdv] = useState(false);
  const target = scope === 'object' && o ? { objectId: o.id } : { sceneId: s.sceneId! };
  const list = scope === 'object' && o ? s.effects[o.id] : s.sceneEffects;
  const get = (t: string) => findFx(list, t); const save = (t: any, params: Record<string, any>, en = true) => s.saveEffect(target, t, params, en);
  const adj = { ...DEFAULT_ADJUST, ...(get('filter')?.params || {}) } as any; const filt = get('filter');
  const chip = (active: boolean, label: string, css: string, onClick: () => void) => (
    <button key={label} onClick={onClick} className={cn('overflow-hidden rounded border text-[11px]', active ? 'border-brand-400' : 'border-ink-600 hover:border-ink-500')} aria-pressed={active}>
      <div className="h-10 w-full" style={{ background: 'linear-gradient(135deg,#FFB020,#6E56FF 55%,#3DD68C)', filter: css || undefined }} /><div className="py-1">{label}</div></button>);
  return (
    <div>
      <Section title="Apply to">
        <div className="flex rounded-md border border-ink-600 p-0.5 text-xs">{(['object', 'scene'] as const).map((k) => <button key={k} disabled={k === 'object' && !o} onClick={() => setScope(k)} className={cn('flex-1 rounded py-1 disabled:opacity-40', scope === k ? 'bg-ink-600' : 'text-mist-500')}>{k === 'object' ? (o?.name || 'Selected object') : 'Whole scene'}</button>)}</div>
      </Section>
      <Section title="Filters"><div className="grid grid-cols-4 gap-1.5">{Object.entries(FILTER_PRESETS).map(([k, p]) => chip((filt?.params?.preset || 'none') === k && !!filt?.is_enabled || (!filt && k === 'none'), p.label, p.css, () => save('filter', { ...adj, preset: k }, k !== 'none' || adj.brightness !== 100 || adj.blur !== 0)))}</div></Section>
      <Section title="Adjust" right={<button className="text-[11px] text-mist-500 underline" onClick={() => save('filter', { ...DEFAULT_ADJUST, preset: filt?.params?.preset || 'none' })}>Reset</button>}>
        <div className="space-y-2">
          <Slide label="Brightness" value={adj.brightness} min={0} max={200} onCommit={(v) => save('filter', { ...adj, brightness: v })} />
          <Slide label="Contrast" value={adj.contrast} min={0} max={200} onCommit={(v) => save('filter', { ...adj, contrast: v })} />
          <Slide label="Saturation" value={adj.saturation} min={0} max={200} onCommit={(v) => save('filter', { ...adj, saturation: v })} />
          <Slide label="Hue" value={adj.hue} min={-180} max={180} suffix="°" onCommit={(v) => save('filter', { ...adj, hue: v })} />
          <Slide label="Blur" value={adj.blur} min={0} max={50} step={0.5} suffix="px" onCommit={(v) => save('filter', { ...adj, blur: v })} />
        </div>
      </Section>
      <Section title="Color grading"><div className="grid grid-cols-4 gap-1.5">{Object.entries(GRADE_PRESETS).map(([k, p]) => chip((get('color_grade')?.params?.preset || 'none') === k && !!get('color_grade')?.is_enabled || (!get('color_grade') && k === 'none'), p.label, p.css, () => save('color_grade', { preset: k }, k !== 'none')))}</div></Section>
      <Section title="Shadow" right={<input type="checkbox" className="accent-brand-500" aria-label="Enable shadow" checked={!!get('shadow')?.is_enabled} onChange={(e) => save('shadow', { x: 6, y: 6, blur: 8, opacity: 50, ...(get('shadow')?.params || {}) }, e.target.checked)} />}>
        {(() => { const p = { x: 6, y: 6, blur: 8, opacity: 50, ...(get('shadow')?.params || {}) } as any; const en = !!get('shadow')?.is_enabled; return <div className={cn('space-y-2', !en && 'opacity-50')}>{(['x', 'y', 'blur', 'opacity'] as const).map((k) => <Slide key={k} label={{ x: 'Horizontal offset', y: 'Vertical offset', blur: 'Blur radius', opacity: 'Opacity' }[k]} value={p[k]} min={k === 'x' || k === 'y' ? -60 : 0} max={k === 'opacity' ? 100 : 60} onCommit={(v) => save('shadow', { ...p, [k]: v }, true)} />)}</div>; })()}
      </Section>
      <Section title="Effects">
        <div className="space-y-3">{TOGGLES.map((t) => { const e = get(t.type); const p = { ...t.def, ...(e?.params || {}) } as any; return (
          <div key={t.type}><label className="flex items-center justify-between text-sm"><span>{t.label}</span><input type="checkbox" className="accent-brand-500" checked={!!e?.is_enabled} onChange={(ev) => save(t.type, p, ev.target.checked)} /></label>
            {e?.is_enabled && <div className="mt-1.5"><Slide label="Intensity" value={p.intensity} min={0} max={100} onCommit={(v) => save(t.type, { ...p, intensity: v })} />{t.type === 'glow' && <input type="color" className="mt-1" value={p.color} onChange={(ev) => save('glow', { ...p, color: ev.target.value.toUpperCase() })} aria-label="Glow color" />}</div>}</div>); })}</div>
      </Section>
      <Section title="Transitions">
        {(() => { const e = get('transition'); const p = { kind: 'fade', phase: 'in', durationMs: 600, ...(e?.params || {}) } as any; return <div className="space-y-2"><label className="flex items-center justify-between text-sm"><span>Enable transition</span><input type="checkbox" className="accent-brand-500" checked={!!e?.is_enabled} onChange={(ev) => save('transition', p, ev.target.checked)} /></label>
          {e?.is_enabled && <><div className="grid grid-cols-3 gap-1">{TRANSITIONS.map((k) => <button key={k} className={cn('rounded border py-1 text-xs capitalize', p.kind === k ? 'border-brand-400 bg-brand-500/15' : 'border-ink-600')} onClick={() => save('transition', { ...p, kind: k })}>{k}</button>)}</div>
            <div className="flex gap-1">{(['in', 'out'] as const).map((k) => <button key={k} className={cn('flex-1 rounded border py-1 text-xs', p.phase === k ? 'border-brand-400 bg-brand-500/15' : 'border-ink-600')} onClick={() => save('transition', { ...p, phase: k })}>{k === 'in' ? 'Entrance' : 'Exit'}</button>)}</div>
            <Slide label="Duration" value={p.durationMs} min={100} max={3000} step={50} suffix="ms" onCommit={(v) => save('transition', { ...p, durationMs: v })} /></>}</div>; })()}
      </Section>
      <Section title="Advanced" right={<button onClick={() => setAdv(!adv)} aria-label="Toggle advanced"><ChevronDown className={cn('h-4 w-4 transition', adv && 'rotate-180')} /></button>}>
        {adv && (() => { const e = get('compositing'); const p = { blendMode: 'normal', ...(e?.params || {}) } as any; return <div className="space-y-2"><p className="text-[11px] text-mist-500">Compositing</p><select className="field-sm" value={p.blendMode} onChange={(ev) => save('compositing', { blendMode: ev.target.value }, ev.target.value !== 'normal')} aria-label="Blend mode">{BLEND_MODES.map((b) => <option key={b}>{b}</option>)}</select>
          {(list || []).length > 0 && <button className="text-[11px] text-bad underline" onClick={() => confirm('Remove all effects here?') && (list || []).forEach((x) => s.removeEffect(x))}>Remove all effects</button>}</div>; })()}
      </Section>
    </div>
  );
}
