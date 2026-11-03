'use client';

import { useState, useMemo } from 'react';
import {
  Copy,
  Diamond,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Play,
  RotateCcw,
  Sparkles,
  Activity,
  Layers,
  Repeat,
  FastForward,
} from 'lucide-react';
import { NumField, Section } from './Inputs';
import { kfValueOf, useEditor, valueAt } from '@/lib/editorStore';
import { EASINGS, EASING_LABEL, PROP_META, easingPath } from '@/lib/anim';
import { fmtMs } from '@/lib/utils';
import type { Easing, Keyframe, TrackProp } from '@/lib/types';
import { cn } from '@/lib/utils';

export function EasingSwatch({
  kind,
  curve,
  active,
  onClick,
}: {
  kind: Easing;
  curve?: number[] | null;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex flex-col items-center justify-center rounded border p-1 text-[10px] font-medium transition',
        active
          ? 'border-brand-400 bg-brand-500/20 text-white shadow-sm'
          : 'border-ink-700 bg-ink-850 hover:bg-ink-800 text-mist-400 hover:text-mist-200'
      )}
      aria-pressed={active}
      title={EASING_LABEL[kind]}
    >
      <svg viewBox="0 0 48 28" className="h-6 w-full">
        <path
          d={easingPath(kind, curve)}
          fill="none"
          stroke={active ? '#A797FF' : '#64748B'}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      <span className="truncate w-full text-center mt-0.5">{EASING_LABEL[kind]}</span>
    </button>
  );
}

const MOTION_PRESETS = [
  { id: 'float', name: 'Float / Hover', desc: 'Sine wave vertical oscillation', icon: '☁' },
  { id: 'bounce', name: 'Bounce Drop', desc: 'Dynamic impact and rebound', icon: '🏀' },
  { id: 'pulse', name: 'Pulse Scale', desc: 'Rhythmic heartbeat pulsing', icon: '💓' },
  { id: 'slide_in', name: 'Slide In', desc: 'Smooth screen entrance + fade', icon: '➡' },
  { id: 'spin', name: 'Spin 360°', desc: 'Continuous turntable spin', icon: '🔄' },
  { id: 'shake', name: 'Wiggle / Shake', desc: 'Rapid energetic vibration', icon: '⚡' },
  { id: 'fade_in', name: 'Fade In', desc: 'Smooth opacity dissolve', icon: '✨' },
  { id: 'wave', name: 'Wave / Swing', desc: 'Pendulum rotational sway', icon: '👋' },
];

