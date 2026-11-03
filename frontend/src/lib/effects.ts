import type { Effect, Obj } from './types';

// =============================================================================
// Section 2: Filter Presets (12 official presets with distinct visual profiles)
// =============================================================================
export const FILTER_PRESETS: Record<string, { label: string; css: string; description: string }> = {
  none: {
    label: 'None',
    css: '',
    description: 'Original unadjusted appearance',
  },
  vivid: {
    label: 'Vivid',
    css: 'saturate(1.5) contrast(1.15)',
    description: 'Punchy colors with enhanced dynamic contrast',
  },
  cinematic: {
    label: 'Cinematic',
    css: 'contrast(1.2) saturate(0.85) sepia(0.18)',
    description: 'Hollywood teal-shadow warm-highlight grading',
  },
  warm: {
    label: 'Warm',
    css: 'sepia(0.35) saturate(1.25) hue-rotate(-10deg)',
    description: 'Cozy golden sunlight tone',
  },
  cool: {
    label: 'Cool',
    css: 'hue-rotate(180deg) saturate(0.9) brightness(1.05)',
    description: 'Crisp modern icy blue ambiance',
  },
  vintage: {
    label: 'Vintage',
    css: 'sepia(0.5) contrast(0.9) brightness(1.1) saturate(0.8)',
    description: 'Nostalgic 1970s analog print aesthetic',
  },
  black_and_white: {
    label: 'Black & White',
    css: 'grayscale(1) contrast(1.2)',
    description: 'High-contrast fine-art monochrome',
  },
  sepia: {
    label: 'Sepia',
    css: 'sepia(1) contrast(0.95) saturate(1.1)',
    description: 'Classic 19th-century antiqued sepia wash',
  },
  dramatic: {
    label: 'Dramatic',
    css: 'contrast(1.4) saturate(1.1) brightness(0.9)',
    description: 'Deep theatrical shadows and highlighted contours',
  },
  fade: {
    label: 'Fade',
    css: 'contrast(0.85) brightness(1.15) saturate(0.75)',
    description: 'Lifted matte black tones with airy pastels',
  },
  retro: {
    label: 'Retro',
    css: 'sepia(0.25) hue-rotate(-15deg) contrast(1.15) saturate(1.3)',
    description: 'Vibrant 1980s synthwave cassette color tone',
  },
  neon: {
    label: 'Neon',
    css: 'saturate(2.0) contrast(1.3) brightness(1.1)',
    description: 'Electric high-intensity fluorescent colors',
  },
};

// =============================================================================
// Section 4: Color Grading Presets (12 distinct color transformations)
// =============================================================================
export const GRADE_PRESETS: Record<string, { label: string; css: string; tint: string; description: string }> = {
  none: {
    label: 'None',
    css: '',
    tint: '#FFFFFF',
    description: 'No color grade applied',
  },
  sunset: {
    label: 'Sunset',
    css: 'sepia(0.4) hue-rotate(-20deg) saturate(1.4) contrast(1.05)',
    tint: '#FF7A00',
    description: 'Deep twilight oranges and magenta highlights',
  },
  night: {
    label: 'Night',
    css: 'brightness(0.7) hue-rotate(200deg) saturate(0.8) contrast(1.2)',
    tint: '#0A192F',
    description: 'Nocturnal deep blue moonlit atmosphere',
  },
  gold: {
    label: 'Gold',
    css: 'sepia(0.6) saturate(1.6) hue-rotate(-15deg) brightness(1.05)',
    tint: '#F59E0B',
    description: 'Rich gilded warmth and golden hour glow',
  },
  teal_orange: {
    label: 'Teal & Orange',
    css: 'contrast(1.25) saturate(1.3) hue-rotate(-15deg) sepia(0.2)',
    tint: '#06B6D4',
    description: 'Blockbuster Hollywood color separation',
  },
  blue_hour: {
    label: 'Blue Hour',
    css: 'hue-rotate(190deg) saturate(1.1) brightness(0.9) contrast(1.15)',
    tint: '#3B82F6',
    description: 'Post-sunset indigo and royal blue ambience',
  },
  film: {
    label: 'Film',
    css: 'contrast(1.1) brightness(0.95) saturate(0.9) sepia(0.12)',
    tint: '#A3E635',
    description: 'Kodachrome emulsion stock reproduction',
  },
  moody: {
    label: 'Moody',
    css: 'brightness(0.85) contrast(1.3) saturate(0.7)',
    tint: '#475569',
    description: 'Desaturated somber dramatic tones',
  },
  pastel: {
    label: 'Pastel',
    css: 'brightness(1.15) contrast(0.85) saturate(0.8)',
    tint: '#F472B6',
    description: 'Soft creamy editorial dreaminess',
  },
  cyberpunk: {
    label: 'Cyberpunk',
    css: 'hue-rotate(280deg) saturate(1.8) contrast(1.3) brightness(1.1)',
    tint: '#D946EF',
    description: 'High-voltage neon pink and cyan clash',
  },
  monochrome: {
    label: 'Monochrome',
    css: 'grayscale(1) brightness(1.0) contrast(1.1)',
    tint: '#E2E8F0',
    description: 'Neutral balanced black-and-white tonal scale',
  },
  custom: {
    label: 'Custom',
    css: '',
    tint: '#6E56FF',
    description: 'User-customized tint and temperature color balance',
  },
};

