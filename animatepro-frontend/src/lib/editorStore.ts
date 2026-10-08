'use client';
import { create } from 'zustand';
import { toast } from 'sonner';
import { api } from './api';
import { evalTrack, PROP_META } from './anim';
import type { Asset, Easing, Effect, EffectType, Keyframe, Obj, Project, Scene, Track, TrackProp } from './types';

type Patch = Partial<Record<string, any>>;
const SNAKE: Record<string, keyof Obj> = {
  parentObjectId: 'parent_object_id', assetId: 'asset_id', objectType: 'object_type', name: 'name', zIndex: 'z_index', isVisible: 'is_visible', isLocked: 'is_locked',
  positionX: 'position_x', positionY: 'position_y', width: 'width', height: 'height', rotationDeg: 'rotation_deg', scaleX: 'scale_x', scaleY: 'scale_y', opacity: 'opacity',
  fillColor: 'fill_color', strokeColor: 'stroke_color', strokeWidth: 'stroke_width', properties: 'properties',
};
const CAMEL = Object.fromEntries(Object.entries(SNAKE).map(([c, s]) => [s, c]));
const toRow = (p: Patch) => Object.fromEntries(Object.entries(p).map(([k, v]) => [SNAKE[k], v]));
const errText = (e: unknown) => (e instanceof Error ? e.message : 'Request failed');
interface Cmd { label: string; undo: () => Promise<void>; redo: () => Promise<void> }
export const ANIM_PROPS: TrackProp[] = ['position_x', 'position_y', 'scale_x', 'scale_y', 'rotation_deg', 'opacity', 'width', 'height', 'fill_color'];

interface S {
  project: Project | null; scenes: Scene[]; sceneId: string | null; objects: Obj[];
  tracks: Record<string, Track[]>; kfs: Record<string, Keyframe[]>; effects: Record<string, Effect[]>; sceneEffects: Effect[];
  selectedId: string | null; selectedKfs: string[]; clipboardObj: Obj | null; clipboardKfs: { rel: number; property: TrackProp; kf: Keyframe }[];
  time: number; playing: boolean; loop: boolean; speed: number;
  save: 'saved' | 'saving' | 'error'; savedAt: number | null; loading: boolean; error: string | null;
  past: Cmd[]; future: Cmd[];
  load: (projectId: string) => Promise<void>; loadScene: (sceneId: string) => Promise<void>; reloadAnim: (objectId?: string) => Promise<void>;
  select: (id: string | null) => void; selectKf: (id: string | null, additive?: boolean) => void;
  setTime: (t: number) => void; setPlaying: (p: boolean) => void; setLoop: (l: boolean) => void; setSpeed: (s: number) => void;
  updateProject: (p: Partial<{ name: string; canvasWidth: number; canvasHeight: number; frameRate: number; durationMs: number; backgroundColor: string }>) => Promise<void>;
  addScene: () => Promise<void>; updateScene: (id: string, p: { name?: string; position?: number; durationMs?: number }) => Promise<void>; removeScene: (id: string) => Promise<void>;
  addObject: (body: Patch & { objectType: Obj['object_type'] }, opts?: { select?: boolean; record?: boolean }) => Promise<Obj | null>;
  addAsset: (a: Asset) => Promise<void>;
  patchObject: (id: string, p: Patch, record?: boolean) => Promise<void>;
  setProp: (id: string, prop: TrackProp, value: number | string) => Promise<void>;
  removeObject: (id: string, record?: boolean) => Promise<void>; duplicateObject: (id?: string | null) => Promise<void>; copy: () => void; cut: () => Promise<void>; paste: () => Promise<void>;
  reorder: (id: string, dir: 1 | -1) => Promise<void>;
  addTrack: (objectId: string, prop: TrackProp) => Promise<Track | null>; updateTrack: (id: string, p: { loopMode?: string; playbackSpeed?: number }) => Promise<void>; removeTrack: (trackId: string) => Promise<void>;
  upsertKf: (track: Track, timeMs: number, value: number | string, easing?: Easing, curve?: number[] | null) => Promise<void>;
  updateKf: (id: string, p: { valueNumeric?: number; valueExtra?: Record<string, unknown>; easing?: string; customEasingCurve?: number[] }) => Promise<void>;
  moveKfs: (ids: string[], deltaMs: number) => Promise<void>; removeKfs: (ids: string[], record?: boolean) => Promise<void>; copyKfs: () => void; pasteKfs: () => Promise<void>;
  addKeyframeHere: (objectId: string, prop: TrackProp) => Promise<void>;
  saveEffect: (target: { objectId?: string; sceneId?: string }, type: EffectType, params: Record<string, any>, enabled?: boolean) => Promise<void>; removeEffect: (e: Effect) => Promise<void>;
  undo: () => Promise<void>; redo: () => Promise<void>;
}

