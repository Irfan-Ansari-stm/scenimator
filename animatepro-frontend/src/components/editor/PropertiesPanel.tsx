'use client';
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical, Copy, Diamond, Lock, Trash2, Unlock } from 'lucide-react';
import { NumField, Section } from './Inputs';
import { useEditor, valueAt } from '@/lib/editorStore';
import { PROP_META } from '@/lib/anim';
import type { TrackProp } from '@/lib/types';

const SHAPES = ['rect', 'rounded', 'ellipse', 'triangle', 'star', 'line', 'arrow'];
export function PropertiesPanel() {
  const s = useEditor(); const o = s.objects.find((x) => x.id === s.selectedId); const p = s.project;
  if (!o || !p) return <div className="p-5 text-sm text-mist-500">Select an object on the canvas or timeline to edit its properties.</div>;
  const tr = s.tracks[o.id] || []; const v = (k: TrackProp) => Number(valueAt(o, tr, s.kfs, k, s.time)); const animated = (k: TrackProp) => { const t = tr.find((x) => x.property === k); return !!t && (s.kfs[t.id] || []).length > 0; };
  const W = (label: string, k: TrackProp, step = 1, min?: number, max?: number) => (
    <div className="relative"><NumField label={label} value={v(k)} step={step} min={min} max={max} onChange={(n) => s.setProp(o.id, k, n)} />
      <button className={`absolute right-0 top-0 ${animated(k) ? 'text-key-500' : 'text-mist-700 hover:text-key-400'}`} title="Add keyframe at playhead" aria-label={`Keyframe ${PROP_META[k].label}`} onClick={() => s.addKeyframeHere(o.id, k)}><Diamond className="h-3 w-3" /></button></div>
  );
  const prop = o.properties || {}; const setProps = (patch: Record<string, unknown>) => s.patchObject(o.id, { properties: { ...prop, ...patch } });
  const align = (how: string) => { const w = v('width') * v('scale_x'), h = v('height') * v('scale_y'); if (how === 'l') s.setProp(o.id, 'position_x', 0); if (how === 'c') s.setProp(o.id, 'position_x', Math.round((p.canvas_width - w) / 2)); if (how === 'r') s.setProp(o.id, 'position_x', Math.round(p.canvas_width - w)); if (how === 't') s.setProp(o.id, 'position_y', 0); if (how === 'm') s.setProp(o.id, 'position_y', Math.round((p.canvas_height - h) / 2)); if (how === 'b') s.setProp(o.id, 'position_y', Math.round(p.canvas_height - h)); };
  const parents = s.objects.filter((x) => x.id !== o.id && x.parent_object_id !== o.id);
  return (
    <div>
      <Section title="Object" right={<div className="flex gap-1"><button className="rounded p-1 hover:bg-ink-700" aria-label="Duplicate" onClick={() => s.duplicateObject(o.id)}><Copy className="h-3.5 w-3.5" /></button><button className="rounded p-1 hover:bg-ink-700" aria-label={o.is_locked ? 'Unlock' : 'Lock'} onClick={() => s.patchObject(o.id, { isLocked: !o.is_locked })}>{o.is_locked ? <Lock className="h-3.5 w-3.5 text-key-400" /> : <Unlock className="h-3.5 w-3.5" />}</button><button className="rounded p-1 text-bad hover:bg-ink-700" aria-label="Delete" onClick={() => s.removeObject(o.id)}><Trash2 className="h-3.5 w-3.5" /></button></div>}>
        <input key={o.id} className="field-sm" defaultValue={o.name || ''} aria-label="Object name" onBlur={(e) => e.target.value && e.target.value !== o.name && s.patchObject(o.id, { name: e.target.value })} />
        <p className="mt-1 text-[11px] text-mist-700">{o.object_type.replace('_', ' ')}{s.time > 0 && ' · edits to animated values create keyframes at the playhead'}</p>
      </Section>
      <Section title="Transform">
        <div className="grid grid-cols-2 gap-2">{W('X', 'position_x')}{W('Y', 'position_y')}{W('Width', 'width', 1, 0)}{W('Height', 'height', 1, 0)}{W('Rotation', 'rotation_deg')}{W('Opacity', 'opacity', 0.05, 0, 1)}{W('Scale X', 'scale_x', 0.05)}{W('Scale Y', 'scale_y', 0.05)}</div>
      </Section>
      <Section title="Align to canvas"><div className="flex gap-1">{[['l', AlignStartVertical, 'Align left'], ['c', AlignCenterVertical, 'Center horizontally'], ['r', AlignEndVertical, 'Align right'], ['t', AlignStartHorizontal, 'Align top'], ['m', AlignCenterHorizontal, 'Center vertically'], ['b', AlignEndHorizontal, 'Align bottom']].map(([k, I, l]: any) => <button key={k} className="flex-1 rounded border border-ink-600 py-1.5 hover:bg-ink-700" aria-label={l} title={l} onClick={() => align(k)}><I className="mx-auto h-4 w-4" /></button>)}</div></Section>
      <Section title="Appearance">
        <div className="grid grid-cols-3 items-end gap-2">
          <label><span className="mb-0.5 block text-[11px] text-mist-500">Fill</span><input type="color" value={String(valueAt(o, tr, s.kfs, 'fill_color', s.time))} onChange={(e) => s.setProp(o.id, 'fill_color', e.target.value.toUpperCase())} /></label>
          <label><span className="mb-0.5 block text-[11px] text-mist-500">Stroke</span><input type="color" value={o.stroke_color || '#000000'} onChange={(e) => s.patchObject(o.id, { strokeColor: e.target.value.toUpperCase() })} /></label>
          <NumField label="Stroke width" value={o.stroke_width} min={0} onChange={(n) => s.patchObject(o.id, { strokeWidth: n })} />
        </div>
        <button className="mt-2 text-[11px] text-mist-500 underline" onClick={() => s.addKeyframeHere(o.id, 'fill_color')}>Keyframe fill color</button>
        {o.object_type === 'shape' && <select className="field-sm mt-2" value={prop.shape || 'rect'} onChange={(e) => setProps({ shape: e.target.value })} aria-label="Shape">{SHAPES.map((x) => <option key={x}>{x}</option>)}</select>}
        {o.object_type === 'text' && <div className="mt-2 space-y-2"><textarea key={o.id} className="field-sm" rows={2} defaultValue={prop.text || ''} onBlur={(e) => setProps({ text: e.target.value })} aria-label="Text" />
          <div className="grid grid-cols-2 gap-2"><NumField label="Font size" value={prop.fontSize || 48} min={6} onChange={(n) => setProps({ fontSize: n })} /><label><span className="mb-0.5 block text-[11px] text-mist-500">Align</span><select className="field-sm" value={prop.align || 'left'} onChange={(e) => setProps({ align: e.target.value })}><option>left</option><option>center</option><option>right</option></select></label></div></div>}
      </Section>
      <Section title="Layer & rig">
        <div className="grid grid-cols-2 gap-2"><NumField label="Stack order" value={o.z_index} onChange={(n) => s.patchObject(o.id, { zIndex: Math.round(n) })} />
          <label><span className="mb-0.5 block text-[11px] text-mist-500">Parent</span><select className="field-sm" value={o.parent_object_id || ''} onChange={(e) => s.patchObject(o.id, { parentObjectId: e.target.value || null })}><option value="">None</option>{parents.map((x) => <option key={x.id} value={x.id}>{x.name || x.object_type}</option>)}</select></label></div>
        <div className="mt-2 flex gap-1"><button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => s.reorder(o.id, 1)}>Bring forward</button><button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => s.reorder(o.id, -1)}>Send backward</button></div>
        {s.objects.some((x) => x.parent_object_id === o.id) && <p className="mt-2 text-[11px] text-mist-500">Moving this part moves its child parts too. Child animation layers on top.</p>}
      </Section>
    </div>
  );
}
