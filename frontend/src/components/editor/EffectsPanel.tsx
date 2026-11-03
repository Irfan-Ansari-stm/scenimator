'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import {
  ChevronDown,
  Sparkles,
  Sliders,
  Palette,
  Layers,
  RotateCcw,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Sun,
  Contrast,
  Droplet,
  Compass,
  CircleDot,
  Wand2,
  Film,
  Diamond as KfIcon,
  HelpCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useEditor } from '@/lib/editorStore';
import {
  FILTER_PRESETS,
  GRADE_PRESETS,
  DEFAULT_ADJUST,
  VISUAL_EFFECT_DEFS,
  TRANSITIONS,
  BLEND_MODES,
  findFx,
  on,
} from '@/lib/effects';
import { cn } from '@/lib/utils';
import type { EffectType, TrackProp } from '@/lib/types';

// =============================================================================
// Visual Filter Thumbnail Component (Real multi-colored SVG graphics)
// =============================================================================
function FilterThumb({
  id,
  css,
  label,
  active,
  onClick,
}: {
  id: string;
  css: string;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex flex-col items-center gap-1 rounded-lg border p-1 text-center transition-all',
        active
          ? 'border-brand-400 bg-brand-500/15 shadow-sm shadow-brand-500/25 ring-1 ring-brand-400/40'
          : 'border-ink-700/80 bg-ink-850 hover:border-ink-600 hover:bg-ink-800'
      )}
      title={label}
    >
      <div className="relative h-11 w-full rounded overflow-hidden bg-ink-900 border border-ink-750">
        <svg
          viewBox="0 0 80 50"
          className="h-full w-full object-cover transition-transform group-hover:scale-105"
          style={{ filter: css || undefined }}
        >
          <defs>
            <linearGradient id={`grad-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#F472B6" />
            </linearGradient>
          </defs>
          <rect width="80" height="50" fill={`url(#grad-${id})`} />
          <circle cx="22" cy="16" r="10" fill="#FBBF24" />
          <path d="M0 50 L28 22 L50 40 L68 24 L80 50 Z" fill="#1E1B4B" opacity="0.9" />
          <path d="M18 50 L38 30 L56 46 L80 50 Z" fill="#0F172A" />
        </svg>
      </div>
      <span
        className={cn(
          'text-[10px] font-medium truncate max-w-[58px]',
          active ? 'text-white font-semibold' : 'text-mist-400 group-hover:text-mist-200'
        )}
      >
        {label}
      </span>
    </button>
  );
}

// =============================================================================
// Precision Adjustment Slider with Keyframe Add Button
// =============================================================================
function PrecisionSlider({
  label,
  icon: Icon,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChangeLive,
  onCommit,
  onAddKeyframe,
  hasKeyframe = false,
}: {
  label: string;
  icon?: any;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChangeLive: (v: number) => void;
  onCommit: (v: number) => void;
  onAddKeyframe?: () => void;
  hasKeyframe?: boolean;
}) {
  const [localVal, setLocalVal] = useState<number>(value);
  const isDragging = useRef(false);

  useEffect(() => {
    if (!isDragging.current) setLocalVal(value);
  }, [value]);

  const handleChange = (newVal: number) => {
    const clamped = Math.min(max, Math.max(min, newVal));
    setLocalVal(clamped);
    onChangeLive(clamped);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1.5 text-mist-300 font-medium select-none">
          {Icon && <Icon className="h-3.5 w-3.5 text-mist-500" />}
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          {onAddKeyframe && (
            <button
              type="button"
              onClick={onAddKeyframe}
              title={`Add keyframe on ${label} at current timeline position`}
              className={cn(
                'rounded p-0.5 text-[10px] transition',
                hasKeyframe
                  ? 'text-brand-400 hover:text-brand-300'
                  : 'text-mist-600 hover:text-white'
              )}
            >
              <KfIcon className="h-3 w-3 fill-current" />
            </button>
          )}
          <div className="relative flex items-center">
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={Math.round(localVal * 10) / 10}
              onChange={(e) => {
                const n = parseFloat(e.target.value);
                if (!isNaN(n)) {
                  handleChange(n);
                  onCommit(n);
                }
              }}
              className="h-5 w-12 rounded bg-ink-800 px-1 text-right text-[11px] font-mono text-white border border-ink-700 focus:border-brand-400 focus:outline-none"
            />
            {suffix && <span className="ml-0.5 text-[10px] text-mist-500 font-mono">{suffix}</span>}
          </div>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={localVal}
        onPointerDown={() => {
          isDragging.current = true;
        }}
        onChange={(e) => {
          handleChange(parseFloat(e.target.value));
        }}
        onPointerUp={() => {
          isDragging.current = false;
          onCommit(localVal);
        }}
        onKeyUp={() => {
          isDragging.current = false;
          onCommit(localVal);
        }}
        className="w-full accent-brand-500 h-1.5 bg-ink-700 rounded-lg appearance-none cursor-pointer"
      />
    </div>
  );
}

