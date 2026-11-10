'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronLeft,
  Eye,
  EyeOff,
  Lock,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Unlock,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
  Copy,
  ClipboardPaste,
  Plus,
  X,
  Settings,
  Type,
  Square,
  Image as ImageIcon,
  User,
  Camera,
  Music,
  Folder,
  Magnet,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEditor } from '@/lib/editorStore';
import { PROP_META, EASINGS, EASING_LABEL, easingPath } from '@/lib/anim';
import { useUI } from '@/lib/uiStore';
import { cn, fmtMs } from '@/lib/utils';
import type { Keyframe, Obj, TrackProp, Easing, Scene } from '@/lib/types';
import { Modal } from '@/components/ui';

const LABEL_W = 250;
const LAYER_COLORS = [
  '#6E56FF', // Purple
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EF4444', // Red
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#8B5CF6', // Violet
];

const FRAME_RATES = [12, 24, 25, 30, 48, 50, 60];
const TRANSITIONS = [
  { value: 'cut', label: 'Cut (None)' },
  { value: 'fade', label: 'Fade' },
  { value: 'dissolve', label: 'Cross Dissolve' },
  { value: 'wipe', label: 'Wipe' },
  { value: 'slide', label: 'Slide' },
];

export function Timeline() {
  const s = useEditor();
  const { tlZoom, set: setUI, snap } = useUI();
  const {
    objects,
    tracks,
    kfs,
    selectedId,
    selectedKfs,
    soloId,
    time,
    playing,
    loop,
    speed,
    scenes,
    sceneId,
    project,
  } = s;

  const currentScene = scenes.find((x) => x.id === sceneId);
  const total = currentScene?.duration_ms ?? project?.duration_ms ?? 10000;
  const fps = project?.frame_rate ?? 30;
  const frameMs = 1000 / fps;
  const totalFrames = Math.max(1, Math.round(total / frameMs));
  const currentFrame = Math.round(time / frameMs);

  const pps = tlZoom / 1000;
  const minWidth = 600;
  const trackWidth = Math.max(total * pps + 120, minWidth);

  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [dragKf, setDragKf] = useState<{ id: string; x0: number; delta: number } | null>(null);
  const [marquee, setMarquee] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(null);
  const [sceneModalOpen, setSceneModalOpen] = useState(false);
  const [editingScene, setEditingScene] = useState<Scene | null>(null);

  const scrub = useRef(false);
  const laneRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);

  // Time conversion helper
  const timeFromEvent = (e: { clientX: number }) => {
    if (!laneRef.current) return 0;
    const r = laneRef.current.getBoundingClientRect();
    const rawTime = Math.max(0, (e.clientX - r.left + laneRef.current.scrollLeft) / pps);
    const clamped = Math.min(total, rawTime);
    if (snap) {
      return Math.round(clamped / frameMs) * frameMs;
    }
    return Math.round(clamped);
  };

  // Dragging and scrubbing window listeners
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (scrub.current) {
        s.setTime(timeFromEvent(e));
      } else if (dragKf) {
        let delta = Math.round((e.clientX - dragKf.x0) / pps);
        if (snap) {
          delta = Math.round(delta / frameMs) * frameMs;
        }
        setDragKf((prev) => (prev ? { ...prev, delta } : null));
      } else if (marquee && laneRef.current) {
        const r = laneRef.current.getBoundingClientRect();
        const curX = e.clientX - r.left + laneRef.current.scrollLeft;
        const curY = e.clientY - r.top + laneRef.current.scrollTop;
        setMarquee((m) => (m ? { ...m, curX, curY } : null));
      }
    };

    const onUp = async (e: PointerEvent) => {
      scrub.current = false;
      if (dragKf) {
        const d = dragKf;
        setDragKf(null);
        if (Math.abs(d.delta) >= (snap ? frameMs : 10)) {
          const moveIds = selectedKfs.includes(d.id) ? selectedKfs : [d.id];
          await s.moveKfs(moveIds, d.delta);
        }
      }
      if (marquee) {
        // Compute marquee selection box
        const xMin = Math.min(marquee.startX, marquee.curX);
        const xMax = Math.max(marquee.startX, marquee.curX);
        const tMin = xMin / pps;
        const tMax = xMax / pps;

        if (xMax - xMin > 5) {
          const allKfs = Object.values(kfs).flat();
          const selected = allKfs.filter((k) => k.time_ms >= tMin && k.time_ms <= tMax).map((k) => k.id);
          if (e.shiftKey) {
            selected.forEach((id) => s.selectKf(id, true));
          } else {
            selected.forEach((id, idx) => s.selectKf(id, idx > 0));
          }
        }
        setMarquee(null);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  // Zoom to fit helper
  const handleZoomToFit = () => {
    if (!laneRef.current) return;
    const viewW = laneRef.current.clientWidth - 80;
    if (viewW > 100 && total > 0) {
      const calculatedPps = viewW / total;
      const newZoom = Math.max(20, Math.min(600, Math.round(calculatedPps * 1000)));
      setUI({ tlZoom: newZoom });
    }
  };

  const ordered = useMemo(() => [...objects].sort((a, b) => b.z_index - a.z_index), [objects]);

  const depth = (o: Obj) => {
    let d = 0;
    let c: Obj | undefined = o;
    while (c?.parent_object_id && d < 6) {
      c = objects.find((x) => x.id === c!.parent_object_id);
      d++;
    }
    return d;
  };

  // Major ticks (seconds) and minor ticks (frames)
  const ticks = useMemo(() => {
    const secCount = Math.floor(total / 1000) + 1;
    return Array.from({ length: secCount }, (_, i) => i);
  }, [total]);

  // Easing of primary selected keyframe
  const primaryKf = useMemo(() => {
    if (selectedKfs.length === 0) return null;
    const all = Object.values(kfs).flat();
    return all.find((k) => k.id === selectedKfs[0]) || null;
  }, [kfs, selectedKfs]);

  // Handle easing change for all selected keyframes
  const handleEasingChange = async (easing: Easing) => {
    for (const id of selectedKfs) {
      await s.updateKf(id, { easing });
    }
  };

  // Layer icon helper
  const getLayerIcon = (type: Obj['object_type']) => {
    switch (type) {
      case 'text': return <Type className="h-3.5 w-3.5 text-blue-400" />;
      case 'shape': return <Square className="h-3.5 w-3.5 text-purple-400" />;
      case 'image': return <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />;
      case 'character_part': return <User className="h-3.5 w-3.5 text-amber-400" />;
      case 'camera': return <Camera className="h-3.5 w-3.5 text-yellow-400" />;
      case 'audio': return <Music className="h-3.5 w-3.5 text-pink-400" />;
      case 'group': return <Folder className="h-3.5 w-3.5 text-mist-400" />;
      default: return <Square className="h-3.5 w-3.5 text-mist-400" />;
    }
  };

  // Render a diamond keyframe element
  const renderDiamond = (k: Keyframe, trackProp?: TrackProp, isAi = false) => {
    const isSelected = selectedKfs.includes(k.id);
    const isBeingDragged = dragKf && (dragKf.id === k.id || (isSelected && selectedKfs.includes(dragKf.id)));
    const offsetTime = isBeingDragged ? k.time_ms + dragKf.delta : k.time_ms;
    const kfX = Math.max(0, offsetTime * pps);
    const isHoldOrStep = k.easing === 'hold' || k.easing === 'step';

    return (
      <button
        key={k.id}
        type="button"
        title={`${trackProp ? PROP_META[trackProp]?.label : 'Keyframe'} at ${fmtMs(k.time_ms)} (F${Math.round(k.time_ms / frameMs)}) • ${EASING_LABEL[k.easing] || k.easing}`}
        onPointerDown={(e) => {
          e.stopPropagation();
          s.selectKf(k.id, e.shiftKey || e.metaKey);
          s.setTime(k.time_ms);
          setDragKf({ id: k.id, x0: e.clientX, delta: 0 });
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        className={cn(
          'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75 focus:outline-none',
          isHoldOrStep ? 'h-3 w-3 rounded-[1px]' : 'h-3.5 w-3.5 rotate-45 rounded-[2px]',
          isSelected
            ? 'z-30 border-2 border-white bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)] scale-110'
            : isAi
            ? 'z-20 border border-brand-300 bg-brand-400 hover:scale-125'
            : 'z-10 border border-key-600 bg-key-500 hover:scale-125 hover:border-white'
        )}
        style={{ left: kfX }}
      />
    );
  };

  return (
    <div className="flex h-full flex-col border-t border-ink-700 bg-ink-900 select-none">
      {/* 1. SCENE MANAGEMENT BAR */}
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-ink-700 bg-ink-950 px-2 text-xs">
        <div className="flex items-center gap-1 overflow-x-auto py-1 scrollbar-none">
          {scenes.map((sc, idx) => {
            const isActive = sc.id === sceneId;
            return (
              <div
                key={sc.id}
                className={cn(
                  'group flex items-center rounded-md px-2.5 py-1 text-xs transition-colors',
                  isActive
                    ? 'bg-ink-800 text-mist-100 font-medium border border-ink-600 shadow-sm'
                    : 'text-mist-400 hover:bg-ink-850 hover:text-mist-100'
                )}
              >
                <button
                  type="button"
                  onClick={() => s.loadScene(sc.id)}
                  className="max-w-[130px] truncate focus:outline-none"
                  title={`Switch to ${sc.name}`}
                >
                  {sc.name}
                </button>
                <span className="ml-1.5 text-[10px] text-mist-500">
                  {sc.duration_ms / 1000}s
                </span>

                {isActive && (
                  <div className="ml-2 flex items-center gap-0.5 border-l border-ink-700 pl-1.5">
                    {scenes.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => s.updateScene(sc.id, { position: sc.position - 1 })}
                          className="rounded px-1 py-0.5 text-mist-400 hover:text-mist-100 disabled:opacity-30"
                          title="Move scene left"
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          disabled={idx === scenes.length - 1}
                          onClick={() => s.updateScene(sc.id, { position: sc.position + 1 })}
                          className="rounded px-1 py-0.5 text-mist-400 hover:text-mist-100 disabled:opacity-30"
                          title="Move scene right"
                        >
                          ›
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => s.duplicateScene(sc.id)}
                      className="rounded p-1 text-mist-400 hover:text-brand-300"
                      title="Duplicate scene (deep copy)"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingScene(sc);
                        setSceneModalOpen(true);
                      }}
                      className="rounded p-1 text-mist-400 hover:text-mist-100"
                      title="Scene settings (duration, background, transition)"
                    >
                      <Settings className="h-3 w-3" />
                    </button>
                    {scenes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete scene "${sc.name}"?`)) {
                            s.removeScene(sc.id);
                          }
                        }}
                        className="rounded p-1 text-mist-500 hover:text-bad"
                        title="Delete scene"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => s.addScene()}
            className="flex items-center gap-1 rounded-md border border-dashed border-ink-700 px-2 py-1 text-xs text-mist-400 hover:border-brand-500 hover:text-mist-100"
            title="Add new scene"
          >
            <Plus className="h-3.5 w-3.5 text-brand-400" />
            <span>New Scene</span>
          </button>
        </div>

        {/* Global project frame rate & snapping controls */}
        <div className="ml-auto flex items-center gap-2 pl-2">
          <div className="flex items-center gap-1.5" title="Project frame rate">
            <span className="text-[11px] text-mist-500 font-mono">FPS:</span>
            <select
              className="rounded border border-ink-700 bg-ink-800 px-1.5 py-0.5 text-xs text-mist-200 focus:border-brand-500 focus:outline-none"
              value={fps}
              onChange={(e) => s.updateProject({ frameRate: Number(e.target.value) })}
            >
              {FRAME_RATES.map((f) => (
                <option key={f} value={f}>
                  {f} FPS {f === 24 ? '(Cinema)' : f === 30 ? '(Standard)' : f === 60 ? '(High)' : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setUI({ snap: !snap })}
            className={cn(
              'flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
              snap ? 'bg-brand-500/20 text-brand-300 border border-brand-500/40' : 'text-mist-500 hover:text-mist-100'
            )}
            title={snap ? 'Frame snapping enabled' : 'Frame snapping disabled'}
          >
            <Magnet className="h-3.5 w-3.5" />
            <span>Snap</span>
          </button>
        </div>
      </div>

      {/* 2. PLAYBACK TRANSPORT & KEYFRAME CONTROLS BAR */}
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-ink-700 px-3 bg-ink-900">
        {/* Playback buttons */}
        <button
          type="button"
          className="rounded p-1.5 text-mist-300 hover:bg-ink-800 hover:text-mist-100"
          onClick={() => s.setTime(0)}
          title="Jump to start (Home)"
        >
          <SkipBack className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="rounded p-1.5 text-mist-300 hover:bg-ink-800 hover:text-mist-100"
          onClick={() => s.stepFrame(-1)}
          title="Step back 1 frame (←)"
        >
          <StepBack className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={cn(
            'flex items-center justify-center rounded px-3 py-1.5 font-medium transition-colors shadow-sm',
            playing
              ? 'bg-amber-500 text-ink-950 hover:bg-amber-400'
              : 'bg-brand-500 text-white hover:bg-brand-400'
          )}
          onClick={() => s.setPlaying(!playing)}
          title="Play / Pause (Space)"
        >
          {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
        </button>
        <button
          type="button"
          className="rounded p-1.5 text-mist-300 hover:bg-ink-800 hover:text-mist-100"
          onClick={() => s.stepFrame(1)}
          title="Step forward 1 frame (→)"
        >
          <StepForward className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="rounded p-1.5 text-mist-300 hover:bg-ink-800 hover:text-mist-100"
          onClick={() => s.setTime(total)}
          title="Jump to end (End)"
        >
          <SkipForward className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={cn(
            'rounded p-1.5 transition-colors',
            loop ? 'bg-key-400/20 text-key-400 border border-key-400/30' : 'text-mist-400 hover:bg-ink-800 hover:text-mist-100'
          )}
          onClick={() => s.setLoop(!loop)}
          title="Toggle loop playback"
        >
          <Repeat className="h-4 w-4" />
        </button>

        {/* Speed dropdown */}
        <select
          className="ml-1 rounded border border-ink-700 bg-ink-800 px-1.5 py-1 text-xs text-mist-200 focus:outline-none"
          value={speed}
          onChange={(e) => s.setSpeed(Number(e.target.value))}
          title="Playback speed"
        >
          {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>

        {/* Timecode & Frame Counter */}
        <div className="ml-2 flex items-center gap-2 border-l border-ink-800 pl-3">
          <div className="font-mono text-xs tabular-nums text-mist-200">
            <span>{fmtMs(time)}</span>
            <span className="text-mist-600"> / {fmtMs(total)}</span>
          </div>
          <div className="rounded bg-ink-800/80 px-2 py-0.5 font-mono text-[11px] text-mist-400 border border-ink-700/50">
            F {currentFrame} <span className="text-mist-600">/ {totalFrames}</span>
          </div>
        </div>

        {/* Keyframe tools */}
        <div className="ml-2 flex items-center gap-1 border-l border-ink-800 pl-3">
          <button
            type="button"
            className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
            onClick={() => s.jumpToPrevKf()}
            title="Jump to previous keyframe"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={cn(
              'flex items-center gap-1 rounded px-2 py-1 text-xs font-medium border transition-colors',
              selectedId
                ? 'border-key-500/40 bg-key-500/20 text-key-300 hover:bg-key-500/30'
                : 'border-ink-700 text-mist-600 cursor-not-allowed opacity-50'
            )}
            disabled={!selectedId}
            onClick={() => {
              if (selectedId) s.addKeyframeHere(selectedId, 'position_x');
            }}
            title="Add keyframe at playhead (K)"
          >
            <span className="h-2 w-2 rotate-45 rounded-[1px] bg-key-400" />
            <span>Keyframe</span>
          </button>
          <button
            type="button"
            className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
            onClick={() => s.jumpToNextKf()}
            title="Jump to next keyframe"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Selected keyframe easing and actions bar */}
        {selectedKfs.length > 0 && (
          <div className="ml-3 flex items-center gap-2 rounded-md bg-ink-800/90 px-2.5 py-1 border border-ink-700">
            <span className="text-[11px] text-amber-300 font-medium">
              {selectedKfs.length} kf selected
            </span>

            {/* Easing Selector */}
            <div className="flex items-center gap-1 border-l border-ink-700 pl-2">
              <span className="text-[10px] text-mist-500">Ease:</span>
              <select
                className="rounded border border-ink-700 bg-ink-900 px-1.5 py-0.5 text-xs text-mist-200 focus:outline-none"
                value={primaryKf?.easing || 'ease_in_out'}
                onChange={(e) => handleEasingChange(e.target.value as Easing)}
                title="Change easing for selected keyframes"
              >
                {EASINGS.map((e) => (
                  <option key={e} value={e}>
                    {EASING_LABEL[e]}
                  </option>
                ))}
              </select>

              {/* Curve preview SVG */}
              {primaryKf && (
                <svg
                  width={24}
                  height={16}
                  viewBox="0 0 48 32"
                  className="rounded bg-ink-950 border border-ink-700 text-amber-400"
                >
                  <path
                    d={easingPath(primaryKf.easing, primaryKf.custom_easing_curve, 48, 32)}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                  />
                </svg>
              )}
            </div>

            <button
              type="button"
              className="rounded p-1 text-mist-300 hover:bg-ink-700 hover:text-mist-100"
              onClick={() => s.copyKfs()}
              title="Copy keyframes (Ctrl+C)"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rounded p-1 text-bad hover:bg-ink-700"
              onClick={() => s.removeKfs(selectedKfs)}
              title="Delete keyframes (Delete)"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Right side timeline zoom & fit */}
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
            onClick={() => s.pasteKfs()}
            title="Paste keyframes at playhead (Ctrl+V)"
          >
            <ClipboardPaste className="h-4 w-4" />
          </button>
          <div className="h-4 w-px bg-ink-800 mx-1" />
          <button
            type="button"
            className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
            onClick={() => setUI({ tlZoom: Math.max(20, tlZoom - 20) })}
            title="Zoom timeline out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
            onClick={() => setUI({ tlZoom: Math.min(600, tlZoom + 20) })}
            title="Zoom timeline in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
            onClick={handleZoomToFit}
            title="Fit timeline to view"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 3. TIMELINE BODY (LEFT: LAYERS, RIGHT: TRACKS & RULER) */}
      <div className="flex min-h-0 flex-1">
        {/* LEFT COLUMN: LAYERS LIST */}
        <div className="shrink-0 overflow-hidden border-r border-ink-700 bg-ink-950/40" style={{ width: LABEL_W }}>
          <div className="flex h-7 items-center justify-between border-b border-ink-700 px-3 text-[11px] font-semibold text-mist-400">
            <span>LAYERS ({ordered.length})</span>
            {soloId && (
              <button
                type="button"
                onClick={() => s.setSolo(null)}
                className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300 hover:bg-amber-500/30 font-medium"
                title="Clear solo"
              >
                Clear Solo
              </button>
            )}
          </div>

          <div
            ref={labelsRef}
            className="overflow-y-auto"
            style={{ height: 'calc(100% - 28px)' }}
            onScroll={(e) => {
              if (laneRef.current) laneRef.current.scrollTop = e.currentTarget.scrollTop;
            }}
          >
            {ordered.length === 0 && (
              <div className="p-4 text-center text-xs text-mist-500">
                <p>No layers in this scene.</p>
                <p className="mt-1 text-[11px] text-mist-600">Add assets, shapes, or text from the left panel.</p>
              </div>
            )}

            {ordered.map((o, idx) => {
              const isSelected = selectedId === o.id;
              const isSolo = soloId === o.id;
              const layerColor = LAYER_COLORS[idx % LAYER_COLORS.length];
              const objTracks = tracks[o.id] || [];

              return (
                <div key={o.id}>
                  {/* Layer Summary Row */}
                  <div
                    className={cn(
                      'group relative flex h-8 items-center gap-1.5 border-b border-ink-800 pr-1 text-xs transition-colors',
                      isSelected ? 'bg-brand-500/20 text-brand-600 dark:text-white font-medium' : 'hover:bg-ink-800/60 text-mist-300'
                    )}
                    style={{ paddingLeft: 6 + depth(o) * 12 }}
                    onClick={() => s.select(o.id)}
                  >
                    {/* Layer color tag indicator */}
                    <span
                      className="h-2.5 w-1 rounded-full shrink-0"
                      style={{ backgroundColor: o.color_tag || layerColor }}
                      title="Layer color tag"
                    />

                    {/* Expand/Collapse Tracks Chevron */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen({ ...open, [o.id]: !open[o.id] });
                      }}
                      className="p-0.5 text-mist-400 hover:text-mist-100"
                      title={open[o.id] ? 'Collapse tracks' : 'Expand tracks'}
                    >
                      {open[o.id] ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    </button>

                    {/* Layer Type Icon */}
                    <span className="shrink-0">{getLayerIcon(o.object_type)}</span>

                    {/* Layer Name */}
                    <span
                      className="min-w-0 flex-1 truncate text-xs"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        const n = prompt('Rename layer', o.name || o.object_type);
                        if (n !== null) s.patchObject(o.id, { name: n });
                      }}
                      title={o.name || o.object_type}
                    >
                      {o.name || o.object_type}
                    </span>

                    {/* Layer Actions (Solo, Visibility, Lock, Reorder, Delete) */}
                    <div className="flex items-center gap-0.5">
                      {/* Solo Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          s.setSolo(o.id);
                        }}
                        className={cn(
                          'rounded px-1 text-[10px] font-bold leading-4 transition-colors',
                          isSolo
                            ? 'bg-amber-500 text-ink-950 font-black'
                            : 'text-mist-500 hover:text-mist-200 hover:bg-ink-700'
                        )}
                        title={isSolo ? 'Solo active (click to disable)' : 'Solo this layer'}
                      >
                        S
                      </button>

                      {/* Visibility / Mute Toggle */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (o.object_type === 'audio') {
                            const isMuted = Boolean(o.properties?.muted);
                            s.patchObject(o.id, { properties: { ...o.properties, muted: !isMuted } });
                          } else {
                            s.patchObject(o.id, { isVisible: !o.is_visible });
                          }
                        }}
                        className="rounded p-1 text-mist-400 hover:text-mist-100 hover:bg-ink-700"
                        title={o.object_type === 'audio' ? (o.properties?.muted ? 'Unmute audio' : 'Mute audio') : (o.is_visible ? 'Hide layer' : 'Show layer')}
                      >
                        {o.object_type === 'audio' ? (
                          o.properties?.muted ? (
                            <VolumeX className="h-3 w-3 text-bad" />
                          ) : (
                            <Volume2 className="h-3 w-3 text-pink-400" />
                          )
                        ) : o.is_visible ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3 text-mist-600" />
                        )}
                      </button>

                      {/* Lock Toggle */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          s.patchObject(o.id, { isLocked: !o.is_locked });
                        }}
                        className="rounded p-1 text-mist-400 hover:text-mist-100 hover:bg-ink-700"
                        title={o.is_locked ? 'Unlock layer' : 'Lock layer'}
                      >
                        {o.is_locked ? <Lock className="h-3 w-3 text-key-400" /> : <Unlock className="h-3 w-3 text-mist-600" />}
                      </button>

                      {/* Hover action menu for reorder, duplicate, delete */}
                      <div className="hidden group-hover:flex items-center gap-0.5 pl-0.5 border-l border-ink-700">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            s.reorder(o.id, 1);
                          }}
                          className="rounded p-0.5 text-mist-400 hover:text-mist-100"
                          title="Bring forward"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            s.reorder(o.id, -1);
                          }}
                          className="rounded p-0.5 text-mist-400 hover:text-mist-100"
                          title="Send backward"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            s.duplicateObject(o.id);
                          }}
                          className="rounded p-0.5 text-mist-400 hover:text-mist-100"
                          title="Duplicate layer"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            s.removeObject(o.id);
                          }}
                          className="rounded p-0.5 text-mist-400 hover:text-bad"
                          title="Delete layer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Sub-Tracks for this Layer */}
                  {open[o.id] && (
                    <div className="bg-ink-950/60">
                      {objTracks.map((t) => (
                        <div
                          key={t.id}
                          className="flex h-7 items-center justify-between border-b border-ink-800/80 pl-9 pr-2 text-xs text-mist-400 hover:bg-ink-850/50"
                        >
                          <span className="truncate">{PROP_META[t.property]?.label || t.property}</span>
                          <div className="flex items-center gap-1">
                            {t.source === 'ai_generated' && (
                              <span className="flex items-center gap-0.5 rounded bg-brand-500/20 px-1 text-[9px] text-brand-300 font-mono">
                                <Sparkles className="h-2.5 w-2.5" /> AI
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => s.removeTrack(t.id)}
                              className="rounded p-0.5 text-mist-600 hover:text-bad hover:bg-ink-800"
                              title="Delete track"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}

                      {/* Add Track dropdown button */}
                      <div className="flex h-6 items-center pl-9 pr-2 border-b border-ink-800/60 bg-ink-950/80">
                        <select
                          className="bg-transparent text-[10px] text-mist-500 hover:text-mist-200 focus:outline-none cursor-pointer"
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              s.addTrack(o.id, e.target.value as TrackProp);
                            }
                          }}
                        >
                          <option value="" disabled>
                            + Add Animated Property...
                          </option>
                          {Object.keys(PROP_META).map((p) => {
                            const isAdded = objTracks.some((t) => t.property === p);
                            return (
                              <option key={p} value={p} disabled={isAdded}>
                                {isAdded ? '✓ ' : ''}{PROP_META[p as TrackProp].label}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: RULER & TRACK LANES */}
        <div
          ref={laneRef}
          className="relative min-w-0 flex-1 overflow-auto bg-ink-900"
          onScroll={(e) => {
            if (labelsRef.current) labelsRef.current.scrollTop = e.currentTarget.scrollTop;
          }}
          onPointerDown={(e) => {
            // Start Marquee box selection if clicking on track lanes (not ruler)
            const target = e.target as HTMLElement;
            if (target.closest('.timeline-ruler') || target.tagName === 'BUTTON') return;
            if (laneRef.current) {
              const r = laneRef.current.getBoundingClientRect();
              const startX = e.clientX - r.left + laneRef.current.scrollLeft;
              const startY = e.clientY - r.top + laneRef.current.scrollTop;
              setMarquee({ startX, startY, curX: startX, curY: startY });
            }
          }}
        >
          <div style={{ width: trackWidth, minHeight: '100%' }} className="relative">
            {/* TIME RULER */}
            <div
              className="timeline-ruler sticky top-0 z-20 h-7 cursor-ew-resize border-b border-ink-700 bg-ink-950"
              onPointerDown={(e) => {
                scrub.current = true;
                s.setTime(timeFromEvent(e));
              }}
            >
              {ticks.map((t) => {
                const secX = t * 1000 * pps;
                const secFrame = Math.round((t * 1000) / frameMs);
                return (
                  <div key={t} className="absolute top-0 h-full border-l border-ink-600 pl-1 text-[10px] leading-6 font-mono text-mist-400" style={{ left: secX }}>
                    <span className="font-semibold text-mist-200">{t}s</span>
                    <span className="ml-1 text-[9px] text-mist-600">{secFrame}F</span>
                    {/* Minor intermediate ticks */}
                    {Array.from({ length: 4 }).map((_, m) => {
                      const minorX = (m + 1) * 250 * pps;
                      return (
                        <div
                          key={m}
                          className="absolute bottom-0 h-2 w-px bg-ink-700"
                          style={{ left: minorX }}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* TRACK LANES */}
            {ordered.map((o) => {
              const isSelected = selectedId === o.id;
              const objTracks = tracks[o.id] || [];
              const allObjKfs = objTracks.flatMap((t) => kfs[t.id] || []);

              return (
                <div key={o.id}>
                  {/* Object Summary Lane */}
                  <div
                    className={cn(
                      'relative h-8 border-b border-ink-800 transition-colors',
                      isSelected ? 'bg-brand-500/10' : 'hover:bg-ink-850/40'
                    )}
                    onClick={() => s.select(o.id)}
                  >
                    {/* Background frame grid lines */}
                    {ticks.map((t) => (
                      <div
                        key={t}
                        className="pointer-events-none absolute bottom-0 top-0 w-px border-l border-dashed border-ink-800/40"
                        style={{ left: t * 1000 * pps }}
                      />
                    ))}

                    {/* Audio Waveform Visualization for Audio Tracks */}
                    {o.object_type === 'audio' && (
                      <div className="pointer-events-none absolute inset-0 flex items-center px-1 overflow-hidden opacity-75">
                        <div className="flex items-center gap-[3px] h-5 w-full">
                          {Array.from({ length: 100 }).map((_, i) => {
                            const barH = 15 + Math.abs(Math.sin((i * 0.3) + ((o.id.charCodeAt(i % o.id.length) || 1) * 0.15))) * 80;
                            return (
                              <div
                                key={i}
                                className="w-1 shrink-0 rounded-full bg-pink-500/70"
                                style={{ height: `${barH}%` }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Diamond keyframes summary for this object */}
                    {allObjKfs.map((k) => {
                      const track = objTracks.find((t) => t.id === k.track_id);
                      return renderDiamond(k, track?.property, track?.source === 'ai_generated');
                    })}
                  </div>

                  {/* Expanded Sub-Track Lanes */}
                  {open[o.id] && (
                    <div>
                      {objTracks.map((t) => {
                        const trackKfs = kfs[t.id] || [];
                        return (
                          <div
                            key={t.id}
                            className="relative h-7 border-b border-ink-800/80 bg-ink-950/40 hover:bg-ink-950/70 cursor-crosshair"
                            onDoubleClick={(e) => {
                              s.select(o.id);
                              const targetTime = timeFromEvent(e);
                              s.upsertKf(t, targetTime, Number(PROP_META[t.property]?.def ?? 0));
                            }}
                            title="Double-click to place a keyframe"
                          >
                            {/* Visual connecting span between first and last keyframe */}
                            {trackKfs.length >= 2 && (
                              <div
                                className="pointer-events-none absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-key-500/20 border border-key-500/30"
                                style={{
                                  left: trackKfs[0].time_ms * pps,
                                  width: (trackKfs[trackKfs.length - 1].time_ms - trackKfs[0].time_ms) * pps,
                                }}
                              />
                            )}

                            {/* Background frame grid lines */}
                            {ticks.map((tk) => (
                              <div
                                key={tk}
                                className="pointer-events-none absolute bottom-0 top-0 w-px border-l border-dashed border-ink-800/30"
                                style={{ left: tk * 1000 * pps }}
                              />
                            ))}

                            {/* Track specific keyframe diamonds */}
                            {trackKfs.map((k) => renderDiamond(k, t.property, t.source === 'ai_generated'))}
                          </div>
                        );
                      })}
                      {/* Space holder for the add track button row */}
                      <div className="h-6 border-b border-ink-800/60 bg-ink-950/20" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* MARQUEE SELECTION BOX */}
            {marquee && (
              <div
                className="pointer-events-none absolute z-30 rounded border border-brand-400 bg-brand-500/20"
                style={{
                  left: Math.min(marquee.startX, marquee.curX),
                  top: Math.min(marquee.startY, marquee.curY),
                  width: Math.abs(marquee.curX - marquee.startX),
                  height: Math.abs(marquee.curY - marquee.startY),
                }}
              />
            )}

            {/* PLAYHEAD NEEDLE */}
            <div
              className="pointer-events-none absolute bottom-0 top-0 z-30 w-px bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]"
              style={{ left: time * pps }}
            >
              {/* Playhead marker diamond head */}
              <div className="absolute -left-[5px] top-0 h-4 w-[11px] rounded-b bg-amber-400 shadow-md">
                <div className="mx-auto mt-1 h-1.5 w-1.5 rotate-45 bg-ink-950" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. SCENE SETTINGS MODAL */}
      {editingScene && (
        <Modal
          open={sceneModalOpen}
          onClose={() => {
            setSceneModalOpen(false);
            setEditingScene(null);
          }}
          title={`Scene Settings: ${editingScene.name}`}
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block text-mist-400 mb-1 font-medium">Scene Name</label>
              <input
                type="text"
                className="field w-full"
                value={editingScene.name}
                onChange={(e) => setEditingScene({ ...editingScene, name: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-mist-400 mb-1 font-medium">Duration (Seconds)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="300"
                  className="field w-full"
                  value={editingScene.duration_ms / 1000}
                  onChange={(e) =>
                    setEditingScene({
                      ...editingScene,
                      duration_ms: Math.round(Number(e.target.value) * 1000),
                    })
                  }
                />
              </div>

              <div>
                <label className="block text-mist-400 mb-1 font-medium">Total Frames</label>
                <div className="field w-full bg-ink-950/50 text-mist-400 flex items-center">
                  {Math.round((editingScene.duration_ms / 1000) * fps)} Frames (@ {fps} FPS)
                </div>
              </div>
            </div>

            <div>
              <label className="block text-mist-400 mb-1 font-medium">Background Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  className="h-8 w-12 rounded border border-ink-700 bg-ink-800 p-0.5 cursor-pointer"
                  value={editingScene.background_color || project?.background_color || '#ffffff'}
                  onChange={(e) => setEditingScene({ ...editingScene, background_color: e.target.value })}
                />
                <input
                  type="text"
                  className="field flex-1 font-mono uppercase"
                  value={editingScene.background_color || project?.background_color || '#ffffff'}
                  onChange={(e) => setEditingScene({ ...editingScene, background_color: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-mist-400 mb-1 font-medium">Transition In</label>
                <select
                  className="field w-full"
                  value={editingScene.transition_type || 'cut'}
                  onChange={(e) => setEditingScene({ ...editingScene, transition_type: e.target.value })}
                >
                  {TRANSITIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-mist-400 mb-1 font-medium">Transition Duration (ms)</label>
                <input
                  type="number"
                  step="50"
                  min="0"
                  max="2000"
                  className="field w-full"
                  value={editingScene.transition_duration_ms || 300}
                  onChange={(e) =>
                    setEditingScene({
                      ...editingScene,
                      transition_duration_ms: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>

            <div className="flex justify-between items-center pt-4 border-t border-ink-800">
              <button
                type="button"
                onClick={() => {
                  s.duplicateScene(editingScene.id);
                  setSceneModalOpen(false);
                }}
                className="btn-ghost text-xs flex items-center gap-1.5"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Duplicate Scene</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    setSceneModalOpen(false);
                    setEditingScene(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={async () => {
                    await s.updateScene(editingScene.id, {
                      name: editingScene.name,
                      durationMs: editingScene.duration_ms,
                      transitionType: editingScene.transition_type,
                      transitionDurationMs: editingScene.transition_duration_ms,
                      backgroundColor: editingScene.background_color,
                    });
                    setSceneModalOpen(false);
                  }}
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
