'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, valueAt } from '@/lib/editorStore';
import { blendOf, filterCss, findFx, transitionAt } from '@/lib/effects';
import { assetUrl } from '@/lib/utils';
import type { Obj, TrackProp } from '@/lib/types';
import { useUI } from '@/lib/uiStore';

type Drag = { mode: 'move' | 'resize' | 'rotate'; id: string; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; scale: number; moved: boolean } | null;

const ANIMATED: TrackProp[] = ['position_x', 'position_y', 'scale_x', 'scale_y', 'rotation_deg', 'opacity', 'width', 'height', 'fill_color'];
const EFFECT_PROPS: TrackProp[] = ['effect_blur', 'effect_glow', 'effect_brightness', 'effect_contrast', 'effect_saturation', 'effect_hue', 'effect_shadow'];

export function SceneView({ interactive, scale = 1, assetMap }: { interactive: boolean; scale?: number; assetMap?: Record<string, any> }) {
  const s = useEditor();
  const { project, objects, tracks, kfs, effects, sceneEffects, time, selectedId, scenes, sceneId } = s;
  const svgRef = useRef<SVGSVGElement>(null); const nodeRefs = useRef<Record<string, SVGGElement | null>>({});
  const [drag, setDrag] = useState<Drag>(null); const [live, setLive] = useState<Record<string, number>>({});
  const grid = useUI((u) => u.grid);
  const total = scenes.find((x) => x.id === sceneId)?.duration_ms ?? project?.duration_ms ?? 10000;
  const children = useMemo(() => { const m: Record<string, Obj[]> = {}; objects.forEach((o) => { const k = o.parent_object_id && objects.some((p) => p.id === o.parent_object_id) ? o.parent_object_id : 'root'; (m[k] ||= []).push(o); }); Object.values(m).forEach((a) => a.sort((x, y) => x.z_index - y.z_index)); return m; }, [objects]);
  const cameraObj = objects.find((o) => o.object_type === 'camera');

  useEffect(() => {
    if (!drag) return;
    const snapV = (v: number) => (grid ? Math.round(v / 10) * 10 : v);
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - drag.sx) / drag.scale, dy = (e.clientY - drag.sy) / drag.scale;
      if (Math.abs(dx) + Math.abs(dy) > 2 && !drag.moved) setDrag({ ...drag, moved: true });
      if (drag.mode === 'move') setLive({ x: snapV(drag.ox + dx), y: snapV(drag.oy + dy) });
      else if (drag.mode === 'resize') setLive({ w: Math.max(4, snapV(drag.ow + dx)), h: Math.max(4, snapV(drag.oh + dy)) });
      else { const el = nodeRefs.current[drag.id]; if (el) { const r = el.getBoundingClientRect(); const a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * (180 / Math.PI) + 90; setLive({ r: Math.round(e.shiftKey ? Math.round(a / 15) * 15 : a) }); } }
    };
    const up = async () => {
      const l = live, d = drag; setDrag(null); setLive({});
      if (!d.moved && d.mode === 'move') return;
      if (d.mode === 'move' && l.x !== undefined) { await s.setProp(d.id, 'position_x', Math.round(l.x)); await s.setProp(d.id, 'position_y', Math.round(l.y)); }
      if (d.mode === 'resize' && l.w !== undefined) { await s.setProp(d.id, 'width', Math.round(l.w)); await s.setProp(d.id, 'height', Math.round(l.h)); }
      if (d.mode === 'rotate' && l.r !== undefined) await s.setProp(d.id, 'rotation_deg', l.r);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  });

  if (!project) return null;
  const W = project.canvas_width, H = project.canvas_height;
  const zoom = cameraObj ? Number(valueAt(cameraObj, tracks[cameraObj.id] || [], kfs, 'camera_zoom', time)) : 1;
  const camX = cameraObj ? Number(valueAt(cameraObj, tracks[cameraObj.id] || [], kfs, 'position_x', time)) : 0;
  const camY = cameraObj ? Number(valueAt(cameraObj, tracks[cameraObj.id] || [], kfs, 'position_y', time)) : 0;
  const sceneFilter = filterCss(sceneEffects); const vig = findFx(sceneEffects, 'vignette'); const vigOn = vig?.is_enabled;

  function startDrag(e: React.PointerEvent, o: Obj, mode: 'move' | 'resize' | 'rotate', cur: { x: number; y: number; w: number; h: number }) {
    e.stopPropagation(); e.preventDefault();
    s.select(o.id); if (o.is_locked && mode === 'move') return;
    const ctm = svgRef.current?.getScreenCTM(); const sc = (ctm?.a ?? 1) * 1;
    setDrag({ mode, id: o.id, sx: e.clientX, sy: e.clientY, ox: cur.x, oy: cur.y, ow: cur.w, oh: cur.h, scale: sc, moved: false });
  }

  function node(o: Obj): React.ReactNode {
    if (!o.is_visible && !interactive) return null;
    const tr = tracks[o.id] || []; const v = (p: TrackProp) => valueAt(o, tr, kfs, p, time);
    let x = Number(v('position_x')), y = Number(v('position_y')), w = Number(v('width')), h = Number(v('height')), rot = Number(v('rotation_deg'));
    const sx = Number(v('scale_x')), sy = Number(v('scale_y')); let op = Number(v('opacity')) * (o.is_visible ? 1 : 0.25); const fill = String(v('fill_color') || o.fill_color || '#6E56FF');
    const isDrag = drag && drag.id === o.id;
    if (isDrag && drag!.mode === 'move' && live.x !== undefined) { x = live.x; y = live.y; }
    if (isDrag && drag!.mode === 'resize' && live.w !== undefined) { w = live.w; h = live.h; }
    if (isDrag && drag!.mode === 'rotate' && live.r !== undefined) rot = live.r;
    const fx = effects[o.id]; const anim: Record<string, number> = {}; EFFECT_PROPS.forEach((p) => { const t = tr.find((q) => q.property === p); if (t && kfs[t.id]?.length) anim[p] = Number(valueAt(o, tr, kfs, p, time)); });
    const ts = transitionAt(fx, time, total, o); op *= ts.op; x += ts.dx;
    const selected = interactive && selectedId === o.id; const kids = children[o.id] || [];
    const prop = o.properties || {}; const asset = o.asset_id && assetMap ? assetMap[o.asset_id] : null; const img = asset ? assetUrl(asset) : (prop.src as string | undefined);
    const hs = 11 / Math.max(0.05, scale * 1);
    let body: React.ReactNode = null;
    switch (o.object_type) {
      case 'text': body = <text x={prop.align === 'center' ? w / 2 : prop.align === 'right' ? w : 0} y={(prop.fontSize || 48) * 0.85} fontSize={prop.fontSize || 48} fontFamily={prop.fontFamily || 'Figtree, sans-serif'} fontWeight={prop.fontWeight || 700} textAnchor={prop.align === 'center' ? 'middle' : prop.align === 'right' ? 'end' : 'start'} fill={fill} stroke={o.stroke_color || 'none'} strokeWidth={o.stroke_width}>{prop.text || 'Text'}</text>; break;
      case 'shape': body = shapeEl(prop.shape || 'rect', w, h, fill, o.stroke_color, o.stroke_width); break;
      case 'image': body = img ? <image href={img} width={w} height={h} preserveAspectRatio="xMidYMid meet" /> : <g><rect width={w} height={h} fill="#252A3B" stroke="#434A63" strokeDasharray="6 4" /><text x={w / 2} y={h / 2} fill="#8189A6" fontSize={Math.max(12, Math.min(w, h) / 6)} textAnchor="middle">{o.name || 'Image'}</text></g>; break;
      case 'character_part': body = img && !o.parent_object_id ? <image href={img} width={w} height={h} preserveAspectRatio="xMidYMid meet" /> : <g><rect width={w} height={h} rx={Math.min(w, h) / 4} fill={o.fill_color ? fill : '#8B78FF'} fillOpacity={0.85} stroke={o.stroke_color || '#fff'} strokeOpacity={0.6} strokeWidth={o.stroke_width || 2} /><text x={w / 2} y={h / 2 + 5} fill="#fff" fontSize={Math.max(10, Math.min(w / 6, 22))} textAnchor="middle">{o.name}</text></g>; break;
      case 'camera': body = interactive ? <g><rect width={w || W} height={h || H} fill="none" stroke="#FFB020" strokeWidth={3 / scale} strokeDasharray={`${10 / scale} ${6 / scale}`} /><text y={-8 / scale} fontSize={14 / scale} fill="#FFB020">Camera</text></g> : null; break;
      case 'audio': body = interactive ? <g><rect width={60} height={60} rx={12} fill="#252A3B" stroke="#6E56FF" /><text x={30} y={38} fontSize={26} textAnchor="middle">♪</text></g> : null; break;
      case 'group': body = interactive ? <rect width={w} height={h} fill="none" stroke="#434A63" strokeDasharray="6 4" /> : null; break;
    }
    const hit = interactive && o.object_type !== 'camera';
    return (
      <g key={o.id} ref={(el) => { nodeRefs.current[o.id] = el; }} transform={`translate(${x} ${y}) rotate(${rot} ${w / 2} ${h / 2}) translate(${w / 2} ${h / 2}) scale(${sx * ts.sc} ${sy * ts.sc}) translate(${-w / 2} ${-h / 2})`}
        opacity={op} style={{ filter: filterCss(fx, anim), mixBlendMode: blendOf(fx) as any, cursor: interactive ? (o.is_locked ? 'not-allowed' : 'move') : undefined }}>
        <g onPointerDown={hit ? (e) => startDrag(e, o, 'move', { x, y, w, h }) : undefined} pointerEvents={hit ? 'all' : 'none'}>{body}{hit && <rect width={w} height={h} fill="transparent" />}</g>
        {selected && (
          <g>
            <rect width={w} height={h} fill="none" stroke="#A797FF" strokeWidth={1.5 / scale} pointerEvents="none" />
            {!o.is_locked && <>
              <rect x={w - hs / 2} y={h - hs / 2} width={hs} height={hs} fill="#fff" stroke="#6E56FF" strokeWidth={1.5 / scale} style={{ cursor: 'nwse-resize' }} onPointerDown={(e) => startDrag(e, o, 'resize', { x, y, w, h })} />
              <line x1={w / 2} y1={0} x2={w / 2} y2={-26 / scale} stroke="#A797FF" strokeWidth={1.5 / scale} pointerEvents="none" />
              <circle cx={w / 2} cy={-26 / scale} r={hs / 1.7} fill="#FFB020" stroke="#fff" strokeWidth={1 / scale} style={{ cursor: 'grab' }} onPointerDown={(e) => startDrag(e, o, 'rotate', { x, y, w, h })} />
            </>}
          </g>
        )}
        {kids.map(node)}
      </g>
    );
  }

  const roots = children.root || [];
  return (
    <svg ref={svgRef} width={W * scale} height={H * scale} viewBox={`0 0 ${W} ${H}`} className="block select-none shadow-2xl" style={{ background: project.background_color, touchAction: 'none' }} onPointerDown={() => interactive && s.select(null)} role="img" aria-label="Animation canvas">
      <defs><radialGradient id="vig" cx="50%" cy="50%" r="75%"><stop offset="55%" stopColor="#000" stopOpacity="0" /><stop offset="100%" stopColor="#000" stopOpacity={(vig?.params?.intensity ?? 50) / 100} /></radialGradient><clipPath id="cv"><rect width={W} height={H} /></clipPath></defs>
      <g clipPath="url(#cv)">
        <g style={{ filter: sceneFilter }}>
          <g transform={`translate(${W / 2} ${H / 2}) scale(${zoom}) translate(${-W / 2 - camX} ${-H / 2 - camY})`}>{roots.map(node)}</g>
        </g>
        {vigOn && <rect width={W} height={H} fill="url(#vig)" pointerEvents="none" />}
        {interactive && grid && <g pointerEvents="none" stroke="#000" strokeOpacity={0.12}>{Array.from({ length: Math.floor(W / 100) }, (_, i) => <line key={'v' + i} x1={(i + 1) * 100} x2={(i + 1) * 100} y1={0} y2={H} />)}{Array.from({ length: Math.floor(H / 100) }, (_, i) => <line key={'h' + i} y1={(i + 1) * 100} y2={(i + 1) * 100} x1={0} x2={W} />)}</g>}
      </g>
    </svg>
  );
}