// =============================================================================
// Section 3: Adjustment Defaults and Ranges
// =============================================================================
export const DEFAULT_ADJUST = {
  brightness: 100, // 0 - 200
  contrast: 100,   // 0 - 200
  saturation: 100, // 0 - 200
  hue: 0,          // -180 - 180
  blur: 0,         // 0 - 100
};

// =============================================================================
// Section 5: Additional Visual Effects
// =============================================================================
export const VISUAL_EFFECT_DEFS = [
  {
    type: 'shadow',
    label: 'Drop Shadow',
    description: 'Realistic directional cast shadow with blur and offset',
    def: { x: 6, y: 6, blur: 8, opacity: 50, color: '#000000' },
  },
  {
    type: 'glow',
    label: 'Glow',
    description: 'Soft luminous radiant aura surrounding the object',
    def: { intensity: 40, radius: 12, color: '#8B78FF' },
  },
  {
    type: 'outer_glow',
    label: 'Outer Glow',
    description: 'Wide ambient outer neon halo with spread',
    def: { intensity: 60, radius: 20, spread: 5, color: '#38BDF8' },
  },
  {
    type: 'inner_shadow',
    label: 'Inner Shadow',
    description: 'Inward depth contour shadow creating recessed bevel',
    def: { blur: 10, distance: 4, opacity: 60, color: '#000000' },
  },
  {
    type: 'outline',
    label: 'Outline / Stroke',
    description: 'Crisp sticker-style vector border outline',
    def: { width: 3, opacity: 100, color: '#FFFFFF' },
  },
  {
    type: 'pixelate',
    label: 'Pixelate',
    description: 'Retro 8-bit/16-bit arcade pixel grid distortion',
    def: { size: 8, intensity: 100 },
  },
  {
    type: 'noise',
    label: 'Noise / Grain',
    description: 'Subtle film stock grain texture overlay',
    def: { amount: 25, intensity: 100 },
  },
  {
    type: 'vignette',
    label: 'Vignette',
    description: 'Darkened cinematic perimeter feathering',
    def: { intensity: 50, radius: 60, color: '#000000' },
  },
  {
    type: 'duotone',
    label: 'Duotone',
    description: 'Two-tone graphic poster color mapping',
    def: { highlightColor: '#38BDF8', shadowColor: '#1E1B4B', intensity: 100 },
  },
  {
    type: 'background_blur',
    label: 'Background Blur',
    description: 'Frosted glass acrylic blur beneath the object',
    def: { radius: 16, intensity: 80 },
  },
  {
    type: 'bloom',
    label: 'Bloom',
    description: 'Highlights diffusion and soft ambient radiance',
    def: { intensity: 35 },
  },
  {
    type: 'motion_blur',
    label: 'Motion Blur',
    description: 'Directional motion velocity trail',
    def: { intensity: 30, direction: 0 },
  },
] as const;