export function AnimatePanel() {
  const s = useEditor();
  const o = s.objects.find((x) => x.id === s.selectedId);
  const [prop, setProp] = useState<TrackProp>('position_x');

  if (!o) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center text-mist-500">
        <Activity className="h-8 w-8 mb-2 text-ink-600" />
        <p className="text-xs font-medium text-mist-400">No object selected</p>
        <p className="mt-1 text-[11px] text-mist-600">
          Select an object on the canvas or timeline to edit keyframes, curves, and motion tracks.
        </p>
      </div>
    );
  }

  const tracks = s.tracks[o.id] || [];
  const allKfs = tracks
    .flatMap((t) => (s.kfs[t.id] || []).map((k) => ({ k, t })))
    .sort((a, b) => a.k.time_ms - b.k.time_ms);

  const sel = allKfs.find((x) => s.selectedKfs[0] === x.k.id);
  const siblings = sel ? s.kfs[sel.t.id] || [] : [];
  const idx = sel ? siblings.findIndex((k) => k.id === sel.k.id) : -1;
  const next: Keyframe | undefined = siblings[idx + 1];
  const prevKf: Keyframe | undefined = siblings[idx - 1];

  const isColor = sel?.t.property === 'fill_color';

  const groups = (['Transform', 'Appearance', 'Effects', 'Camera'] as const)
    .map((g) => ({
      g,
      props: (Object.keys(PROP_META) as TrackProp[]).filter(
        (k) => PROP_META[k].group === g && (g !== 'Camera' || o.object_type === 'camera')
      ),
    }))
    .filter((x) => x.props.length);

  return (
    <div className="pb-8 text-xs text-mist-200">
      {/* 1. KEYFRAME CONTROLS & NAVIGATION */}
      <Section
        title="Keyframe Controls"
        right={
          <div className="flex items-center gap-1">
            <button
              className="rounded p-1 hover:bg-ink-800 text-mist-400 hover:text-white"
              onClick={() => s.jumpToPrevKf()}
              title="Jump to previous keyframe"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              className="rounded p-1 hover:bg-ink-800 text-mist-400 hover:text-white"
              onClick={() => s.jumpToNextKf()}
              title="Jump to next keyframe"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      >
        <div className="space-y-2">
          <div className="flex gap-1.5">
            <select
              className="field-sm flex-1"
              value={prop}
              onChange={(e) => setProp(e.target.value as TrackProp)}
              aria-label="Property"
            >
              {groups.map((g) => (
                <optgroup key={g.g} label={g.g}>
                  {g.props.map((k) => (
                    <option key={k} value={k}>
                      {PROP_META[k].label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <button
              className="btn-key !px-2.5 !py-1 text-xs whitespace-nowrap"
              onClick={() => s.addKeyframeHere(o.id, prop)}
            >
              <Diamond className="h-3.5 w-3.5" />
              <span>Key @ {fmtMs(s.time)}</span>
            </button>
          </div>

          <div className="flex gap-1.5 pt-0.5">
            <button
              type="button"
              className="flex-1 rounded border border-key-500/40 bg-key-500/10 py-1 text-[11px] text-key-300 hover:bg-key-500/20 flex items-center justify-center gap-1 font-medium"
              onClick={() => s.keyframeAllTransform(o.id)}
            >
              <Diamond className="h-3 w-3" />
              <span>Key All Transforms</span>
            </button>
            <button
              type="button"
              className="rounded border border-ink-700 bg-ink-800 px-2 py-1 text-[11px] text-mist-300 hover:bg-ink-700 hover:text-white"
              onClick={() => (s.selectedKfs.length ? s.copyKfs() : null)}
              disabled={!s.selectedKfs.length}
              title="Copy selected keyframes"
            >
              <Copy className="h-3 w-3" />
            </button>
          </div>
        </div>
      </Section>

      {/* 2. SELECTED KEYFRAME INSPECTOR */}
      {sel && (
        <>
          <Section
            title={`Active Keyframe · ${PROP_META[sel.t.property].label}`}
            right={
              <button
                className="text-bad hover:text-rose-400 p-0.5"
                title="Delete Keyframe"
                onClick={() => s.removeKfs([sel.k.id])}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="space-y-2.5">
              {isColor ? (
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-mist-400">Color Value</span>
                  <input
                    type="color"
                    className="h-8 w-full cursor-pointer rounded border border-ink-700 bg-transparent"
                    value={String(kfValueOf(sel.k))}
                    onChange={(e) =>
                      s.updateKf(sel.k.id, { valueExtra: { color: e.target.value.toUpperCase() } })
                    }
                  />
                </label>
              ) : (
                <NumField
                  label="Value"
                  value={Number(kfValueOf(sel.k))}
                  step={PROP_META[sel.t.property].step}
                  min={PROP_META[sel.t.property].min}
                  max={PROP_META[sel.t.property].max}
                  onChange={(n) => s.updateKf(sel.k.id, { valueNumeric: n })}
                />
              )}

              <div className="grid grid-cols-2 gap-2">
                <NumField
                  label="Timestamp (ms)"
                  value={sel.k.time_ms}
                  min={0}
                  step={50}
                  onChange={(n) => s.moveKfs([sel.k.id], Math.round(n) - sel.k.time_ms)}
                />
                <NumField
                  label="Segment Duration"
                  value={next ? next.time_ms - sel.k.time_ms : 0}
                  min={1}
                  step={50}
                  onChange={(n) =>
                    next && s.moveKfs([next.id], Math.round(n) - (next.time_ms - sel.k.time_ms))
                  }
                />
              </div>

              <button
                type="button"
                className="text-[11px] text-brand-300 hover:text-brand-200 underline block"
                onClick={() => {
                  const curr = valueAt(o, tracks, s.kfs, sel.t.property, s.time);
                  s.updateKf(
                    sel.k.id,
                    isColor ? { valueExtra: { color: String(curr) } } : { valueNumeric: Number(curr) }
                  );
                }}
              >
                Match current canvas object value
              </button>
            </div>
          </Section>

          {/* 3. INTERACTIVE EASING & CURVE EDITOR */}
          <Section title="Interpolation & Easing Curve">
            <div className="space-y-3">
              {/* Easing Swatches Grid */}
              <div className="grid grid-cols-4 gap-1.5">
                {EASINGS.map((e) => (
                  <EasingSwatch
                    key={e}
                    kind={e}
                    curve={e === 'custom' ? sel.k.custom_easing_curve || [0.25, 0.1, 0.25, 1] : null}
                    active={sel.k.easing === e}
                    onClick={() =>
                      s.updateKf(
                        sel.k.id,
                        e === 'custom'
                          ? { easing: e, customEasingCurve: sel.k.custom_easing_curve || [0.25, 0.1, 0.25, 1] }
                          : { easing: e }
                      )
                    }
                  />
                ))}
              </div>

              {/* Live Interactive Graph Visualizer */}
              <div className="rounded-lg border border-ink-700 bg-ink-950 p-2.5">
                <div className="flex items-center justify-between mb-1 text-[10px] text-mist-400">
                  <span>Curve: {EASING_LABEL[sel.k.easing as Easing] || 'Linear'}</span>
                  <span>{next ? `${next.time_ms - sel.k.time_ms}ms span` : 'Hold at end'}</span>
                </div>
                <div className="relative h-20 w-full overflow-hidden rounded bg-ink-900 border border-ink-800">
                  <svg viewBox="0 0 100 60" preserveAspectRatio="none" className="h-full w-full">
                    {/* Grid Lines */}
                    <line x1="0" y1="30" x2="100" y2="30" stroke="#334155" strokeWidth="0.5" strokeDasharray="2 2" />
                    <line x1="50" y1="0" x2="50" y2="60" stroke="#334155" strokeWidth="0.5" strokeDasharray="2 2" />
                    {/* Curve Path */}
                    <path
                      d={easingPath(sel.k.easing as Easing, sel.k.custom_easing_curve)}
                      fill="none"
                      stroke="#8B5CF6"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>

              {/* Custom Bézier Handles */}
              {sel.k.easing === 'custom' && (
                <div className="space-y-1 rounded bg-ink-950 p-2 border border-ink-800">
                  <span className="block text-[10px] font-semibold uppercase text-brand-300">
                    Bézier Curve Handles
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(sel.k.custom_easing_curve || [0.25, 0.1, 0.25, 1]).map((n, i) => (
                      <NumField
                        key={i}
                        label={['X1', 'Y1', 'X2', 'Y2'][i]}
                        value={n}
                        step={0.05}
                        min={i % 2 ? -2 : 0}
                        max={i % 2 ? 3 : 1}
                        onChange={(val) => {
                          const c = [...(sel.k.custom_easing_curve || [0.25, 0.1, 0.25, 1])];
                          c[i] = val;
                          s.updateKf(sel.k.id, { customEasingCurve: c });
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Section>
        </>
      )}

      {/* 4. ONE-CLICK MOTION PRESETS */}
      <Section title="Motion Presets">
        <p className="text-[11px] text-mist-500 mb-2">
          Instantly apply pre-baked animation curves to the selected object:
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {MOTION_PRESETS.map((m) => (
            <button
              key={m.id}
              type="button"
              className="flex items-center gap-2 rounded border border-ink-700 bg-ink-850 p-2 text-left hover:border-brand-500/50 hover:bg-ink-800 transition group"
              onClick={() => s.applyMotionPreset(o.id, m.id)}
            >
              <span className="text-base group-hover:scale-110 transition shrink-0">{m.icon}</span>
              <div className="min-w-0">
                <span className="block font-medium text-white truncate text-[11px]">{m.name}</span>
                <span className="block text-[10px] text-mist-500 truncate">{m.desc}</span>
              </div>
            </button>
          ))}
        </div>
      </Section>

      {/* 5. ACTIVE TRACKS & PLAYBACK LOOPS */}
      <Section
        title={`Tracks & Loops (${tracks.length})`}
        right={
          <button
            className="rounded p-0.5 hover:bg-ink-800 text-mist-400 hover:text-white"
            aria-label="Create track"
            title="Create track"
            onClick={() => s.addTrack(o.id, prop)}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        }
      >
        {tracks.length === 0 ? (
          <p className="text-[11px] text-mist-500">
            No active tracks on this object. Add keyframes or apply a motion preset above.
          </p>
        ) : (
          <ul className="space-y-2">
            {tracks.map((t) => {
              const kfCount = (s.kfs[t.id] || []).length;
              return (
                <li key={t.id} className="rounded-lg border border-ink-800 bg-ink-950/70 p-2.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
                      {PROP_META[t.property]?.label || t.property}
                      {t.source === 'ai_generated' && (
                        <span className="rounded bg-brand-500/20 px-1 py-0.2 text-[9px] text-brand-300 font-mono">
                          AI
                        </span>
                      )}
                    </span>
                    <button
                      className="text-mist-500 hover:text-bad"
                      aria-label={`Delete ${PROP_META[t.property]?.label || t.property} track`}
                      title="Delete track"
                      onClick={() => confirm('Delete track and all its keyframes?') && s.removeTrack(t.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-mist-400">Loop Mode</span>
                      <select
                        className="field-sm"
                        value={t.loop_mode}
                        onChange={(e) => s.updateTrack(t.id, { loopMode: e.target.value })}
                      >
                        <option value="none">Play Once</option>
                        <option value="loop">Loop</option>
                        <option value="ping_pong">Ping-Pong</option>
                      </select>
                    </label>

                    <NumField
                      label="Speed Multiplier"
                      value={t.playback_speed}
                      step={0.25}
                      min={0.1}
                      max={8}
                      suffix="×"
                      onChange={(n) => s.updateTrack(t.id, { playbackSpeed: n })}
                    />
                  </div>

                  <div className="text-[10px] text-mist-500 pt-0.5">
                    {kfCount} keyframe{kfCount !== 1 ? 's' : ''} configured
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
