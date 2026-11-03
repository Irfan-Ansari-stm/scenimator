'use client';
import { create } from 'zustand';
import { toast } from 'sonner';
import { api } from './api';
import { evalTrack, PROP_META } from './anim';
import { assetUrl } from './utils';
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
export const ANIM_PROPS: TrackProp[] = ['position_x', 'position_y', 'scale_x', 'scale_y', 'rotation_deg', 'opacity', 'width', 'height', 'fill_color', 'stroke_color', 'stroke_width'];

interface S {
  project: Project | null; scenes: Scene[]; sceneId: string | null; objects: Obj[];
  tracks: Record<string, Track[]>; kfs: Record<string, Keyframe[]>; effects: Record<string, Effect[]>; sceneEffects: Effect[];
  selectedId: string | null; selectedKfs: string[]; soloId: string | null; clipboardObj: Obj | null; clipboardKfs: { rel: number; property: TrackProp; kf: Keyframe }[];
  time: number; playing: boolean; loop: boolean; speed: number;
  save: 'saved' | 'saving' | 'error'; savedAt: number | null; loading: boolean; error: string | null;
  past: Cmd[]; future: Cmd[];
  load: (projectId: string) => Promise<void>; loadScene: (sceneId: string) => Promise<void>; reloadAnim: (objectId?: string) => Promise<void>;
  select: (id: string | null) => void; selectKf: (id: string | null, additive?: boolean) => void; setSolo: (id: string | null) => void;
  setTime: (t: number) => void; setPlaying: (p: boolean) => void; setLoop: (l: boolean) => void; setSpeed: (s: number) => void;
  stepFrame: (deltaFrames: number) => void; jumpToNextKf: () => void; jumpToPrevKf: () => void;
  updateProject: (p: Partial<{ name: string; canvasWidth: number; canvasHeight: number; frameRate: number; durationMs: number; backgroundColor: string }>) => Promise<void>;
  addScene: () => Promise<void>; duplicateScene: (id: string) => Promise<void>; updateScene: (id: string, p: { name?: string; position?: number; durationMs?: number; transitionType?: string; transitionDurationMs?: number; backgroundColor?: string }) => Promise<void>; removeScene: (id: string) => Promise<void>;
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
  keyframeAllTransform: (objectId: string) => Promise<void>;
  applyMotionPreset: (objectId: string, preset: string) => Promise<void>;
  groupSelected: () => Promise<void>;
  ungroup: (id?: string) => Promise<void>;
  saveEffect: (target: { objectId?: string; sceneId?: string }, type: EffectType, params: Record<string, any>, enabled?: boolean, record?: boolean) => Promise<void>;
  removeEffect: (e: Effect, record?: boolean) => Promise<void>;
  setLiveEffectParams: (target: { objectId?: string; sceneId?: string }, type: EffectType, params: Record<string, any>) => void;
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
    selectedId: null, selectedKfs: [], soloId: null, clipboardObj: null, clipboardKfs: [], time: 0, playing: false, loop: false, speed: 1,
    save: 'saved', savedAt: null, loading: true, error: null, past: [], future: [],