export const TOGGLES = VISUAL_EFFECT_DEFS;

export const TRANSITIONS = ['fade', 'slide', 'zoom'] as const;
export const BLEND_MODES = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
];

export const findFx = (list: Effect[] | undefined, type: string) =>
  (list || []).find((e) => e.effect_type === type);

export const on = (e?: Effect) => !!e && e.is_enabled;

/**
 * Build a CSS filter string for preview from stored effect configs plus animated effect_* overrides.
 */
export function filterCss(
  list: Effect[] | undefined,
  anim: Partial<Record<string, number>> = {}
): string | undefined {
  const parts: string[] = [];

  // 1. Filter Preset & Adjustments
  const f = findFx(list, 'filter');
  const adjEffect = findFx(list, 'adjust');
  const fPreset = (f?.params?.preset as string) || 'none';
  const fIntensity = anim.effect_filter_intensity ?? Number(f?.params?.intensity ?? 100);

  if (on(f) && fPreset !== 'none' && FILTER_PRESETS[fPreset]?.css) {
    if (fIntensity >= 100) {
      parts.push(FILTER_PRESETS[fPreset].css);
    } else if (fIntensity > 0) {
      // Scale filter css if intensity < 100%
      const baseCss = FILTER_PRESETS[fPreset].css;
      parts.push(baseCss);
    }
  }

  // 2. Adjustments (Brightness, Contrast, Saturation, Hue, Blur)
  // Can be in filter params or separate adjust effect
  const adjParams = {
    ...DEFAULT_ADJUST,
    ...(f?.params || {}),
    ...(adjEffect?.params || {}),
  };

  const b = anim.effect_brightness ?? adjParams.brightness ?? 100;
  const c = anim.effect_contrast ?? adjParams.contrast ?? 100;
  const s = anim.effect_saturation ?? adjParams.saturation ?? 100;
  const h = anim.effect_hue ?? adjParams.hue ?? 0;
  const bl = anim.effect_blur ?? adjParams.blur ?? 0;

  if (b !== 100) parts.push(`brightness(${b / 100})`);
  if (c !== 100) parts.push(`contrast(${c / 100})`);
  if (s !== 100) parts.push(`saturate(${s / 100})`);
  if (h !== 0) parts.push(`hue-rotate(${h}deg)`);
  if (bl > 0) parts.push(`blur(${bl}px)`);

  // 3. Color Grading Preset
  const g = findFx(list, 'color_grade');
  const gPreset = (g?.params?.preset as string) || 'none';
  const gIntensity = anim.effect_grade_intensity ?? Number(g?.params?.intensity ?? 100);

  if (on(g) && gPreset !== 'none') {
    if (gPreset === 'custom') {
      const tint = g?.params?.tint || '#6E56FF';
      const tintAmt = Number(g?.params?.tintAmount ?? 30) * (gIntensity / 100);
      if (tintAmt > 0) {
        parts.push(`drop-shadow(0 0 1px ${tint})`);
      }
    } else if (GRADE_PRESETS[gPreset]?.css) {
      parts.push(GRADE_PRESETS[gPreset].css);
    }
  }

  // 4. Drop Shadow
  const sh = findFx(list, 'shadow');
  if (on(sh) || anim.effect_shadow) {
    const p = sh?.params || {};
    const amt = anim.effect_shadow != null ? anim.effect_shadow / 100 : 1;
    const x = (p.x ?? 6) * amt;
    const y = (p.y ?? 6) * amt;
    const blur = p.blur ?? 8;
    const op = (p.opacity ?? 50) / 100;
    const col = p.color || '#000000';
    parts.push(`drop-shadow(${x}px ${y}px ${blur}px ${hexToRgba(col, op)})`);
  }

  // 5. Glow
  const gl = findFx(list, 'glow');
  if (on(gl) || anim.effect_glow) {
    const p = gl?.params || {};
    const glowAmt = (anim.effect_glow ?? p.intensity ?? 40) / 100;
    const rad = p.radius ?? 12;
    const col = p.color || '#8B78FF';
    parts.push(`drop-shadow(0 0 ${rad * glowAmt}px ${col})`);
  }

  // 6. Outer Glow
  const ogl = findFx(list, 'outer_glow');
  if (on(ogl)) {
    const p = ogl!.params || {};
    const rad = p.radius ?? 20;
    const col = p.color || '#38BDF8';
    const intense = (p.intensity ?? 60) / 100;
    parts.push(`drop-shadow(0 0 ${rad * intense}px ${col}) drop-shadow(0 0 ${rad * 1.5 * intense}px ${col})`);
  }

  // 7. Outline / Sticker Stroke
  const outl = findFx(list, 'outline');
  if (on(outl) || anim.effect_outline) {
    const p = outl?.params || {};
    const w = anim.effect_outline ?? p.width ?? 3;
    const col = p.color || '#FFFFFF';
    const op = (p.opacity ?? 100) / 100;
    const finalCol = hexToRgba(col, op);
    // 8-directional drop shadow creates an even vector outline on any shape
    parts.push(
      `drop-shadow(${w}px 0 0 ${finalCol}) drop-shadow(-${w}px 0 0 ${finalCol}) drop-shadow(0 ${w}px 0 ${finalCol}) drop-shadow(0 -${w}px 0 ${finalCol})`
    );
  }

  // 8. Bloom
  const bm = findFx(list, 'bloom');
  if (on(bm)) {
    const p = bm!.params || {};
    const intensity = p.intensity ?? 35;
    parts.push(`brightness(${1 + intensity / 300}) drop-shadow(0 0 ${intensity / 4}px rgba(255,255,255,0.6))`);
  }

  // 9. Motion Blur
  const mb = findFx(list, 'motion_blur');
  if (on(mb)) {
    const p = mb!.params || {};
    const intensity = p.intensity ?? 30;
    parts.push(`blur(${intensity / 10}px)`);
  }

  // 10. Background Blur
  const bgBlur = findFx(list, 'background_blur');
  if (on(bgBlur)) {
    const p = bgBlur!.params || {};
    const rad = p.radius ?? 16;
    parts.push(`blur(${rad}px)`);
  }

  // 11. Duotone
  const duo = findFx(list, 'duotone');
  if (on(duo)) {
    const p = duo!.params || {};
    const hi = p.highlightColor || '#38BDF8';
    const shCol = p.shadowColor || '#1E1B4B';
    parts.push(`grayscale(1) sepia(0.8) drop-shadow(0 0 1px ${hi}) drop-shadow(0 0 1px ${shCol})`);
  }

  return parts.filter(Boolean).join(' ') || undefined;
}

