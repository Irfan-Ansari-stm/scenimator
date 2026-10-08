import type { Effect, Obj } from './types';

export const FILTER_PRESETS: Record<string, { label: string; css: string }> = {
  none: { label: 'None', css: '' }, vivid: { label: 'Vivid', css: 'saturate(1.45) contrast(1.1)' },
  cinematic: { label: 'Cinematic', css: 'contrast(1.15) saturate(0.85) sepia(0.15)' }, warm: { label: 'Warm', css: 'sepia(0.3) saturate(1.2) hue-rotate(-10deg)' },
};
export const GRADE_PRESETS: Record<string, { label: string; css: string }> = {
  none: { label: 'None', css: '' }, sunset: { label: 'Sunset', css: 'sepia(0.4) hue-rotate(-20deg) saturate(1.4)' },
  night: { label: 'Night', css: 'brightness(0.7) hue-rotate(200deg) saturate(0.8)' }, cool: { label: 'Cool', css: 'hue-rotate(180deg) saturate(0.9) brightness(1.05)' },
};
export const DEFAULT_ADJUST = { brightness: 100, contrast: 100, saturation: 100, hue: 0, blur: 0 };
export const TOGGLES = [
  { type: 'glow', label: 'Glow', def: { intensity: 40, color: '#8B78FF' } },
  { type: 'motion_blur', label: 'Motion blur', def: { intensity: 30 } },
  { type: 'bloom', label: 'Bloom', def: { intensity: 35 } },
  { type: 'vignette', label: 'Vignette', def: { intensity: 50 } },
] as const;
export const TRANSITIONS = ['fade', 'slide', 'zoom'] as const;
export const BLEND_MODES = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'difference'];

export const findFx = (list: Effect[] | undefined, type: string) => (list || []).find((e) => e.effect_type === type);
const on = (e?: Effect) => !!e && e.is_enabled;

/** Build a CSS filter string for preview from stored effect configs plus animated effect_* overrides. */
export function filterCss(list: Effect[] | undefined, anim: Partial<Record<string, number>> = {}) {
  const parts: string[] = [];
  const f = findFx(list, 'filter'); const g = findFx(list, 'color_grade');
  if (on(f)) {
    const p = f!.params || {}; parts.push(FILTER_PRESETS[p.preset as string]?.css || '');
    const b = anim.effect_brightness ?? p.brightness ?? 100, c = anim.effect_contrast ?? p.contrast ?? 100, s = anim.effect_saturation ?? p.saturation ?? 100, h = anim.effect_hue ?? p.hue ?? 0, bl = anim.effect_blur ?? p.blur ?? 0;
    if (b !== 100) parts.push(`brightness(${b / 100})`); if (c !== 100) parts.push(`contrast(${c / 100})`); if (s !== 100) parts.push(`saturate(${s / 100})`); if (h) parts.push(`hue-rotate(${h}deg)`); if (bl) parts.push(`blur(${bl}px)`);
  } else {
    if (anim.effect_blur) parts.push(`blur(${anim.effect_blur}px)`); if (anim.effect_brightness != null) parts.push(`brightness(${anim.effect_brightness / 100})`);
    if (anim.effect_contrast != null) parts.push(`contrast(${anim.effect_contrast / 100})`); if (anim.effect_saturation != null) parts.push(`saturate(${anim.effect_saturation / 100})`); if (anim.effect_hue) parts.push(`hue-rotate(${anim.effect_hue}deg)`);
  }
  if (on(g)) parts.push(GRADE_PRESETS[g!.params?.preset as string]?.css || '');
  const sh = findFx(list, 'shadow');
  if (on(sh) || anim.effect_shadow) { const p = sh?.params || {}; const amt = anim.effect_shadow != null ? anim.effect_shadow / 100 : 1; parts.push(`drop-shadow(${(p.x ?? 6) * amt}px ${(p.y ?? 6) * amt}px ${p.blur ?? 8}px rgba(0,0,0,${(p.opacity ?? 50) / 100}))`); }
  const gl = findFx(list, 'glow'); if (on(gl) || anim.effect_glow) parts.push(`drop-shadow(0 0 ${((anim.effect_glow ?? gl?.params?.intensity ?? 40) / 100) * 16}px ${gl?.params?.color || '#8B78FF'})`);
  const bm = findFx(list, 'bloom'); if (on(bm)) parts.push(`brightness(${1 + (bm!.params?.intensity ?? 35) / 300}) drop-shadow(0 0 ${(bm!.params?.intensity ?? 35) / 4}px rgba(255,255,255,.6))`);
  const mb = findFx(list, 'motion_blur'); if (on(mb)) parts.push(`blur(${(mb!.params?.intensity ?? 30) / 40}px)`);
  return parts.filter(Boolean).join(' ') || undefined;
}
export const blendOf = (list?: Effect[]) => { const c = findFx(list, 'compositing'); return on(c) ? (c!.params?.blendMode as string) : undefined; };

/** Entrance/exit transition modifiers at time t within [0, sceneDuration]. */
export function transitionAt(list: Effect[] | undefined, t: number, total: number, o: Obj) {
  const tr = (list || []).find((e) => e.effect_type === 'transition' && e.is_enabled); if (!tr) return { op: 1, dx: 0, dy: 0, sc: 1 };
  const d = Math.max(50, Number(tr.params?.durationMs ?? 600)); const kind = tr.params?.kind || 'fade'; const phase = tr.params?.phase || 'in';
  const p = phase === 'in' ? Math.min(1, t / d) : Math.min(1, Math.max(0, (total - t) / d)); const e = 1 - Math.pow(1 - p, 3);
  return { op: kind === 'fade' || kind === 'zoom' ? e : 1, dx: kind === 'slide' ? (1 - e) * -(o.width || 100) : 0, dy: 0, sc: kind === 'zoom' ? 0.6 + 0.4 * e : 1 };
}