// =============================================================================
// Collapsible Section Container
// =============================================================================
function FxSection({
  title,
  icon: Icon,
  badge,
  right,
  defaultOpen = true,
  children,
}: {
  title: string;
  icon?: any;
  badge?: string;
  right?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-ink-800/80 last:border-b-0">
      <div className="flex items-center justify-between px-3 py-2.5 bg-ink-900/40 select-none">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex items-center gap-2 text-xs font-semibold text-mist-200 hover:text-white transition"
        >
          <ChevronDown className={cn('h-3.5 w-3.5 text-mist-500 transition-transform', !open && '-rotate-90')} />
          {Icon && <Icon className="h-3.5 w-3.5 text-brand-400" />}
          <span>{title}</span>
          {badge && (
            <span className="rounded bg-brand-500/20 px-1.5 py-0.2 text-[9px] font-medium text-brand-300 border border-brand-500/30">
              {badge}
            </span>
          )}
        </button>
        {right && <div className="flex items-center gap-1.5">{right}</div>}
      </div>
      {open && <div className="px-3 pb-3 pt-1">{children}</div>}
    </div>
  );
}

// =============================================================================
// Master Effects Panel Component
// =============================================================================
export function EffectsPanel() {
  const s = useEditor();
  const o = s.objects.find((x) => x.id === s.selectedId);
  const [scope, setScope] = useState<'object' | 'scene'>('object');
  const [activeTab, setActiveTab] = useState<'all' | 'filters' | 'adjust' | 'grading' | 'visual'>('all');

  // Automatic scope adjustment: if no object is selected, fall back to scene
  useEffect(() => {
    if (!o && scope === 'object') {
      setScope('scene');
    } else if (o && scope === 'scene') {
      setScope('object');
    }
  }, [o?.id]);

  const target = scope === 'object' && o ? { objectId: o.id } : { sceneId: s.sceneId! };
  const list = scope === 'object' && o ? s.effects[o.id] || [] : s.sceneEffects || [];

  // Track keyframes lookup for selected object
  const objTracks = o ? s.tracks[o.id] || [] : [];
  const hasTrack = (prop: TrackProp) => objTracks.some((t) => t.property === prop);

  const getFx = (t: string) => findFx(list, t);

  // Fast local + server commit
  const saveFx = (t: EffectType, params: Record<string, any>, en = true) => {
    s.setLiveEffectParams(target, t, params);
    s.saveEffect(target, t, params, en);
  };

  const handleLiveParam = (t: EffectType, params: Record<string, any>) => {
    s.setLiveEffectParams(target, t, params);
  };

  // Add animation keyframe shortcut
  const handleAddKf = async (prop: TrackProp, value: number) => {
    if (!o) return;
    try {
      let tr = objTracks.find((t) => t.property === prop);
      if (!tr) {
        tr = (await s.addTrack(o.id, prop)) as any;
      }
      if (tr) {
        await s.upsertKf(tr, s.time, value);
        toast.success(`Keyframed ${prop} at ${Math.round(s.time)}ms`);
      }
    } catch (e: any) {
      toast.error(e?.message || 'Failed to add keyframe');
    }
  };

  // Filter effect parameters
  const filterFx = getFx('filter');
  const activeFilterPreset = (filterFx?.params?.preset as string) || 'none';
  const filterIntensity = Number(filterFx?.params?.intensity ?? 100);

  // Adjust parameters (stored alongside filter params or independently)
  const adjustParams = {
    ...DEFAULT_ADJUST,
    ...(filterFx?.params || {}),
  };

  // Color grading parameters
  const gradeFx = getFx('color_grade');
  const activeGradePreset = (gradeFx?.params?.preset as string) || 'none';
  const gradeIntensity = Number(gradeFx?.params?.intensity ?? 100);
  const gradeTint = (gradeFx?.params?.tint as string) || '#6E56FF';

  // Reset Adjustments handler (restores to 100, 100, 100, 0, 0 without removing filters)
  const handleResetAdjustments = () => {
    const updated = {
      ...adjustParams,
      ...DEFAULT_ADJUST,
      preset: activeFilterPreset,
      intensity: filterIntensity,
    };
    saveFx('filter', updated, activeFilterPreset !== 'none');
    toast.success('Adjustments reset to defaults');
  };

  // Reset Color Grading handler
  const handleResetColorGrading = () => {
    if (gradeFx) {
      s.removeEffect(gradeFx);
    }
    toast.success('Color grading reset to None');
  };

  // Reset All Effects
  const handleResetAll = () => {
    if (list.length === 0) return;
    if (confirm(`Remove all ${list.length} effects from this ${scope}?`)) {
      list.forEach((e) => s.removeEffect(e));
      toast.success('All effects cleared');
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto text-ink-100 bg-ink-900 select-none pb-8 scrollbar-thin scrollbar-thumb-ink-700">
      {/* ------------------------------------------------------------- Target Scope Selector */}
      <div className="p-3 border-b border-ink-800 bg-ink-950/60 shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold text-mist-400 uppercase tracking-wider">
            Apply Effects To
          </span>
          <span className="text-[10px] text-brand-300 font-mono">
            {list.filter((x) => x.is_enabled).length} Active
          </span>
        </div>
        <div className="grid grid-cols-2 rounded-lg border border-ink-750 bg-ink-900 p-0.5 text-xs">
          <button
            type="button"
            disabled={!o}
            onClick={() => setScope('object')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md py-1.5 font-medium transition disabled:opacity-40',
              scope === 'object'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-white hover:bg-ink-800'
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="truncate max-w-[100px]">{o?.name || 'No selection'}</span>
          </button>
          <button
            type="button"
            onClick={() => setScope('scene')}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md py-1.5 font-medium transition',
              scope === 'scene'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-white hover:bg-ink-800'
            )}
          >
            <Film className="h-3.5 w-3.5" />
            <span>Whole Scene</span>
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- 1. Filters Section */}
      <FxSection
        title="Filters"
        icon={Wand2}
        badge={activeFilterPreset !== 'none' ? FILTER_PRESETS[activeFilterPreset]?.label : undefined}
        right={
          activeFilterPreset !== 'none' && (
            <button
              type="button"
              onClick={() => saveFx('filter', { ...adjustParams, preset: 'none', intensity: 100 }, false)}
              className="text-[10px] text-mist-400 hover:text-bad underline transition"
            >
              Clear
            </button>
          )
        }
      >
        <div className="grid grid-cols-4 gap-2 mb-3">
          {Object.entries(FILTER_PRESETS).map(([key, p]) => {
            const isActive = activeFilterPreset === key && (filterFx?.is_enabled ?? true);
            return (
              <FilterThumb
                key={key}
                id={key}
                label={p.label}
                css={p.css}
                active={isActive}
                onClick={() => {
                  const shouldEnable = key !== 'none';
                  saveFx(
                    'filter',
                    {
                      ...adjustParams,
                      preset: key,
                      intensity: filterIntensity,
                    },
                    shouldEnable
                  );
                }}
              />
            );
          })}
        </div>

        {activeFilterPreset !== 'none' && (
          <div className="mt-2 pt-2 border-t border-ink-800/80">
            <PrecisionSlider
              label="Filter Intensity"
              value={filterIntensity}
              min={0}
              max={100}
              suffix="%"
              onChangeLive={(v) => handleLiveParam('filter', { ...adjustParams, intensity: v })}
              onCommit={(v) => saveFx('filter', { ...adjustParams, intensity: v }, true)}
              onAddKeyframe={() => handleAddKf('effect_filter_intensity', filterIntensity)}
              hasKeyframe={hasTrack('effect_filter_intensity')}
            />
          </div>
        )}
      </FxSection>

      {/* ------------------------------------------------------------- 2. Adjustment Controls */}
      <FxSection
        title="Adjust"
        icon={Sliders}
        right={
          <button
            type="button"
            onClick={handleResetAdjustments}
            className="flex items-center gap-1 text-[10px] text-mist-400 hover:text-white transition hover:underline"
            title="Reset Brightness, Contrast, Saturation, Hue, and Blur"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Reset
          </button>
        }
      >
        <div className="space-y-3 pt-1">
          {/* Brightness: Default 100, Range 0-200 */}
          <PrecisionSlider
            label="Brightness"
            icon={Sun}
            value={adjustParams.brightness}
            min={0}
            max={200}
            suffix="%"
            onChangeLive={(v) => handleLiveParam('filter', { ...adjustParams, brightness: v })}
            onCommit={(v) => saveFx('filter', { ...adjustParams, brightness: v }, true)}
            onAddKeyframe={() => handleAddKf('effect_brightness', adjustParams.brightness)}
            hasKeyframe={hasTrack('effect_brightness')}
          />

          {/* Contrast: Default 100, Range 0-200 */}
          <PrecisionSlider
            label="Contrast"
            icon={Contrast}
            value={adjustParams.contrast}
            min={0}
            max={200}
            suffix="%"
            onChangeLive={(v) => handleLiveParam('filter', { ...adjustParams, contrast: v })}
            onCommit={(v) => saveFx('filter', { ...adjustParams, contrast: v }, true)}
            onAddKeyframe={() => handleAddKf('effect_contrast', adjustParams.contrast)}
            hasKeyframe={hasTrack('effect_contrast')}
          />

          {/* Saturation: Default 100, Range 0-200 */}
          <PrecisionSlider
            label="Saturation"
            icon={Droplet}
            value={adjustParams.saturation}
            min={0}
            max={200}
            suffix="%"
            onChangeLive={(v) => handleLiveParam('filter', { ...adjustParams, saturation: v })}
            onCommit={(v) => saveFx('filter', { ...adjustParams, saturation: v }, true)}
            onAddKeyframe={() => handleAddKf('effect_saturation', adjustParams.saturation)}
            hasKeyframe={hasTrack('effect_saturation')}
          />

          {/* Hue: Default 0, Range -180 to 180 */}
          <PrecisionSlider
            label="Hue Rotation"
            icon={Compass}
            value={adjustParams.hue}
            min={-180}
            max={180}
            suffix="°"
            onChangeLive={(v) => handleLiveParam('filter', { ...adjustParams, hue: v })}
            onCommit={(v) => saveFx('filter', { ...adjustParams, hue: v }, true)}
            onAddKeyframe={() => handleAddKf('effect_hue', adjustParams.hue)}
            hasKeyframe={hasTrack('effect_hue')}
          />

          {/* Blur: Default 0, Range 0-100 */}
          <PrecisionSlider
            label="Blur Radius"
            icon={CircleDot}
            value={adjustParams.blur}
            min={0}
            max={100}
            step={0.5}
            suffix="px"
            onChangeLive={(v) => handleLiveParam('filter', { ...adjustParams, blur: v })}
            onCommit={(v) => saveFx('filter', { ...adjustParams, blur: v }, true)}
            onAddKeyframe={() => handleAddKf('effect_blur', adjustParams.blur)}
            hasKeyframe={hasTrack('effect_blur')}
          />
        </div>
      </FxSection>

      {/* ------------------------------------------------------------- 3. Color Grading */}
      <FxSection
        title="Color Grading"
        icon={Palette}
        badge={activeGradePreset !== 'none' ? GRADE_PRESETS[activeGradePreset]?.label : undefined}
        right={
          activeGradePreset !== 'none' && (
            <button
              type="button"
              onClick={handleResetColorGrading}
              className="text-[10px] text-mist-400 hover:text-bad underline transition"
            >
              Reset
            </button>
          )
        }
      >
        <div className="grid grid-cols-4 gap-2 mb-3">
          {Object.entries(GRADE_PRESETS).map(([key, p]) => {
            const isActive = activeGradePreset === key && (gradeFx?.is_enabled ?? true);
            return (
              <FilterThumb
                key={key}
                id={`grade-${key}`}
                label={p.label}
                css={p.css}
                active={isActive}
                onClick={() => {
                  const shouldEnable = key !== 'none';
                  saveFx(
                    'color_grade',
                    {
                      preset: key,
                      intensity: gradeIntensity,
                      tint: p.tint,
                    },
                    shouldEnable
                  );
                }}
              />
            );
          })}
        </div>

        {activeGradePreset !== 'none' && (
          <div className="space-y-3 pt-2 border-t border-ink-800/80">
            <PrecisionSlider
              label="Grade Intensity"
              value={gradeIntensity}
              min={0}
              max={100}
              suffix="%"
              onChangeLive={(v) => handleLiveParam('color_grade', { ...(gradeFx?.params || {}), intensity: v })}
              onCommit={(v) => saveFx('color_grade', { ...(gradeFx?.params || {}), intensity: v }, true)}
              onAddKeyframe={() => handleAddKf('effect_grade_intensity', gradeIntensity)}
              hasKeyframe={hasTrack('effect_grade_intensity')}
            />

            {activeGradePreset === 'custom' && (
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-mist-400 font-medium">Custom Tint Color</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={gradeTint}
                    onChange={(e) =>
                      saveFx(
                        'color_grade',
                        {
                          ...(gradeFx?.params || {}),
                          preset: 'custom',
                          tint: e.target.value.toUpperCase(),
                        },
                        true
                      )
                    }
                    className="h-6 w-8 rounded cursor-pointer border border-ink-700 bg-transparent p-0"
                  />
                  <span className="font-mono text-[10px] text-mist-300">{gradeTint}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </FxSection>

      {/* ------------------------------------------------------------- 4. Visual Effects Library */}
      <FxSection title="Visual Effects" icon={Sparkles} badge={`${list.filter((e) => e.effect_type !== 'filter' && e.effect_type !== 'color_grade' && e.is_enabled).length}`}>
        <div className="space-y-2 pt-1">
          {VISUAL_EFFECT_DEFS.map((def) => {
            const ef = getFx(def.type);
            const isEnabled = !!ef?.is_enabled;
            const params = { ...def.def, ...(ef?.params || {}) } as any;

            return (
              <div
                key={def.type}
                className={cn(
                  'rounded-lg border transition-all overflow-hidden',
                  isEnabled
                    ? 'border-brand-500/40 bg-ink-850/80'
                    : 'border-ink-800/80 bg-ink-900/40 hover:border-ink-700'
                )}
              >
                {/* Header Toggle Row */}
                <div className="flex items-center justify-between px-2.5 py-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id={`fx-toggle-${def.type}`}
                      checked={isEnabled}
                      onChange={(e) => saveFx(def.type as any, params, e.target.checked)}
                      className="accent-brand-500 h-3.5 w-3.5 rounded"
                    />
                    <label
                      htmlFor={`fx-toggle-${def.type}`}
                      className={cn(
                        'text-xs font-medium cursor-pointer',
                        isEnabled ? 'text-white' : 'text-mist-400'
                      )}
                    >
                      {def.label}
                    </label>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isEnabled && (
                      <button
                        type="button"
                        onClick={() => s.removeEffect(ef!)}
                        className="p-1 text-mist-500 hover:text-bad transition rounded"
                        title="Remove effect"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Sub-controls drawer when enabled */}
                {isEnabled && (
                  <div className="px-2.5 pb-2.5 pt-1 space-y-2.5 border-t border-ink-800/60 bg-ink-900/60 text-[11px]">
                    {/* Shadow Controls */}
                    {def.type === 'shadow' && (
                      <>
                        <PrecisionSlider
                          label="Horizontal Offset (X)"
                          value={params.x ?? 6}
                          min={-60}
                          max={60}
                          suffix="px"
                          onChangeLive={(v) => handleLiveParam('shadow', { ...params, x: v })}
                          onCommit={(v) => saveFx('shadow', { ...params, x: v }, true)}
                        />
                        <PrecisionSlider
                          label="Vertical Offset (Y)"
                          value={params.y ?? 6}
                          min={-60}
                          max={60}
                          suffix="px"
                          onChangeLive={(v) => handleLiveParam('shadow', { ...params, y: v })}
                          onCommit={(v) => saveFx('shadow', { ...params, y: v }, true)}
                        />
                        <PrecisionSlider
                          label="Blur Radius"
                          value={params.blur ?? 8}
                          min={0}
                          max={60}
                          suffix="px"
                          onChangeLive={(v) => handleLiveParam('shadow', { ...params, blur: v })}
                          onCommit={(v) => saveFx('shadow', { ...params, blur: v }, true)}
                        />
                        <PrecisionSlider
                          label="Opacity"
                          value={params.opacity ?? 50}
                          min={0}
                          max={100}
                          suffix="%"
                          onChangeLive={(v) => handleLiveParam('shadow', { ...params, opacity: v })}
                          onCommit={(v) => saveFx('shadow', { ...params, opacity: v }, true)}
                          onAddKeyframe={() => handleAddKf('effect_shadow', params.opacity ?? 50)}
                          hasKeyframe={hasTrack('effect_shadow')}
                        />
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-mist-400">Shadow Color</span>
                          <input
                            type="color"
                            value={params.color || '#000000'}
                            onChange={(e) => saveFx('shadow', { ...params, color: e.target.value.toUpperCase() }, true)}
                            className="h-5 w-7 rounded cursor-pointer border border-ink-700 bg-transparent p-0"
                          />
                        </div>
                      </>
                    )}

                    {/* Glow Controls */}
                    {def.type === 'glow' && (
                      <>
                        <PrecisionSlider
                          label="Glow Intensity"
                          value={params.intensity ?? 40}
                          min={0}
                          max={100}
                          suffix="%"
                          onChangeLive={(v) => handleLiveParam('glow', { ...params, intensity: v })}
                          onCommit={(v) => saveFx('glow', { ...params, intensity: v }, true)}
                          onAddKeyframe={() => handleAddKf('effect_glow', params.intensity ?? 40)}
                          hasKeyframe={hasTrack('effect_glow')}
                        />
                        <PrecisionSlider
                          label="Glow Radius"
                          value={params.radius ?? 12}
                          min={0}
                          max={50}
                          suffix="px"
                          onChangeLive={(v) => handleLiveParam('glow', { ...params, radius: v })}
                          onCommit={(v) => saveFx('glow', { ...params, radius: v }, true)}
                        />
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-mist-400">Glow Color</span>
                          <input
                            type="color"
                            value={params.color || '#8B78FF'}
                            onChange={(e) => saveFx('glow', { ...params, color: e.target.value.toUpperCase() }, true)}
                            className="h-5 w-7 rounded cursor-pointer border border-ink-700 bg-transparent p-0"
                          />
                        </div>
                      </>
                    )}

                    {/* Outer Glow Controls */}
                    {def.type === 'outer_glow' && (
                      <>
                        <PrecisionSlider
                          label="Intensity"
                          value={params.intensity ?? 60}
                          min={0}
                          max={100}
                          suffix="%"
                          onChangeLive={(v) => handleLiveParam('outer_glow', { ...params, intensity: v })}
                          onCommit={(v) => saveFx('outer_glow', { ...params, intensity: v }, true)}
                        />
                        <PrecisionSlider
                          label="Radius"
                          value={params.radius ?? 20}
                          min={0}
                          max={60}
                          suffix="px"
                          onChangeLive={(v) => handleLiveParam('outer_glow', { ...params, radius: v })}
                          onCommit={(v) => saveFx('outer_glow', { ...params, radius: v }, true)}
                        />
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-mist-400">Outer Glow Color</span>
                          <input
                            type="color"
                            value={params.color || '#38BDF8'}
                            onChange={(e) => saveFx('outer_glow', { ...params, color: e.target.value.toUpperCase() }, true)}
                            className="h-5 w-7 rounded cursor-pointer border border-ink-700 bg-transparent p-0"
                          />
                        </div>
                      </>
                    )}

                    {/* Outline Controls */}
                    {def.type === 'outline' && (
                      <>
                        <PrecisionSlider
                          label="Outline Width"
                          value={params.width ?? 3}
                          min={1}
                          max={20}
                          suffix="px"
                          onChangeLive={(v) => handleLiveParam('outline', { ...params, width: v })}
                          onCommit={(v) => saveFx('outline', { ...params, width: v }, true)}
                          onAddKeyframe={() => handleAddKf('effect_outline', params.width ?? 3)}
                          hasKeyframe={hasTrack('effect_outline')}
                        />
                        <PrecisionSlider
                          label="Opacity"
                          value={params.opacity ?? 100}
                          min={0}
                          max={100}
                          suffix="%"
                          onChangeLive={(v) => handleLiveParam('outline', { ...params, opacity: v })}
                          onCommit={(v) => saveFx('outline', { ...params, opacity: v }, true)}
                        />
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-mist-400">Outline Color</span>
                          <input
                            type="color"
                            value={params.color || '#FFFFFF'}
                            onChange={(e) => saveFx('outline', { ...params, color: e.target.value.toUpperCase() }, true)}
                            className="h-5 w-7 rounded cursor-pointer border border-ink-700 bg-transparent p-0"
                          />
                        </div>
                      </>
                    )}

                    {/* Generic Intensity Slider for other effects */}
                    {params.intensity !== undefined && def.type !== 'glow' && def.type !== 'outer_glow' && (
                      <PrecisionSlider
                        label="Intensity"
                        value={params.intensity}
                        min={0}
                        max={100}
                        suffix="%"
                        onChangeLive={(v) => handleLiveParam(def.type as any, { ...params, intensity: v })}
                        onCommit={(v) => saveFx(def.type as any, { ...params, intensity: v }, true)}
                      />
                    )}

                    {/* Radius Slider if applicable */}
                    {params.radius !== undefined && def.type !== 'glow' && def.type !== 'outer_glow' && (
                      <PrecisionSlider
                        label="Radius"
                        value={params.radius}
                        min={0}
                        max={60}
                        suffix="px"
                        onChangeLive={(v) => handleLiveParam(def.type as any, { ...params, radius: v })}
                        onCommit={(v) => saveFx(def.type as any, { ...params, radius: v }, true)}
                      />
                    )}

                    {/* Duotone Highlights & Shadows */}
                    {def.type === 'duotone' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="flex items-center justify-between">
                          <span className="text-mist-400">Highlight</span>
                          <input
                            type="color"
                            value={params.highlightColor || '#38BDF8'}
                            onChange={(e) =>
                              saveFx('duotone', { ...params, highlightColor: e.target.value.toUpperCase() }, true)
                            }
                            className="h-5 w-6 rounded cursor-pointer border border-ink-700 bg-transparent p-0"
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-mist-400">Shadow</span>
                          <input
                            type="color"
                            value={params.shadowColor || '#1E1B4B'}
                            onChange={(e) =>
                              saveFx('duotone', { ...params, shadowColor: e.target.value.toUpperCase() }, true)
                            }
                            className="h-5 w-6 rounded cursor-pointer border border-ink-700 bg-transparent p-0"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </FxSection>

      {/* ------------------------------------------------------------- 5. Transitions & Compositing */}
      <FxSection title="Transitions & Blending" defaultOpen={false}>
        {/* Transitions */}
        <div className="space-y-2 mb-3">
          <label className="flex items-center justify-between text-xs font-medium text-mist-300">
            <span>Scene Transition</span>
            <input
              type="checkbox"
              checked={!!getFx('transition')?.is_enabled}
              onChange={(e) =>
                saveFx(
                  'transition',
                  { kind: 'fade', phase: 'in', durationMs: 600, ...(getFx('transition')?.params || {}) },
                  e.target.checked
                )
              }
              className="accent-brand-500 h-3.5 w-3.5 rounded"
            />
          </label>
          {getFx('transition')?.is_enabled && (
            <div className="space-y-2 pt-1 border-t border-ink-800 text-[11px]">
              <div className="grid grid-cols-3 gap-1">
                {TRANSITIONS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => saveFx('transition', { ...(getFx('transition')?.params || {}), kind: k }, true)}
                    className={cn(
                      'rounded border py-1 capitalize transition font-medium',
                      (getFx('transition')?.params?.kind || 'fade') === k
                        ? 'border-brand-400 bg-brand-500/20 text-white'
                        : 'border-ink-700 text-mist-400 hover:text-white'
                    )}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <PrecisionSlider
                label="Duration"
                value={getFx('transition')?.params?.durationMs ?? 600}
                min={100}
                max={3000}
                step={50}
                suffix="ms"
                onChangeLive={(v) => handleLiveParam('transition', { ...(getFx('transition')?.params || {}), durationMs: v })}
                onCommit={(v) => saveFx('transition', { ...(getFx('transition')?.params || {}), durationMs: v }, true)}
              />
            </div>
          )}
        </div>

        {/* Compositing / Blend Mode */}
        <div className="pt-2 border-t border-ink-800 space-y-1.5">
          <label className="text-[11px] font-medium text-mist-400">Compositing Blend Mode</label>
          <select
            value={getFx('compositing')?.params?.blendMode || 'normal'}
            onChange={(e) =>
              saveFx('compositing', { blendMode: e.target.value }, e.target.value !== 'normal')
            }
            className="field-sm w-full bg-ink-800 border-ink-700 text-xs text-white"
          >
            {BLEND_MODES.map((b) => (
              <option key={b} value={b}>
                {b.charAt(0).toUpperCase() + b.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </FxSection>

      {/* ------------------------------------------------------------- 6. Master Reset Controls */}
      {list.length > 0 && (
        <div className="p-3 pt-4 border-t border-ink-800">
          <button
            type="button"
            onClick={handleResetAll}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-xs font-medium text-bad hover:bg-bad/20 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All Effects ({list.length})
          </button>
        </div>
      )}
    </div>
  );
}