function shapeEl(kind: string, w: number, h: number, fill: string, stroke: string | null, sw: number) {
  const common = { fill, stroke: stroke || 'none', strokeWidth: sw };
  switch (kind) {
    case 'ellipse': return <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...common} />;
    case 'rounded': return <rect width={w} height={h} rx={Math.min(w, h) * 0.2} {...common} />;
    case 'triangle': return <polygon points={`${w / 2},0 ${w},${h} 0,${h}`} {...common} />;
    case 'star': { const pts = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.42 : 1; const a = (Math.PI / 5) * i - Math.PI / 2; return `${w / 2 + (Math.cos(a) * r * w) / 2},${h / 2 + (Math.sin(a) * r * h) / 2}`; }).join(' '); return <polygon points={pts} {...common} />; }
    case 'line': return <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={stroke || fill} strokeWidth={Math.max(sw, 4)} strokeLinecap="round" />;
    case 'arrow': return <path d={`M0 ${h / 2} H${w - h / 2} M${w - h / 2} 0 L${w} ${h / 2} L${w - h / 2} ${h}`} fill="none" stroke={stroke || fill} strokeWidth={Math.max(sw, 6)} strokeLinecap="round" strokeLinejoin="round" />;
    default: return <rect width={w} height={h} {...common} />;
  }
}