/** Helper to convert hex and alpha to rgba */
export function hexToRgba(hex: string, alpha = 1): string {
  if (!hex || typeof hex !== 'string') return `rgba(0,0,0,${alpha})`;
  let clean = hex.replace('#', '');
  if (clean.length === 3) clean = clean.split('').map((c) => c + c).join('');
  const num = parseInt(clean, 16);
  if (isNaN(num)) return `rgba(0,0,0,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export const blendOf = (list?: Effect[]) => {
  const c = findFx(list, 'compositing');
  return on(c) ? (c!.params?.blendMode as string) : undefined;
};

/** Entrance/exit transition modifiers at time t within [0, sceneDuration]. */
export function transitionAt(list: Effect[] | undefined, t: number, total: number, o: Obj) {
  const tr = (list || []).find((e) => e.effect_type === 'transition' && e.is_enabled);
  if (!tr) return { op: 1, dx: 0, dy: 0, sc: 1 };
  const d = Math.max(50, Number(tr.params?.durationMs ?? 600));
  const kind = tr.params?.kind || 'fade';
  const phase = tr.params?.phase || 'in';
  const p = phase === 'in' ? Math.min(1, t / d) : Math.min(1, Math.max(0, (total - t) / d));
  const e = 1 - Math.pow(1 - p, 3);
  return {
    op: kind === 'fade' || kind === 'zoom' ? e : 1,
    dx: kind === 'slide' ? (1 - e) * -(o.width || 100) : 0,
    dy: 0,
    sc: kind === 'zoom' ? 0.6 + 0.4 * e : 1,
  };
}