export const useEditor = create<S>((set, get) => {
  const run = async <T,>(fn: () => Promise<T>, quiet = false): Promise<T | null> => {
    set({ save: 'saving' });
    try { const r = await fn(); set({ save: 'saved', savedAt: Date.now() }); return r; }
    catch (e) { set({ save: 'error' }); if (!quiet) toast.error(errText(e)); return null; }
  };
  const push = (c: Cmd) => set((s) => ({ past: [...s.past.slice(-99), c], future: [] }));
  const sortKfs = (a: Keyframe[]) => [...a].sort((x, y) => x.time_ms - y.time_ms);
  const setObj = (id: string, row: Partial<Obj>) => set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...row } : o)) }));
  const loadObjAnim = async (objectId: string) => {
    const [tr, fx] = await Promise.all([api.anim.tracks(objectId), api.effects.forObject(objectId)]);
    const kfArr = await Promise.all(tr.map((t) => api.anim.keyframes(t.id)));
    return { tr, fx, kf: Object.fromEntries(tr.map((t, i) => [t.id, sortKfs(kfArr[i])])) };
  };

  return {
    project: null, scenes: [], sceneId: null, objects: [], tracks: {}, kfs: {}, effects: {}, sceneEffects: [],
    selectedId: null, selectedKfs: [], clipboardObj: null, clipboardKfs: [], time: 0, playing: false, loop: false, speed: 1,
    save: 'saved', savedAt: null, loading: true, error: null, past: [], future: [],

    async load(projectId) {
      set({ loading: true, error: null, past: [], future: [], selectedId: null, time: 0, playing: false });
      try {
        const [project, scenes] = await Promise.all([api.projects.get(projectId), api.scenes.list(projectId)]);
        set({ project, scenes, sceneId: scenes[0]?.id ?? null });
        if (scenes[0]) await get().loadScene(scenes[0].id);
        set({ loading: false });
      } catch (e) { set({ loading: false, error: errText(e) }); }
    },
    async loadScene(sceneId) {
      set({ sceneId, selectedId: null, selectedKfs: [], time: 0, playing: false });
      const [objects, sceneEffects] = await Promise.all([api.objects.list(sceneId), api.effects.forScene(sceneId)]);
      const all = await Promise.all(objects.map((o) => loadObjAnim(o.id)));
      const tracks: S['tracks'] = {}, effects: S['effects'] = {}; let kfs: S['kfs'] = {};
      objects.forEach((o, i) => { tracks[o.id] = all[i].tr; effects[o.id] = all[i].fx; kfs = { ...kfs, ...all[i].kf }; });
      set({ objects, tracks, kfs, effects, sceneEffects });
    },
    async reloadAnim(objectId) {
      const ids = objectId ? [objectId] : get().objects.map((o) => o.id);
      const res = await Promise.all(ids.map(loadObjAnim));
      set((s) => { const tracks = { ...s.tracks }, effects = { ...s.effects }; let kfs = { ...s.kfs };
        ids.forEach((id, i) => { (s.tracks[id] || []).forEach((t) => delete kfs[t.id]); tracks[id] = res[i].tr; effects[id] = res[i].fx; kfs = { ...kfs, ...res[i].kf }; });
        return { tracks, effects, kfs }; });
    },
    select: (id) => set({ selectedId: id, selectedKfs: [] }),
    selectKf: (id, additive) => set((s) => ({ selectedKfs: !id ? [] : additive ? (s.selectedKfs.includes(id) ? s.selectedKfs.filter((x) => x !== id) : [...s.selectedKfs, id]) : [id] })),
    setTime: (t) => set({ time: Math.max(0, Math.round(t)) }),
    setPlaying: (playing) => set({ playing }), setLoop: (loop) => set({ loop }), setSpeed: (speed) => set({ speed }),

    async updateProject(p) {
      const r = await run(() => api.projects.update(get().project!.id, p));
      if (r) set({ project: r });
    },
    async addScene() {
      const r = await run(() => api.scenes.create(get().project!.id, {}));
      if (r) { set((s) => ({ scenes: [...s.scenes, r] })); await get().loadScene(r.id); }
    },
    async updateScene(id, p) {
      const r = await run(() => api.scenes.update(id, p));
      if (r) set((s) => ({ scenes: [...s.scenes.map((x) => (x.id === id ? r : x))].sort((a, b) => a.position - b.position) }));
    },
    async removeScene(id) {
      if (get().scenes.length <= 1) return void toast.error('A project needs at least one scene.');
      const ok = await run(async () => { await api.scenes.remove(id); return true; });
      if (ok) { const scenes = get().scenes.filter((s) => s.id !== id); set({ scenes }); if (get().sceneId === id) await get().loadScene(scenes[0].id); }
    },

    async addObject(body, opts = {}) {
      const sceneId = get().sceneId; if (!sceneId) return null;
      const z = Math.max(0, ...get().objects.map((o) => o.z_index)) + 1;
      const b = { zIndex: z, ...body } as Record<string, unknown>;
      const o = await run(() => api.objects.create(sceneId, b));
      if (!o) return null;
      set((s) => ({ objects: [...s.objects, o], tracks: { ...s.tracks, [o.id]: [] }, effects: { ...s.effects, [o.id]: [] }, selectedId: opts.select === false ? s.selectedId : o.id }));
      if (opts.record !== false) { const ref = { id: o.id }; push({ label: 'Add object', undo: () => get().removeObject(ref.id, false), redo: async () => { const n = await get().addObject(body, { record: false }); if (n) ref.id = n.id; } }); }
      return o;
    },
    async addAsset(a) {
      const cv = get().project!;
      const w = a.width && a.width < cv.canvas_width ? a.width : Math.round(cv.canvas_width * 0.25);
      const h = a.width && a.height ? Math.round((w * a.height) / a.width) : w;
      const base = { assetId: a.id, name: a.name, width: w, height: h, positionX: Math.round((cv.canvas_width - w) / 2), positionY: Math.round((cv.canvas_height - h) / 2) };
      if (a.category === 'audio') { await get().addObject({ ...base, objectType: 'audio', width: 60, height: 60, positionX: 20, positionY: 20 }); return; }
      if (a.is_rigged && a.rig_definition?.length) {
        const parts = a.rig_definition; const made: Record<string, Obj> = {};
        const root = parts.find((p) => !p.parent) || parts[0];
        const rootObj = await get().addObject({ ...base, objectType: 'character_part', name: root.name, properties: { rig: true, characterName: a.name } }, { record: false });
        if (!rootObj) return; made[root.name] = rootObj;
        const rest = parts.filter((p) => p !== root); const pw = Math.round(w / 3), ph = Math.round(h / 3);
        for (let i = 0; i < rest.length; i++) {
          const parent = made[rest[i].parent || root.name] || rootObj;
          const c = await get().addObject({ objectType: 'character_part', parentObjectId: parent.id, assetId: a.id, name: rest[i].name, width: pw, height: ph, positionX: (i % 3) * pw, positionY: Math.floor(i / 3) * ph + h, properties: { rig: true } }, { record: false, select: false });
          if (c) made[rest[i].name] = c;
        }
        set({ selectedId: rootObj.id }); toast.success(`Added rigged character "${a.name}"`); return;
      }
      await get().addObject({ ...base, objectType: a.category === 'shape' ? 'shape' : 'image', properties: a.category === 'shape' ? { shape: 'rect' } : {}, fillColor: a.category === 'shape' ? '#6E56FF' : undefined });
    },
    async patchObject(id, p, record = true) {
      const before = get().objects.find((o) => o.id === id); if (!before) return;
      const prev: Patch = {}; Object.keys(p).forEach((k) => (prev[k] = (before as any)[SNAKE[k]]));
      setObj(id, toRow(p) as Partial<Obj>);
      const r = await run(() => api.objects.update(id, p), true);
      if (!r) { setObj(id, toRow(prev) as Partial<Obj>); toast.error('Could not save change'); return; }
      if (record) push({ label: 'Edit object', undo: () => get().patchObject(id, prev, false), redo: () => get().patchObject(id, p, false) });
    },
    async setProp(id, prop, value) {
      const { tracks, kfs, time } = get(); const t = (tracks[id] || []).find((x) => x.property === prop);
      if (t && (kfs[t.id] || []).length > 0) return get().upsertKf(t, time, value);
      const key = PROP_META[prop].objKey; if (!key) return;
      return get().patchObject(id, { [CAMEL[key as string]]: value });
    },
    async removeObject(id, record = true) {
      const o = get().objects.find((x) => x.id === id); if (!o) return;
      const ok = await run(async () => { await api.objects.remove(id); return true; }); if (!ok) return;
      const ids = new Set([id]); let grew = true;
      while (grew) { grew = false; get().objects.forEach((x) => { if (x.parent_object_id && ids.has(x.parent_object_id) && !ids.has(x.id)) { ids.add(x.id); grew = true; } }); }
      set((s) => ({ objects: s.objects.filter((x) => !ids.has(x.id)), selectedId: ids.has(s.selectedId || '') ? null : s.selectedId }));
      if (record) { const ref = { id }; const snap = { ...o }; push({ label: 'Delete object', undo: async () => { const n = await get().addObject(snapToBody(snap), { record: false }); if (n) ref.id = n.id; }, redo: () => get().removeObject(ref.id, false) }); }
    },
    async duplicateObject(id) {
      const o = get().objects.find((x) => x.id === (id ?? get().selectedId)); if (!o) return;
      await get().addObject({ ...snapToBody(o), name: `${o.name || 'Object'} copy`, positionX: o.position_x + 30, positionY: o.position_y + 30 });
    },
    copy() { const o = get().objects.find((x) => x.id === get().selectedId); if (o) { set({ clipboardObj: o }); toast.success('Copied'); } },
    async cut() { get().copy(); if (get().selectedId) await get().removeObject(get().selectedId!); },
    async paste() { const o = get().clipboardObj; if (o) await get().addObject({ ...snapToBody(o), positionX: o.position_x + 30, positionY: o.position_y + 30, parentObjectId: null }); },
    async reorder(id, dir) {
      const sorted = [...get().objects].sort((a, b) => a.z_index - b.z_index); const i = sorted.findIndex((o) => o.id === id); const j = i + dir;
      if (i < 0 || j < 0 || j >= sorted.length) return;
      const a = sorted[i], b = sorted[j]; const za = a.z_index === b.z_index ? a.z_index + dir : b.z_index;
      await get().patchObject(a.id, { zIndex: za }); if (a.z_index !== b.z_index) await get().patchObject(b.id, { zIndex: a.z_index });
    },

    async addTrack(objectId, prop) {
      const ex = (get().tracks[objectId] || []).find((t) => t.property === prop); if (ex) return ex;
      const t = await run(() => api.anim.createTrack(objectId, { property: prop })); if (!t) return null;
      set((s) => ({ tracks: { ...s.tracks, [objectId]: [...(s.tracks[objectId] || []), t] }, kfs: { ...s.kfs, [t.id]: [] } })); return t;
    },
    async updateTrack(id, p) { const r = await run(() => api.anim.updateTrack(id, p)); if (r) set((s) => ({ tracks: Object.fromEntries(Object.entries(s.tracks).map(([k, v]) => [k, v.map((t) => (t.id === id ? r : t))])) })); },
    async removeTrack(trackId) {
      const ok = await run(async () => { await api.anim.removeTrack(trackId); return true; }); if (!ok) return;
      set((s) => { const kfs = { ...s.kfs }; delete kfs[trackId]; return { kfs, tracks: Object.fromEntries(Object.entries(s.tracks).map(([k, v]) => [k, v.filter((t) => t.id !== trackId)])) }; });
    },
    async upsertKf(track, timeMs, value, easing, curve) {
      const isColor = typeof value === 'string'; const existing = (get().kfs[track.id] || []).find((k) => k.time_ms === timeMs);
      const before = existing ? { ...existing } : null;
      const body = { timeMs, ...(isColor ? { valueExtra: { color: value } } : { valueNumeric: value as number }), easing: easing ?? existing?.easing ?? 'ease_in_out', ...(curve ? { customEasingCurve: curve } : {}) };
      const kf = await run(() => api.anim.createKeyframe(track.id, body)); if (!kf) return;
      set((s) => ({ kfs: { ...s.kfs, [track.id]: sortKfs([...(s.kfs[track.id] || []).filter((k) => k.time_ms !== timeMs), kf]) } }));
      const ref = { id: kf.id };
      push({ label: 'Keyframe', undo: async () => { if (before) await get().upsertKf(track, timeMs, kfValueOf(before), before.easing, before.custom_easing_curve); else await get().removeKfs([ref.id], false); }, redo: () => get().upsertKf(track, timeMs, value, easing) });
    },
    async updateKf(id, p) {
      const r = await run(() => api.anim.updateKeyframe(id, p)); if (!r) return;
      set((s) => ({ kfs: { ...s.kfs, [r.track_id]: sortKfs((s.kfs[r.track_id] || []).map((k) => (k.id === id ? r : k))) } }));
    },
    async moveKfs(ids, delta) {
      if (!delta) return;
      const all = Object.values(get().kfs).flat().filter((k) => ids.includes(k.id));
      const ordered = [...all].sort((a, b) => (delta > 0 ? b.time_ms - a.time_ms : a.time_ms - b.time_ms));
      const newIds: string[] = [];
      for (const k of ordered) {
        const nt = Math.max(0, k.time_ms + delta); if (nt === k.time_ms) continue;
        const created = await run(() => api.anim.createKeyframe(k.track_id, { timeMs: nt, ...(k.value_extra ? { valueExtra: k.value_extra } : { valueNumeric: Number(k.value_numeric ?? 0) }), easing: k.easing, ...(k.custom_easing_curve ? { customEasingCurve: k.custom_easing_curve } : {}) }), true);
        if (!created) continue; await run(async () => { await api.anim.removeKeyframe(k.id); return true; }, true); newIds.push(created.id);
      }
      await get().reloadAnim(); set({ selectedKfs: [...new Set(newIds)] });
    },
    async removeKfs(ids, record = true) {
      const gone = Object.values(get().kfs).flat().filter((k) => ids.includes(k.id));
      for (const k of gone) { const ok = await run(async () => { await api.anim.removeKeyframe(k.id); return true; }); if (!ok) continue; set((s) => ({ kfs: { ...s.kfs, [k.track_id]: (s.kfs[k.track_id] || []).filter((x) => x.id !== k.id) }, selectedKfs: s.selectedKfs.filter((x) => x !== k.id) })); }
      if (record && gone.length) push({ label: 'Delete keyframes', undo: async () => { for (const k of gone) { const t = Object.values(get().tracks).flat().find((x) => x.id === k.track_id); if (t) await get().upsertKf(t, k.time_ms, kfValueOf(k), k.easing, k.custom_easing_curve); } }, redo: () => get().removeKfs(gone.map((g) => g.id), false) });
    },
    copyKfs() {
      const sel = Object.values(get().kfs).flat().filter((k) => get().selectedKfs.includes(k.id)); if (!sel.length) return;
      const t0 = Math.min(...sel.map((k) => k.time_ms)); const trs = Object.values(get().tracks).flat();
      set({ clipboardKfs: sel.map((k) => ({ rel: k.time_ms - t0, property: trs.find((t) => t.id === k.track_id)!.property, kf: k })) }); toast.success(`Copied ${sel.length} keyframe${sel.length > 1 ? 's' : ''}`);
    },
    async pasteKfs() {
      const { clipboardKfs, selectedId, time } = get(); if (!selectedId || !clipboardKfs.length) return void toast('Select an object, move the playhead, then paste.');
      for (const c of clipboardKfs) { const t = await get().addTrack(selectedId, c.property); if (t) await get().upsertKf(t, time + c.rel, kfValueOf(c.kf), c.kf.easing, c.kf.custom_easing_curve); }
    },
    async addKeyframeHere(objectId, prop) {
      const t = await get().addTrack(objectId, prop); if (!t) return; const o = get().objects.find((x) => x.id === objectId)!;
      const cur = valueAt(o, get().tracks[objectId] || [], get().kfs, prop, get().time);
      await get().upsertKf(t, get().time, cur);
    },

    async saveEffect(target, type, params, enabled = true) {
      const list = target.objectId ? get().effects[target.objectId] || [] : get().sceneEffects; const ex = list.find((e) => e.effect_type === type);
      const r = await run(() => ex ? api.effects.update(ex.id, { params, isEnabled: enabled }) : target.objectId ? api.effects.createForObject(target.objectId, { effectType: type, params, isEnabled: enabled }) : api.effects.createForScene(target.sceneId!, { effectType: type, params, isEnabled: enabled }));
      if (!r) return;
      set((s) => target.objectId ? { effects: { ...s.effects, [target.objectId!]: ex ? (s.effects[target.objectId!] || []).map((e) => (e.id === r.id ? r : e)) : [...(s.effects[target.objectId!] || []), r] } } : { sceneEffects: ex ? s.sceneEffects.map((e) => (e.id === r.id ? r : e)) : [...s.sceneEffects, r] });
    },
    async removeEffect(e) {
      const ok = await run(async () => { await api.effects.remove(e.id); return true; }); if (!ok) return;
      set((s) => ({ sceneEffects: s.sceneEffects.filter((x) => x.id !== e.id), effects: Object.fromEntries(Object.entries(s.effects).map(([k, v]) => [k, v.filter((x) => x.id !== e.id)])) }));
    },

    async undo() { const c = get().past.at(-1); if (!c) return; set((s) => ({ past: s.past.slice(0, -1) })); const before = get().past.length; await c.undo(); set((s) => ({ past: s.past.slice(0, before), future: [...s.future, c] })); },
    async redo() { const c = get().future.at(-1); if (!c) return; set((s) => ({ future: s.future.slice(0, -1) })); const before = get().past.length; await c.redo(); set((s) => ({ past: [...s.past.slice(0, before), c] })); },
  };
});

