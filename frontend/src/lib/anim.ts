import BezierEasing from 'bezier-easing';
import type { Easing, Keyframe, Track, Obj, TrackProp } from './types';

const presets: Record<string, [number, number, number, number]> = { ease_in: [0.42, 0, 1, 1], ease_out: [0, 0, 0.58, 1], ease_in_out: [0.42, 0, 0.58, 1] };
const cache = new Map<string, (t: number) => number>();
const bounceOut = (t: number) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; };
const elasticOut = (t: number) => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin(((t * 10 - 0.75) * (2 * Math.PI)) / 3) + 1;

export function ease(kind: Easing, t: number, curve?: number[] | null) {
  if (kind === 'hold' || kind === 'step') return t >= 1 ? 1 : 0;
  if (kind === 'linear') return t;
  if (kind === 'bounce') return bounceOut(t);
  if (kind === 'elastic') return elasticOut(t);
  const c = kind === 'custom' && curve?.length === 4 ? (curve as [number, number, number, number]) : presets[kind] || presets.ease_in_out;
  const key = c.join(',');
  let fn = cache.get(key);
  if (!fn) { const b = BezierEasing(c[0], c[1], c[2], c[3]); fn = (x) => b(x); cache.set(key, fn); }
  return fn(t);
}
/** CSS-ish cubic bezier control points for drawing an easing curve preview. */
export function easingPath(kind: Easing, curve?: number[] | null, w = 48, h = 32) {
  if (kind === 'hold' || kind === 'step') {
    return `M 0,${h - 4} L ${w},${h - 4} L ${w},4`;
  }
  const pts: string[] = [];
  for (let i = 0; i <= 24; i++) { const x = i / 24; const y = ease(kind, x, curve); pts.push(`${(x * w).toFixed(1)},${(h - 4 - y * (h - 8)).toFixed(1)}`); }
  return 'M' + pts.join(' L');
}
const hex2rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const isHex = (s: any) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

export const kfValue = (k: Keyframe): number | string => (k.value_extra?.color ? k.value_extra.color : Number(k.value_numeric ?? 0));

/** Evaluate a track at time t (ms). Returns null when the track has no keyframes. */
export function evalTrack(track: Track, kfs: Keyframe[], tMs: number, durationMs: number): number | string | null {
  if (!kfs.length) return null;
  const sorted = kfs; // callers keep these sorted
  let t = tMs * (track.playback_speed || 1);
  const last = sorted[sorted.length - 1].time_ms;
  if (last > 0 && track.loop_mode === 'loop') t = t % last;
  else if (last > 0 && track.loop_mode === 'ping_pong') { const p = t % (last * 2); t = p > last ? last * 2 - p : p; }
  if (t <= sorted[0].time_ms) return kfValue(sorted[0]);
  if (t >= last) return kfValue(sorted[sorted.length - 1]);
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i], b = sorted[i + 1];
    if (t >= a.time_ms && t <= b.time_ms) {
      const p = (t - a.time_ms) / Math.max(1, b.time_ms - a.time_ms);
      const e = ease(a.easing, p, a.custom_easing_curve);
      const va = kfValue(a), vb = kfValue(b);
      if (isHex(va) && isHex(vb)) { const ca = hex2rgb(va as string), cb = hex2rgb(vb as string); return rgb2hex(ca.map((x, j) => x + (cb[j] - x) * e)); }
      return (va as number) + ((vb as number) - (va as number)) * e;
    }
  }
  return kfValue(sorted[sorted.length - 1]);
}

export const PROP_META: Record<TrackProp, { label: string; group: 'Transform' | 'Appearance' | 'Effects' | 'Camera' | 'Audio'; min?: number; max?: number; step: number; def: number; objKey?: keyof Obj }> = {
  position_x: { label: 'Position X', group: 'Transform', step: 1, def: 0, objKey: 'position_x' },
  position_y: { label: 'Position Y', group: 'Transform', step: 1, def: 0, objKey: 'position_y' },
  scale_x: { label: 'Scale X', group: 'Transform', step: 0.05, def: 1, objKey: 'scale_x' },
  scale_y: { label: 'Scale Y', group: 'Transform', step: 0.05, def: 1, objKey: 'scale_y' },
  rotation_deg: { label: 'Rotation', group: 'Transform', step: 1, def: 0, objKey: 'rotation_deg' },
  width: { label: 'Width', group: 'Transform', min: 0, step: 1, def: 100, objKey: 'width' },
  height: { label: 'Height', group: 'Transform', min: 0, step: 1, def: 100, objKey: 'height' },
  opacity: { label: 'Opacity', group: 'Appearance', min: 0, max: 1, step: 0.05, def: 1, objKey: 'opacity' },
  fill_color: { label: 'Fill color', group: 'Appearance', step: 1, def: 0, objKey: 'fill_color' },
  stroke_color: { label: 'Stroke color', group: 'Appearance', step: 1, def: 0, objKey: 'stroke_color' },
  stroke_width: { label: 'Stroke width', group: 'Appearance', min: 0, max: 100, step: 1, def: 0, objKey: 'stroke_width' },
  effect_blur: { label: 'Blur', group: 'Effects', min: 0, max: 50, step: 0.5, def: 0 },
  effect_glow: { label: 'Glow', group: 'Effects', min: 0, max: 100, step: 1, def: 0 },
  effect_brightness: { label: 'Brightness', group: 'Effects', min: 0, max: 200, step: 1, def: 100 },
  effect_contrast: { label: 'Contrast', group: 'Effects', min: 0, max: 200, step: 1, def: 100 },
  effect_saturation: { label: 'Saturation', group: 'Effects', min: 0, max: 200, step: 1, def: 100 },
  effect_hue: { label: 'Hue', group: 'Effects', min: -180, max: 180, step: 1, def: 0 },
  effect_shadow: { label: 'Shadow', group: 'Effects', min: 0, max: 100, step: 1, def: 0 },
  effect_filter_intensity: { label: 'Filter intensity', group: 'Effects', min: 0, max: 100, step: 1, def: 100 },
  effect_grade_intensity: { label: 'Grade intensity', group: 'Effects', min: 0, max: 100, step: 1, def: 100 },
  effect_outline: { label: 'Outline width', group: 'Effects', min: 0, max: 50, step: 1, def: 0 },
  camera_zoom: { label: 'Camera zoom', group: 'Camera', min: 0.1, max: 8, step: 0.05, def: 1 },
  camera_x: { label: 'Camera X', group: 'Camera', step: 1, def: 0 },
  camera_y: { label: 'Camera Y', group: 'Camera', step: 1, def: 0 },
  camera_rot: { label: 'Camera rotation', group: 'Camera', step: 1, def: 0 },
  audio_volume: { label: 'Audio volume', group: 'Audio', min: 0, max: 100, step: 1, def: 100 },
};
export const EASINGS: Easing[] = ['linear', 'ease_in', 'ease_out', 'ease_in_out', 'bounce', 'elastic', 'hold', 'step', 'custom'];
export const EASING_LABEL: Record<Easing, string> = {
  linear: 'Linear',
  ease_in: 'Ease in',
  ease_out: 'Ease out',
  ease_in_out: 'Ease in-out',
  bounce: 'Bounce',
  elastic: 'Elastic',
  hold: 'Hold',
  step: 'Step',
  custom: 'Custom curve',
};
