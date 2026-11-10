'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, valueAt } from '@/lib/editorStore';
import { blendOf, filterCss, findFx, transitionAt } from '@/lib/effects';
import { assetUrl } from '@/lib/utils';
import type { Obj, TrackProp } from '@/lib/types';
import { useUI } from '@/lib/uiStore';

type Drag = { mode: 'move' | 'resize' | 'rotate'; id: string; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; scale: number; moved: boolean } | null;

const ANIMATED: TrackProp[] = ['position_x', 'position_y', 'scale_x', 'scale_y', 'rotation_deg', 'opacity', 'width', 'height', 'fill_color'];
const EFFECT_PROPS: TrackProp[] = [
  'effect_blur',
  'effect_glow',
  'effect_brightness',
  'effect_contrast',
  'effect_saturation',
  'effect_hue',
  'effect_shadow',
  'effect_filter_intensity',
  'effect_grade_intensity',
  'effect_outline',
];

export function SceneView({ interactive, scale = 1, assetMap }: { interactive: boolean; scale?: number; assetMap?: Record<string, any> }) {
  const s = useEditor();
  const { project, objects, tracks, kfs, effects, sceneEffects, time, selectedId, scenes, sceneId } = s;
  const svgRef = useRef<SVGSVGElement>(null); const nodeRefs = useRef<Record<string, SVGGElement | null>>({});
  const [drag, setDrag] = useState<Drag>(null); const [live, setLive] = useState<Record<string, number>>({});
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [menu, setMenu] = useState<{ x: number; y: number; obj: Obj } | null>(null);
  const { grid, cameraGuides, rigOverlay, activeBoneId, set: setUI } = useUI();
  const total = scenes.find((x) => x.id === sceneId)?.duration_ms ?? project?.duration_ms ?? 10000;
  const children = useMemo(() => { const m: Record<string, Obj[]> = {}; objects.forEach((o) => { const k = o.parent_object_id && objects.some((p) => p.id === o.parent_object_id) ? o.parent_object_id : 'root'; (m[k] ||= []).push(o); }); Object.values(m).forEach((a) => a.sort((x, y) => x.z_index - y.z_index)); return m; }, [objects]);
  const cameraObj = objects.find((o) => o.object_type === 'camera');

  useEffect(() => {
    const closeMenu = () => setMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  useEffect(() => {
    if (!drag) return;
    const snapV = (v: number) => (grid ? Math.round(v / 10) * 10 : v);
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - drag.sx) / drag.scale, dy = (e.clientY - drag.sy) / drag.scale;
      if (Math.abs(dx) + Math.abs(dy) > 2 && !drag.moved) setDrag({ ...drag, moved: true });
      if (drag.mode === 'move') {
        let nx = snapV(drag.ox + dx);
        let ny = snapV(drag.oy + dy);
        const g: { x?: number; y?: number } = {};
        if (project) {
          const centerX = nx + drag.ow / 2;
          const centerY = ny + drag.oh / 2;
          if (Math.abs(centerX - project.canvas_width / 2) < 14) {
            nx = Math.round(project.canvas_width / 2 - drag.ow / 2);
            g.x = project.canvas_width / 2;
          }
          if (Math.abs(centerY - project.canvas_height / 2) < 14) {
            ny = Math.round(project.canvas_height / 2 - drag.oh / 2);
            g.y = project.canvas_height / 2;
          }
        }
        setGuides(g);
        setLive({ x: nx, y: ny });
      }
      else if (drag.mode === 'resize') setLive({ w: Math.max(4, snapV(drag.ow + dx)), h: Math.max(4, snapV(drag.oh + dy)) });
      else { const el = nodeRefs.current[drag.id]; if (el) { const r = el.getBoundingClientRect(); const a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * (180 / Math.PI) + 90; setLive({ r: Math.round(e.shiftKey ? Math.round(a / 15) * 15 : a) }); } }
    };
    const up = async () => {
      const l = live, d = drag; setDrag(null); setLive({}); setGuides({});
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
    if (s.soloId && o.id !== s.soloId && o.parent_object_id !== s.soloId) return null;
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
    const prop = o.properties || {};
    const asset = o.asset_id && assetMap ? assetMap[o.asset_id] : null;
    const img = assetUrl(asset) || (prop.src ? assetUrl(prop.src) : null) || (prop.svgData ? assetUrl(prop.svgData) : null);
    const hs = 11 / Math.max(0.05, scale * 1);
    let body: React.ReactNode = null;
    switch (o.object_type) {
      case 'text': {
        let displayTxt = prop.text || 'Text';
        if (prop.textTransform === 'uppercase') displayTxt = displayTxt.toUpperCase();
        else if (prop.textTransform === 'lowercase') displayTxt = displayTxt.toLowerCase();
        else if (prop.textTransform === 'capitalize') displayTxt = displayTxt.replace(/\b\w/g, (c: string) => c.toUpperCase());
        body = (
          <text
            x={prop.align === 'center' ? w / 2 : prop.align === 'right' ? w : 0}
            y={(prop.fontSize || 48) * 0.85}
            fontSize={prop.fontSize || 48}
            fontFamily={prop.fontFamily || 'Figtree, sans-serif'}
            fontWeight={prop.fontWeight || 700}
            fontStyle={prop.fontStyle || 'normal'}
            letterSpacing={prop.letterSpacing ? `${prop.letterSpacing}px` : undefined}
            textAnchor={prop.align === 'center' ? 'middle' : prop.align === 'right' ? 'end' : 'start'}
            fill={fill}
            stroke={o.stroke_color || 'none'}
            strokeWidth={o.stroke_width}
          >
            {displayTxt}
          </text>
        );
        break;
      }
      case 'shape':
        body = shapeEl(prop.shape || 'rect', w, h, fill, o.stroke_color, o.stroke_width, prop);
        break;
      case 'image': {
        const isBg = prop.category === 'background' || (asset && (asset.category === 'background' || asset.subcategory === 'background'));
        const aspectMode = isBg ? 'xMidYMid slice' : 'xMidYMid meet';
        body = img ? (
          <image href={img} xlinkHref={img} width={w} height={h} preserveAspectRatio={aspectMode} />
        ) : (
          <g>
            <rect width={w} height={h} fill="#1E2333" stroke="#6E56FF" strokeWidth={1.5 / scale} strokeDasharray="6 4" rx={6} />
            <text x={w / 2} y={h / 2} fill="#A797FF" fontSize={Math.max(12, Math.min(w, h) / 7)} textAnchor="middle" dominantBaseline="middle">
              {o.name || 'Asset'}
            </text>
          </g>
        );
        break;
      }
      case 'character_part': {
        if (o.parent_object_id && prop.bone) {
          // Internal kinematic rig bone controller: visible during selection
          body = interactive && selected ? (
            <g>
              <circle cx={w / 2} cy={h / 2} r={Math.min(w, h) / 3} fill="#6E56FF" fillOpacity={0.35} stroke="#A797FF" strokeWidth={1.5 / scale} strokeDasharray="3 2" />
              <text x={w / 2} y={h / 2 + 3} fill="#FFFFFF" fontSize={Math.max(9, Math.min(w, h) / 4)} textAnchor="middle">
                {o.name}
              </text>
            </g>
          ) : null;
        } else {
          // Visual character root or limb art
          const partImg = (prop.src ? assetUrl(prop.src) : null) || img || (prop.svgData ? assetUrl(prop.svgData) : null);
          body = partImg ? (
            <image href={partImg} xlinkHref={partImg} width={w} height={h} preserveAspectRatio="xMidYMid meet" />
          ) : (
            <g>
              <rect width={w} height={h} rx={Math.min(w, h) / 4} fill={o.fill_color ? fill : '#8B78FF'} fillOpacity={0.85} stroke={o.stroke_color || '#fff'} strokeOpacity={0.6} strokeWidth={o.stroke_width || 2} />
              <text x={w / 2} y={h / 2 + 5} fill="#fff" fontSize={Math.max(10, Math.min(w / 6, 22))} textAnchor="middle">{o.name}</text>
            </g>
          );
        }
        break;
      }
      case 'camera':
        body = interactive ? (
          <g>
            <rect width={w || W} height={h || H} fill="none" stroke="#FFB020" strokeWidth={3 / scale} strokeDasharray={`${10 / scale} ${6 / scale}`} />
            <text y={-8 / scale} fontSize={14 / scale} fill="#FFB020">Camera</text>
          </g>
        ) : null;
        break;
      case 'audio':
        body = interactive ? (
          <g>
            <rect width={60} height={60} rx={12} fill="#252A3B" stroke="#6E56FF" />
            <text x={30} y={38} fontSize={26} textAnchor="middle">♪</text>
          </g>
        ) : null;
        break;
      case 'group':
        body = interactive ? <rect width={w} height={h} fill="none" stroke="#434A63" strokeDasharray="6 4" /> : null;
        break;
    }
    const hit = interactive && o.object_type !== 'camera';
    const ax = (typeof prop.anchorX === 'number' ? prop.anchorX : 0.5) * w;
    const ay = (typeof prop.anchorY === 'number' ? prop.anchorY : 0.5) * h;
    const objBlend = (prop.blendMode as string) || (blendOf(fx) as string) || 'normal';
    return (
      <g key={o.id} ref={(el) => { nodeRefs.current[o.id] = el; }} transform={`translate(${x} ${y}) rotate(${rot} ${ax} ${ay}) translate(${ax} ${ay}) scale(${sx * ts.sc} ${sy * ts.sc}) translate(${-ax} ${-ay})`}
        opacity={op} style={{ filter: filterCss(fx, anim), mixBlendMode: objBlend as any, cursor: interactive ? (o.is_locked ? 'not-allowed' : 'move') : undefined }}>
        <g
          onPointerDown={hit ? (e) => startDrag(e, o, 'move', { x, y, w, h }) : undefined}
          onContextMenu={hit ? (e) => {
            e.preventDefault();
            e.stopPropagation();
            s.select(o.id);
            setMenu({ x: e.clientX, y: e.clientY, obj: o });
          } : undefined}
          onDoubleClick={hit && o.object_type === 'text' ? (e) => {
            e.stopPropagation();
            const n = prompt('Edit Text', prop.text || 'Text');
            if (n !== null) s.patchObject(o.id, { properties: { ...o.properties, text: n } });
          } : undefined}
          pointerEvents={hit ? 'all' : 'none'}
        >
          {body}
          {hit && <rect width={w} height={h} fill="transparent" />}
        </g>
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
  const curScene = scenes.find((x) => x.id === sceneId);
  const canvasBg = curScene?.background_color || project.background_color || '#ffffff';
  return (
    <>
      <svg id="animatepro-canvas-svg" ref={svgRef} width={W * scale} height={H * scale} viewBox={`0 0 ${W} ${H}`} className="block select-none shadow-2xl" style={{ background: canvasBg, touchAction: 'none' }} onPointerDown={() => interactive && s.select(null)} role="img" aria-label="Animation canvas">
        <defs><radialGradient id="vig" cx="50%" cy="50%" r="75%"><stop offset="55%" stopColor="#000" stopOpacity="0" /><stop offset="100%" stopColor="#000" stopOpacity={(vig?.params?.intensity ?? 50) / 100} /></radialGradient><clipPath id="cv"><rect width={W} height={H} /></clipPath></defs>
        <g clipPath="url(#cv)">
          <g style={{ filter: sceneFilter }}>
            <g transform={`translate(${W / 2} ${H / 2}) scale(${zoom}) translate(${-W / 2 - camX} ${-H / 2 - camY})`}>{roots.map(node)}</g>
          </g>
          {vigOn && <rect width={W} height={H} fill="url(#vig)" pointerEvents="none" />}
          {interactive && grid && <g pointerEvents="none" stroke="#000" strokeOpacity={0.12}>{Array.from({ length: Math.floor(W / 100) }, (_, i) => <line key={'v' + i} x1={(i + 1) * 100} x2={(i + 1) * 100} y1={0} y2={H} />)}{Array.from({ length: Math.floor(H / 100) }, (_, i) => <line key={'h' + i} y1={(i + 1) * 100} y2={(i + 1) * 100} x1={0} x2={W} />)}</g>}
          {/* Visual Skeleton Rigging Overlay */}
          {interactive && (rigOverlay || activeBoneId) && (
            <g pointerEvents="none">
              {objects
                .filter((o) => o.object_type === 'character_part' && o.parent_object_id)
                .map((bone) => {
                  const parent = objects.find((p) => p.id === bone.parent_object_id);
                  if (!parent) return null;
                  const px = parent.position_x + parent.width / 2;
                  const py = parent.position_y + parent.height / 2;
                  const bx = parent.position_x + bone.position_x + bone.width / 2;
                  const by = parent.position_y + bone.position_y + bone.height / 2;
                  const isCurrent = bone.id === selectedId || bone.id === activeBoneId;

                  return (
                    <g key={`rig-${bone.id}`}>
                      {/* Bone connecting line */}
                      <line
                        x1={px}
                        y1={py}
                        x2={bx}
                        y2={by}
                        stroke={isCurrent ? '#FBBF24' : '#818CF8'}
                        strokeWidth={isCurrent ? 3 / scale : 2 / scale}
                        strokeDasharray={isCurrent ? undefined : `${4 / scale} ${3 / scale}`}
                      />
                      {/* Joint circles */}
                      <circle
                        cx={bx}
                        cy={by}
                        r={Math.max(4, 7 / scale)}
                        fill={isCurrent ? '#FBBF24' : '#6366F1'}
                        stroke="#FFFFFF"
                        strokeWidth={1.5 / scale}
                      />
                      <circle
                        cx={px}
                        cy={py}
                        r={Math.max(3, 5 / scale)}
                        fill="#A797FF"
                        stroke="#FFFFFF"
                        strokeWidth={1 / scale}
                      />
                      {isCurrent && (
                        <text
                          x={bx + 10 / scale}
                          y={by + 4 / scale}
                          fill="#FBBF24"
                          fontSize={Math.max(10, 12 / scale)}
                          fontWeight="bold"
                        >
                          {bone.name}
                        </text>
                      )}
                    </g>
                  );
                })}
            </g>
          )}

          {/* Camera Viewport & Framing Guides Overlay */}
          {interactive && cameraGuides && (
            <g pointerEvents="none">
              {/* Rule of Thirds */}
              <line x1={W / 3} y1={0} x2={W / 3} y2={H} stroke="#F59E0B" strokeOpacity={0.35} strokeWidth={1 / scale} strokeDasharray={`${6 / scale} ${4 / scale}`} />
              <line x1={(2 * W) / 3} y1={0} x2={(2 * W) / 3} y2={H} stroke="#F59E0B" strokeOpacity={0.35} strokeWidth={1 / scale} strokeDasharray={`${6 / scale} ${4 / scale}`} />
              <line x1={0} y1={H / 3} x2={W} y2={H / 3} stroke="#F59E0B" strokeOpacity={0.35} strokeWidth={1 / scale} strokeDasharray={`${6 / scale} ${4 / scale}`} />
              <line x1={0} y1={(2 * H) / 3} x2={W} y2={(2 * H) / 3} stroke="#F59E0B" strokeOpacity={0.35} strokeWidth={1 / scale} strokeDasharray={`${6 / scale} ${4 / scale}`} />

              {/* Action Safe Zone (90%) */}
              <rect
                x={W * 0.05}
                y={H * 0.05}
                width={W * 0.9}
                height={H * 0.9}
                fill="none"
                stroke="#F59E0B"
                strokeOpacity={0.4}
                strokeWidth={1.5 / scale}
                strokeDasharray={`${8 / scale} ${6 / scale}`}
              />

              {/* Title Safe Zone (80%) */}
              <rect
                x={W * 0.1}
                y={H * 0.1}
                width={W * 0.8}
                height={H * 0.8}
                fill="none"
                stroke="#F59E0B"
                strokeOpacity={0.6}
                strokeWidth={1.5 / scale}
              />

              {/* Camera Framing HUD Label */}
              <rect
                x={12 / scale}
                y={12 / scale}
                width={220 / scale}
                height={26 / scale}
                rx={4 / scale}
                fill="#18181B"
                fillOpacity={0.85}
              />
              <text
                x={20 / scale}
                y={29 / scale}
                fill="#FBBF24"
                fontSize={11 / scale}
                fontWeight="600"
                fontFamily="monospace"
              >
                ● REC FRAME · {W}×{H} · {zoom.toFixed(2)}x
              </text>
            </g>
          )}

          {/* Smart Alignment Guides */}
          {guides.x !== undefined && (
            <line x1={guides.x} y1={0} x2={guides.x} y2={H} stroke="#FF2E93" strokeWidth={1.5 / scale} strokeDasharray="6 4" pointerEvents="none" />
          )}
          {guides.y !== undefined && (
            <line x1={0} y1={guides.y} x2={W} y2={guides.y} stroke="#FF2E93" strokeWidth={1.5 / scale} strokeDasharray="6 4" pointerEvents="none" />
          )}
        </g>
      </svg>

      {/* Canva-Style Right-Click Context Menu */}
      {menu && (
        <div
          style={{ left: menu.x, top: menu.y }}
          className="fixed z-50 min-w-[180px] rounded-lg border border-ink-700 bg-ink-900/95 p-1 text-xs text-mist-200 shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.patchObject(menu.obj.id, { zIndex: Math.max(...objects.map((x) => x.z_index), 0) + 1 }); setMenu(null); }}>
            <span>Bring to Front</span>
          </button>
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.reorder(menu.obj.id, 1); setMenu(null); }}>
            <span>Bring Forward</span>
            <span className="text-[10px] text-mist-500">Ctrl ]</span>
          </button>
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.reorder(menu.obj.id, -1); setMenu(null); }}>
            <span>Send Backward</span>
            <span className="text-[10px] text-mist-500">Ctrl [</span>
          </button>
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.patchObject(menu.obj.id, { zIndex: Math.min(...objects.map((x) => x.z_index), 0) - 1 }); setMenu(null); }}>
            <span>Send to Back</span>
          </button>
          <div className="my-1 h-px bg-ink-800" />
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.setProp(menu.obj.id, 'scale_x', -Number(valueAt(menu.obj, tracks[menu.obj.id] || [], kfs, 'scale_x', time))); setMenu(null); }}>
            <span>Flip Horizontal</span>
          </button>
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.setProp(menu.obj.id, 'scale_y', -Number(valueAt(menu.obj, tracks[menu.obj.id] || [], kfs, 'scale_y', time))); setMenu(null); }}>
            <span>Flip Vertical</span>
          </button>
          <div className="my-1 h-px bg-ink-800" />
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.duplicateObject(menu.obj.id); setMenu(null); }}>
            <span>Duplicate</span>
            <span className="text-[10px] text-mist-500">Ctrl D</span>
          </button>
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.copy(); setMenu(null); }}>
            <span>Copy</span>
            <span className="text-[10px] text-mist-500">Ctrl C</span>
          </button>
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-ink-800" onClick={() => { s.patchObject(menu.obj.id, { isLocked: !menu.obj.is_locked }); setMenu(null); }}>
            <span>{menu.obj.is_locked ? 'Unlock' : 'Lock'}</span>
          </button>
          <div className="my-1 h-px bg-ink-800" />
          <button className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-bad hover:bg-ink-800" onClick={() => { s.removeObject(menu.obj.id); setMenu(null); }}>
            <span>Delete</span>
            <span className="text-[10px] text-bad/70">Del</span>
          </button>
        </div>
      )}
    </>
  );
}


