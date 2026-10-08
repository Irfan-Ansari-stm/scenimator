'use client';
import { useState } from 'react';
import { Copy, Diamond, Plus, Trash2 } from 'lucide-react';
import { NumField, Section } from './Inputs';
import { kfValueOf, useEditor, valueAt } from '@/lib/editorStore';
import { EASINGS, EASING_LABEL, PROP_META, easingPath } from '@/lib/anim';
import { fmtMs } from '@/lib/utils';
import type { Easing, Keyframe, TrackProp } from '@/lib/types';

export function EasingSwatch({ kind, curve, active, onClick }: { kind: Easing; curve?: number[] | null; active?: boolean; onClick?: () => void }) {
  return <button onClick={onClick} className={`rounded border p-1 text-[10px] ${active ? 'border-brand-400 bg-brand-500/15' : 'border-ink-600 hover:bg-ink-800'}`} aria-pressed={active} title={EASING_LABEL[kind]}><svg viewBox="0 0 48 32" className="h-8 w-full"><path d={easingPath(kind, curve)} fill="none" stroke={active ? '#A797FF' : '#8189A6'} strokeWidth="2" /></svg>{EASING_LABEL[kind]}</button>;
}

export function AnimatePanel() {
  const s = useEditor(); const o = s.objects.find((x) => x.id === s.selectedId); const [prop, setProp] = useState<TrackProp>('position_x');
  if (!o) return <div className="p-5 text-sm text-mist-500">Select an object to see and edit its keyframes.</div>;
  const tracks = s.tracks[o.id] || []; const allKfs = tracks.flatMap((t) => (s.kfs[t.id] || []).map((k) => ({ k, t }))).sort((a, b) => a.k.time_ms - b.k.time_ms);
  const sel = allKfs.find((x) => s.selectedKfs[0] === x.k.id); const siblings = sel ? s.kfs[sel.t.id] || [] : []; const idx = sel ? siblings.findIndex((k) => k.id === sel.k.id) : -1; const next: Keyframe | undefined = siblings[idx + 1];
  const isColor = sel?.t.property === 'fill_color';
  const groups = (['Transform', 'Appearance', 'Effects', 'Camera'] as const).map((g) => ({ g, props: (Object.keys(PROP_META) as TrackProp[]).filter((k) => PROP_META[k].group === g && (g !== 'Camera' || o.object_type === 'camera')) })).filter((x) => x.props.length);
  return (
    <div>
      <Section title="Add keyframe">
        <div className="flex gap-2"><select className="field-sm flex-1" value={prop} onChange={(e) => setProp(e.target.value as TrackProp)} aria-label="Property">{groups.map((g) => <optgroup key={g.g} label={g.g}>{g.props.map((k) => <option key={k} value={k}>{PROP_META[k].label}</option>)}</optgroup>)}</select>
          <button className="btn-key !px-2.5 !py-1 text-xs" onClick={() => s.addKeyframeHere(o.id, prop)}><Diamond className="h-3.5 w-3.5" />At {fmtMs(s.time)}</button></div>
      </Section>
      <Section title={`Keyframes (${allKfs.length})`}>
        {allKfs.length === 0 ? <p className="text-xs text-mist-500">No keyframes yet. Move the playhead, pick a property and add one, or describe the motion in the AI tab.</p> : (
          <ul className="max-h-56 space-y-0.5 overflow-y-auto">{allKfs.map(({ k, t }) => (
            <li key={k.id} className={`group flex items-center gap-2 rounded px-2 py-1 text-xs ${s.selectedKfs.includes(k.id) ? 'bg-brand-500/20' : 'hover:bg-ink-800'}`}>
              <button className="flex flex-1 items-center gap-2 text-left" onClick={() => { s.selectKf(k.id); s.setTime(k.time_ms); }}><span className="tabular-nums text-mist-300">{fmtMs(k.time_ms)}</span><span className="flex-1 truncate">{PROP_META[t.property].label}{t.source === 'ai_generated' && <span className="ml-1 text-brand-300">✦ AI</span>}</span><span className="tabular-nums text-mist-500">{typeof kfValueOf(k) === 'number' ? Math.round((kfValueOf(k) as number) * 100) / 100 : String(kfValueOf(k))}</span></button>
              <button className="hidden group-hover:block" aria-label="Duplicate at playhead" onClick={() => s.upsertKf(t, s.time, kfValueOf(k), k.easing, k.custom_easing_curve)}><Copy className="h-3 w-3" /></button>
              <button className="hidden text-bad group-hover:block" aria-label="Delete keyframe" onClick={() => s.removeKfs([k.id])}><Trash2 className="h-3 w-3" /></button>
            </li>))}</ul>)}
      </Section>
      {sel && (
        <>
          <Section title={`Transform animation · ${PROP_META[sel.t.property].label}`}>
            {isColor ? <input type="color" value={String(kfValueOf(sel.k))} onChange={(e) => s.updateKf(sel.k.id, { valueExtra: { color: e.target.value.toUpperCase() } })} /> : <NumField label="Value" value={Number(kfValueOf(sel.k))} step={PROP_META[sel.t.property].step} min={PROP_META[sel.t.property].min} max={PROP_META[sel.t.property].max} onChange={(n) => s.updateKf(sel.k.id, { valueNumeric: n })} />}
            <button className="mt-2 text-[11px] text-mist-500 underline" onClick={() => { const v = valueAt(o, tracks, s.kfs, sel.t.property, sel.k.time_ms); s.updateKf(sel.k.id, isColor ? { valueExtra: { color: String(v) } } : { valueNumeric: Number(v) }); }}>Set to current object value</button>
          </Section>
          <Section title="Easing">
            <div className="grid grid-cols-3 gap-1.5">{EASINGS.map((e) => <EasingSwatch key={e} kind={e} curve={e === 'custom' ? sel.k.custom_easing_curve || [0.25, 0.1, 0.25, 1] : null} active={sel.k.easing === e} onClick={() => s.updateKf(sel.k.id, e === 'custom' ? { easing: e, customEasingCurve: sel.k.custom_easing_curve || [0.25, 0.1, 0.25, 1] } : { easing: e })} />)}</div>
            {sel.k.easing === 'custom' && <div className="mt-2 grid grid-cols-4 gap-1.5">{(sel.k.custom_easing_curve || [0.25, 0.1, 0.25, 1]).map((n, i) => <NumField key={i} label={['x1', 'y1', 'x2', 'y2'][i]} value={n} step={0.05} min={i % 2 ? -2 : 0} max={i % 2 ? 3 : 1} onChange={(v) => { const c = [...(sel.k.custom_easing_curve || [0.25, 0.1, 0.25, 1])]; c[i] = v; s.updateKf(sel.k.id, { customEasingCurve: c }); }} />)}</div>}
          </Section>
          <Section title="Timing">
            <div className="grid grid-cols-2 gap-2"><NumField label="Delay (ms)" value={sel.k.time_ms} min={0} step={50} onChange={(n) => s.moveKfs([sel.k.id], Math.round(n) - sel.k.time_ms)} />
              <NumField label="Duration (ms)" value={next ? next.time_ms - sel.k.time_ms : 0} min={1} step={50} onChange={(n) => next && s.moveKfs([next.id], Math.round(n) - (next.time_ms - sel.k.time_ms))} /></div>
            {!next && <p className="mt-1 text-[11px] text-mist-700">Duration applies to the segment leading to the next keyframe.</p>}
          </Section>
        </>
      )}
      <Section title="Loop & playback" right={<button className="rounded p-0.5 hover:bg-ink-700" aria-label="Create track" onClick={() => s.addTrack(o.id, prop)}><Plus className="h-3.5 w-3.5" /></button>}>
        {tracks.length === 0 ? <p className="text-xs text-mist-500">Each animated property has its own loop mode and speed.</p> : <ul className="space-y-2">{tracks.map((t) => (
          <li key={t.id} className="rounded border border-ink-700 p-2 text-xs"><div className="mb-1.5 flex items-center justify-between"><span className="font-medium">{PROP_META[t.property].label}</span><button className="text-bad" aria-label={`Delete ${PROP_META[t.property].label} track`} onClick={() => confirm('Delete this track and its keyframes?') && s.removeTrack(t.id)}><Trash2 className="h-3 w-3" /></button></div>
            <div className="grid grid-cols-2 gap-2"><label><span className="mb-0.5 block text-[11px] text-mist-500">Loop</span><select className="field-sm" value={t.loop_mode} onChange={(e) => s.updateTrack(t.id, { loopMode: e.target.value })}><option value="none">Play once</option><option value="loop">Loop</option><option value="ping_pong">Ping-pong</option></select></label><NumField label="Speed" value={t.playback_speed} step={0.25} min={0.1} max={10} suffix="×" onChange={(n) => s.updateTrack(t.id, { playbackSpeed: n })} /></div></li>))}</ul>}
      </Section>
    </div>
  );
}