export const kfValueOf = (k: Keyframe): number | string => (k.value_extra?.color ? k.value_extra.color : Number(k.value_numeric ?? 0));
function snapToBody(o: Obj): Patch & { objectType: Obj['object_type'] } {
  return { objectType: o.object_type, parentObjectId: o.parent_object_id, assetId: o.asset_id, name: o.name || undefined, zIndex: o.z_index, isVisible: o.is_visible, isLocked: o.is_locked, positionX: o.position_x, positionY: o.position_y, width: o.width, height: o.height, rotationDeg: o.rotation_deg, scaleX: o.scale_x, scaleY: o.scale_y, opacity: o.opacity, fillColor: o.fill_color, strokeColor: o.stroke_color, strokeWidth: o.stroke_width, properties: o.properties };
}
/** Current (possibly animated) value of a property for an object at time t. */
export function valueAt(o: Obj, tracks: Track[], kfs: Record<string, Keyframe[]>, prop: TrackProp, t: number): number | string {
  const tr = tracks.find((x) => x.property === prop);
  if (tr && kfs[tr.id]?.length) { const v = evalTrack(tr, kfs[tr.id], t, 0); if (v !== null) return v; }
  const key = PROP_META[prop].objKey;
  if (key) { const v = o[key]; return prop === 'fill_color' ? (v as string) || '#6E56FF' : Number(v ?? PROP_META[prop].def); }
  return PROP_META[prop].def;
}