function shapeEl(kind: string, w: number, h: number, fill: string, stroke: string | null, sw: number, prop: Record<string, any> = {}) {
  const dash = prop.strokeStyle === 'dashed' ? '8 6' : prop.strokeStyle === 'dotted' ? '3 4' : undefined;
  const common = { fill, stroke: stroke || 'none', strokeWidth: sw, strokeDasharray: dash };

  if (prop.pathData || kind === 'path') {
    return (
      <svg width={w} height={h} viewBox={prop.viewBox || '0 0 100 100'} preserveAspectRatio="none">
        <path d={prop.pathData} {...common} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'polygon' && prop.points) {
    return (
      <svg width={w} height={h} viewBox={prop.viewBox || '0 0 100 100'} preserveAspectRatio="none">
        <polygon points={prop.points} {...common} />
      </svg>
    );
  }

  switch (kind) {
    case 'ellipse': return <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...common} />;
    case 'rounded': return <rect width={w} height={h} rx={prop.borderRadius ?? Math.min(w, h) * 0.2} {...common} />;
    case 'triangle': return <polygon points={`${w / 2},0 ${w},${h} 0,${h}`} {...common} />;
    case 'star': { const pts = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.42 : 1; const a = (Math.PI / 5) * i - Math.PI / 2; return `${w / 2 + (Math.cos(a) * r * w) / 2},${h / 2 + (Math.sin(a) * r * h) / 2}`; }).join(' '); return <polygon points={pts} {...common} />; }
    case 'line': return <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={stroke || fill} strokeWidth={Math.max(sw, 4)} strokeLinecap="round" strokeDasharray={dash} />;
    case 'arrow': return <path d={`M0 ${h / 2} H${w - h / 2} M${w - h / 2} 0 L${w} ${h / 2} L${w - h / 2} ${h}`} fill="none" stroke={stroke || fill} strokeWidth={Math.max(sw, 6)} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />;
    default: return <rect width={w} height={h} rx={prop.borderRadius ?? 0} {...common} />;
  }
}