    async load(projectId) {
      set({ loading: true, error: null, past: [], future: [], selectedId: null, soloId: null, time: 0, playing: false });
      try {
        const [project, scenes] = await Promise.all([api.projects.get(projectId), api.scenes.list(projectId)]);
        set({ project, scenes, sceneId: scenes[0]?.id ?? null });
        if (scenes[0]) await get().loadScene(scenes[0].id);
        set({ loading: false });
      } catch (e) { set({ loading: false, error: errText(e) }); }
    },
    async loadScene(sceneId) {
      set({ sceneId, selectedId: null, selectedKfs: [], soloId: null, time: 0, playing: false });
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
    setSolo: (id) => set((s) => ({ soloId: s.soloId === id ? null : id })),
    setTime: (t) => set({ time: Math.max(0, Math.round(t)) }),
    setPlaying: (playing) => set({ playing }), setLoop: (loop) => set({ loop }), setSpeed: (speed) => set({ speed }),

    stepFrame(deltaFrames) {
      const fps = get().project?.frame_rate || 30;
      const frameDurationMs = 1000 / fps;
      const curScene = get().scenes.find((s) => s.id === get().sceneId);
      const maxMs = curScene?.duration_ms ?? get().project?.duration_ms ?? 10000;
      const curFrame = Math.round(get().time / frameDurationMs);
      const newFrame = Math.max(0, curFrame + deltaFrames);
      const newTime = Math.min(maxMs, Math.round(newFrame * frameDurationMs));
      get().setTime(newTime);
    },

    jumpToNextKf() {
      const { time, selectedId, tracks, kfs } = get();
      const allKfs = selectedId
        ? (tracks[selectedId] || []).flatMap((t) => kfs[t.id] || [])
        : Object.values(kfs).flat();
      const next = allKfs
        .filter((k) => k.time_ms > time + 5)
        .sort((a, b) => a.time_ms - b.time_ms)[0];
      if (next) get().setTime(next.time_ms);
    },

    jumpToPrevKf() {
      const { time, selectedId, tracks, kfs } = get();
      const allKfs = selectedId
        ? (tracks[selectedId] || []).flatMap((t) => kfs[t.id] || [])
        : Object.values(kfs).flat();
      const prev = allKfs
        .filter((k) => k.time_ms < time - 5)
        .sort((a, b) => b.time_ms - a.time_ms)[0];
      if (prev) get().setTime(prev.time_ms);
    },

    async updateProject(p) {
      const r = await run(() => api.projects.update(get().project!.id, p));
      if (r) set({ project: r });
    },
    async addScene() {
      const r = await run(() => api.scenes.create(get().project!.id, {}));
      if (r) { set((s) => ({ scenes: [...s.scenes, r] })); await get().loadScene(r.id); }
    },
    async duplicateScene(id) {
      const r = await run(() => api.scenes.duplicate(id));
      if (r) {
        set((s) => ({ scenes: [...s.scenes, r].sort((a, b) => a.position - b.position) }));
        await get().loadScene(r.id);
        toast.success(`Duplicated scene: ${r.name}`);
      }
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
      const cv = get().project;
      if (!cv) return;
      const canvasW = cv.canvas_width || 1920;
      const canvasH = cv.canvas_height || 1080;

      // 1. Resolve source image / svg / vector with comprehensive fallback
      const imgSrc =
        assetUrl(a) ||
        (a as any).src ||
        (a as any).previewUrl ||
        (a as any).preview_url ||
        (a as any).downloadUrl ||
        (a as any).download_url ||
        (a as any).thumbnailUrl ||
        (a as any).thumbnail_url ||
        (a as any).storage_key ||
        (a as any).storageKey ||
        null;

      const rawSvg = (a as any).svgData || (a as any).svg_data || null;

      // 2. Aspect Ratio & Dimension Calculation
      const origW = Number(a.width) || 0;
      const origH = Number(a.height) || 0;
      const aspect = origW > 0 && origH > 0 ? origW / origH : 1;

      let w = 400;
      let h = 400;

      const cat = (a.category || '').toLowerCase();
      const subcat = ((a as any).subcategory || '').toLowerCase();

      if (cat === 'background' || subcat === 'background') {
        w = canvasW;
        h = canvasH;
      } else if (cat === 'vehicle' || subcat === 'vehicle') {
        w = Math.round(Math.min(canvasW * 0.42, 600));
        h = origW > 0 && origH > 0 ? Math.round(w / aspect) : Math.round(w * 0.55);
      } else if (cat === 'character' || cat === 'character_parts') {
        h = Math.round(Math.min(canvasH * 0.58, 540));
        w = origW > 0 && origH > 0 ? Math.round(h * aspect) : Math.round(h * 0.55);
      } else if (cat === 'animal') {
        w = Math.round(Math.min(canvasW * 0.35, 450));
        h = origW > 0 && origH > 0 ? Math.round(w / aspect) : Math.round(w * 0.75);
      } else if (cat === 'prop' || cat === 'vector' || cat === 'illustration') {
        w = Math.round(Math.min(canvasW * 0.3, 380));
        h = origW > 0 && origH > 0 ? Math.round(w / aspect) : w;
      } else {
        w = origW > 0 && origW < canvasW * 0.5 ? origW : Math.round(canvasW * 0.28);
        h = origW > 0 && origH > 0 ? Math.round((w * origH) / origW) : w;
      }

      // Constrain oversized assets within 95% of canvas while preserving aspect ratio
      if (w > canvasW && cat !== 'background') {
        w = Math.round(canvasW * 0.9);
        h = Math.round(w / aspect);
      }
      if (h > canvasH && cat !== 'background') {
        h = Math.round(canvasH * 0.9);
        w = Math.round(h * aspect);
      }

      // 3. Canvas Placement (center of canvas or explicit drag-and-drop location)
      const explicitX = (a as any).positionX ?? (a as any).position_x;
      const explicitY = (a as any).positionY ?? (a as any).position_y;
      const posX =
        typeof explicitX === 'number'
          ? Math.max(0, Math.min(canvasW - w, Math.round(explicitX)))
          : cat === 'background'
          ? 0
          : Math.round((canvasW - w) / 2);
      const posY =
        typeof explicitY === 'number'
          ? Math.max(0, Math.min(canvasH - h, Math.round(explicitY)))
          : cat === 'background'
          ? 0
          : Math.round((canvasH - h) / 2);

      if (cat === 'audio') {
        await get().addObject({
          assetId: a.id,
          name: a.name,
          objectType: 'audio',
          width: 60,
          height: 60,
          positionX: 20,
          positionY: 20,
          properties: {
            src: imgSrc,
            durationMs: (a as any).duration_ms || (a as any).metadata?.duration || 10000,
            volume: 1,
            muted: false,
            loop: false,
          },
        });
        return;
      }

      const properties: Record<string, unknown> = {
        src: imgSrc,
        svgData: rawSvg,
        category: a.category,
        subcategory: (a as any).subcategory,
        authorName: (a as any).author_name || (a as any).authorName,
        license: a.license,
        origWidth: origW,
        origHeight: origH,
        aspectRatio: aspect,
        isRigged: Boolean(a.is_rigged || (a as any).isRigged),
      };

      const base = {
        assetId: a.id,
        name: a.name || 'Imported Asset',
        width: w,
        height: h,
        positionX: posX,
        positionY: posY,
        properties,
      };

      const isRigged = Boolean(a.is_rigged || (a as any).isRigged);
      const rigDef = a.rig_definition || (a as any).rigDefinition;

      let createdRoot: Obj | null = null;

      if (isRigged && Array.isArray(rigDef) && rigDef.length > 0) {
        // Create root visual character object with the full artwork
        const rootObj = await get().addObject(
          {
            ...base,
            objectType: 'character_part',
            name: a.name,
            properties: { ...properties, rig: true, isCharacterRoot: true },
          },
          { record: false }
        );

        if (!rootObj) return;
        createdRoot = rootObj;

        // Create kinematic child parts parented to the root object
        const made: Record<string, Obj> = { [a.name]: rootObj };
        for (let i = 0; i < rigDef.length; i++) {
          const part = rigDef[i];
          const parent = part.parent && made[part.parent] ? made[part.parent] : rootObj;
          const pw = part.w ? Math.round((part.w / (origW || 300)) * w) : Math.round(w / 3);
          const ph = part.h ? Math.round((part.h / (origH || 500)) * h) : Math.round(h / 3);
          const px = part.x ? Math.round((part.x / (origW || 300)) * w) : Math.round((i % 2) * pw);
          const py = part.y ? Math.round((part.y / (origH || 500)) * h) : Math.round(Math.floor(i / 2) * ph);

          const c = await get().addObject(
            {
              objectType: 'character_part',
              parentObjectId: parent.id,
              assetId: a.id,
              name: part.name,
              width: pw,
              height: ph,
              positionX: px,
              positionY: py,
              properties: { rig: true, bone: true, pivot: part.pivot },
            },
            { record: false, select: false }
          );
          if (c) made[part.name] = c;
        }

        set({ selectedId: rootObj.id });
      } else {
        const newObj = await get().addObject({
          ...base,
          objectType: cat === 'shape' ? 'shape' : 'image',
          properties: {
            ...(cat === 'shape' ? { shape: 'rect' } : {}),
            ...properties,
          },
          fillColor: cat === 'shape' ? '#6E56FF' : undefined,
        });
        createdRoot = newObj;
      }

      // Add pre-baked animation motion tracks & keyframes
      const tracks =
        (a as any).tracks ||
        (a as any).animation_metadata?.tracks ||
        (a as any).animationMetadata?.tracks;

      if (createdRoot && Array.isArray(tracks) && tracks.length > 0) {
        for (const t of tracks) {
          const track = await get().addTrack(createdRoot.id, t.property);
          if (track && Array.isArray(t.keyframes)) {
            for (const kf of t.keyframes) {
              await get().upsertKf(track, kf.timeMs, kf.valueNumeric, kf.easing || 'linear');
            }
          }
        }
      }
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
    async groupSelected() {
      const { selectedId, objects, project, sceneId } = get();
      if (!selectedId || !project || !sceneId) return;
      const target = objects.find((o) => o.id === selectedId);
      if (!target || target.object_type === 'group') return;

      const grp = await get().addObject({
        objectType: 'group',
        name: `${target.name || 'Group'} (Group)`,
        width: target.width,
        height: target.height,
        positionX: target.position_x,
        positionY: target.position_y,
      });
      if (grp) {
        await get().patchObject(target.id, { parentObjectId: grp.id });
        set({ selectedId: grp.id });
        toast.success(`Grouped "${target.name}"`);
      }
    },

    async ungroup(id) {
      const { objects, selectedId } = get();
      const targetId = id || selectedId;
      const grp = objects.find((o) => o.id === targetId);
      if (!grp || grp.object_type !== 'group') return;
      const children = objects.filter((o) => o.parent_object_id === grp.id);
      for (const child of children) {
        await get().patchObject(child.id, { parentObjectId: grp.parent_object_id || null });
      }
      await get().removeObject(grp.id);
      if (children.length > 0) set({ selectedId: children[0].id });
      toast.success('Ungrouped');
    },

    async keyframeAllTransform(objectId) {
      const o = get().objects.find((x) => x.id === objectId);
      if (!o) return;
      const props: TrackProp[] = ['position_x', 'position_y', 'rotation_deg', 'scale_x', 'scale_y', 'opacity'];
      for (const p of props) {
        await get().addKeyframeHere(objectId, p);
      }
      toast.success('Keyframed all transform properties');
    },

    async applyMotionPreset(objectId, preset) {
      const o = get().objects.find((x) => x.id === objectId);
      if (!o) return;

      const curX = o.position_x;
      const curY = o.position_y;

      switch (preset) {
        case 'float': {
          const t = await get().addTrack(objectId, 'position_y');
          if (t) {
            await get().updateTrack(t.id, { loopMode: 'ping_pong', playbackSpeed: 1 });
            await get().upsertKf(t, 0, curY, 'ease_in_out');
            await get().upsertKf(t, 1000, curY - 35, 'ease_in_out');
            await get().upsertKf(t, 2000, curY, 'ease_in_out');
          }
          break;
        }
        case 'bounce': {
          const t = await get().addTrack(objectId, 'position_y');
          if (t) {
            await get().updateTrack(t.id, { loopMode: 'none', playbackSpeed: 1 });
            await get().upsertKf(t, 0, curY - 120, 'bounce');
            await get().upsertKf(t, 500, curY, 'bounce');
            await get().upsertKf(t, 800, curY - 40, 'bounce');
            await get().upsertKf(t, 1100, curY, 'bounce');
          }
          break;
        }
        case 'pulse': {
          const sx = await get().addTrack(objectId, 'scale_x');
          const sy = await get().addTrack(objectId, 'scale_y');
          if (sx && sy) {
            await get().updateTrack(sx.id, { loopMode: 'loop', playbackSpeed: 1 });
            await get().updateTrack(sy.id, { loopMode: 'loop', playbackSpeed: 1 });
            await get().upsertKf(sx, 0, 1, 'ease_in_out');
            await get().upsertKf(sx, 500, 1.18, 'ease_in_out');
            await get().upsertKf(sx, 1000, 1, 'ease_in_out');
            await get().upsertKf(sy, 0, 1, 'ease_in_out');
            await get().upsertKf(sy, 500, 1.18, 'ease_in_out');
            await get().upsertKf(sy, 1000, 1, 'ease_in_out');
          }
          break;
        }
        case 'slide_in': {
          const tx = await get().addTrack(objectId, 'position_x');
          const op = await get().addTrack(objectId, 'opacity');
          if (tx) {
            await get().upsertKf(tx, 0, curX - 300, 'ease_out');
            await get().upsertKf(tx, 800, curX, 'ease_out');
          }
          if (op) {
            await get().upsertKf(op, 0, 0, 'ease_out');
            await get().upsertKf(op, 800, 1, 'ease_out');
          }
          break;
        }
        case 'spin': {
          const rot = await get().addTrack(objectId, 'rotation_deg');
          if (rot) {
            await get().updateTrack(rot.id, { loopMode: 'loop', playbackSpeed: 1 });
            await get().upsertKf(rot, 0, 0, 'linear');
            await get().upsertKf(rot, 1600, 360, 'linear');
          }
          break;
        }
        case 'shake': {
          const rot = await get().addTrack(objectId, 'rotation_deg');
          if (rot) {
            await get().updateTrack(rot.id, { loopMode: 'none', playbackSpeed: 1 });
            await get().upsertKf(rot, 0, 0, 'linear');
            await get().upsertKf(rot, 150, 7, 'linear');
            await get().upsertKf(rot, 300, -7, 'linear');
            await get().upsertKf(rot, 450, 5, 'linear');
            await get().upsertKf(rot, 600, -5, 'linear');
            await get().upsertKf(rot, 750, 0, 'linear');
          }
          break;
        }
        case 'fade_in': {
          const op = await get().addTrack(objectId, 'opacity');
          if (op) {
            await get().upsertKf(op, 0, 0, 'ease_in_out');
            await get().upsertKf(op, 1000, 1, 'ease_in_out');
          }
          break;
        }
        case 'wave': {
          const rot = await get().addTrack(objectId, 'rotation_deg');
          if (rot) {
            await get().updateTrack(rot.id, { loopMode: 'loop', playbackSpeed: 1 });
            await get().upsertKf(rot, 0, 0, 'ease_in_out');
            await get().upsertKf(rot, 300, 24, 'ease_in_out');
            await get().upsertKf(rot, 600, -12, 'ease_in_out');
            await get().upsertKf(rot, 900, 24, 'ease_in_out');
            await get().upsertKf(rot, 1200, 0, 'ease_in_out');
          }
          break;
        }
      }

      set({ time: 0, playing: true });
      toast.success(`Applied "${preset.replace('_', ' ')}" motion preset`);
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

    setLiveEffectParams(target, type, params) {
      if (target.objectId) {
        const curList = get().effects[target.objectId] || [];
        const ex = curList.find((e) => e.effect_type === type);
        if (ex) {
          set((s) => ({
            effects: {
              ...s.effects,
              [target.objectId!]: (s.effects[target.objectId!] || []).map((e) =>
                e.id === ex.id ? { ...e, params: { ...e.params, ...params } } : e
              ),
            },
          }));
        }
      } else if (target.sceneId) {
        const ex = get().sceneEffects.find((e) => e.effect_type === type);
        if (ex) {
          set((s) => ({
            sceneEffects: s.sceneEffects.map((e) =>
              e.id === ex.id ? { ...e, params: { ...e.params, ...params } } : e
            ),
          }));
        }
      }
    },

    async saveEffect(target, type, params, enabled = true, record = true) {
      const list = target.objectId ? get().effects[target.objectId] || [] : get().sceneEffects;
      const ex = list.find((e) => e.effect_type === type);
      const prevParams = ex ? { ...ex.params } : null;
      const prevEnabled = ex ? ex.is_enabled : false;

      const r = await run(() =>
        ex
          ? api.effects.update(ex.id, { params, isEnabled: enabled })
          : target.objectId
          ? api.effects.createForObject(target.objectId, { effectType: type, params, isEnabled: enabled })
          : api.effects.createForScene(target.sceneId!, { effectType: type, params, isEnabled: enabled })
      );
      if (!r) return;

      set((s) =>
        target.objectId
          ? {
              effects: {
                ...s.effects,
                [target.objectId!]: ex
                  ? (s.effects[target.objectId!] || []).map((e) => (e.id === r.id ? r : e))
                  : [...(s.effects[target.objectId!] || []), r],
              },
            }
          : {
              sceneEffects: ex
                ? s.sceneEffects.map((e) => (e.id === r.id ? r : e))
                : [...s.sceneEffects, r],
            }
      );

      if (record) {
        push({
          label: `Update ${type}`,
          undo: async () => {
            if (ex && prevParams) {
              await get().saveEffect(target, type, prevParams, prevEnabled, false);
            } else {
              await get().removeEffect(r, false);
            }
          },
          redo: async () => {
            await get().saveEffect(target, type, params, enabled, false);
          },
        });
      }
    },

    async removeEffect(e, record = true) {
      const target = e.object_id ? { objectId: e.object_id } : { sceneId: e.scene_id! };
      const prevParams = { ...e.params };
      const prevEnabled = e.is_enabled;
      const prevType = e.effect_type;

      const ok = await run(async () => {
        await api.effects.remove(e.id);
        return true;
      });
      if (!ok) return;

      set((s) => ({
        sceneEffects: s.sceneEffects.filter((x) => x.id !== e.id),
        effects: Object.fromEntries(
          Object.entries(s.effects).map(([k, v]) => [k, v.filter((x) => x.id !== e.id)])
        ),
      }));

      if (record) {
        push({
          label: `Remove ${prevType}`,
          undo: async () => {
            await get().saveEffect(target, prevType, prevParams, prevEnabled, false);
          },
          redo: async () => {
            const curList = target.objectId ? get().effects[target.objectId] || [] : get().sceneEffects;
            const cur = curList.find((x) => x.effect_type === prevType);
            if (cur) await get().removeEffect(cur, false);
          },
        });
      }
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
