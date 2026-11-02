'use client';

import { useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Copy,
  Diamond,
  Lock,
  Trash2,
  Unlock,
  FlipHorizontal,
  FlipVertical,
  Link as LinkIcon,
  Unlink,
  Eye,
  EyeOff,
  RotateCcw,
  Layers,
  FolderPlus,
  FolderMinus,
  Sparkles,
} from 'lucide-react';
import { NumField, Section } from './Inputs';
import { useEditor, valueAt } from '@/lib/editorStore';
import { PROP_META } from '@/lib/anim';
import type { TrackProp } from '@/lib/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const SHAPES = ['rect', 'rounded', 'ellipse', 'triangle', 'star', 'line', 'arrow'];

const BLEND_MODES = [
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

const ANCHORS = [
  { x: 0, y: 0, label: 'Top-Left' },
  { x: 0.5, y: 0, label: 'Top-Center' },
  { x: 1, y: 0, label: 'Top-Right' },
  { x: 0, y: 0.5, label: 'Mid-Left' },
  { x: 0.5, y: 0.5, label: 'Center' },
  { x: 1, y: 0.5, label: 'Mid-Right' },
  { x: 0, y: 1, label: 'Bottom-Left' },
  { x: 0.5, y: 1, label: 'Bottom-Center' },
  { x: 1, y: 1, label: 'Bottom-Right' },
];

export function PropertiesPanel() {
  const s = useEditor();
  const o = s.objects.find((x) => x.id === s.selectedId);
  const p = s.project;

  const [uniformScale, setUniformScale] = useState(true);

  if (!o || !p) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center text-mist-500">
        <Layers className="h-8 w-8 mb-2 text-ink-600" />
        <p className="text-xs font-medium text-mist-400">No object selected</p>
        <p className="mt-1 text-[11px] text-mist-600">
          Click an object on the canvas or timeline layer to inspect and edit its properties.
        </p>
      </div>
    );
  }

  const tr = s.tracks[o.id] || [];
  const v = (k: TrackProp) => Number(valueAt(o, tr, s.kfs, k, s.time));
  const animated = (k: TrackProp) => {
    const t = tr.find((x) => x.property === k);
    return !!t && (s.kfs[t.id] || []).length > 0;
  };

  const prop = o.properties || {};
  const setProps = (patch: Record<string, unknown>) =>
    s.patchObject(o.id, { properties: { ...prop, ...patch } });

  const curW = Number(v('width'));
  const curH = Number(v('height'));
  const aspect = Number(prop.aspectRatio) || (curW > 0 && curH > 0 ? curW / curH : 1);

  const handleWidthChange = (newW: number) => {
    s.setProp(o.id, 'width', newW);
    if (uniformScale && aspect > 0) {
      s.setProp(o.id, 'height', Math.round(newW / aspect));
    }
  };

  const handleHeightChange = (newH: number) => {
    s.setProp(o.id, 'height', newH);
    if (uniformScale && aspect > 0) {
      s.setProp(o.id, 'width', Math.round(newH * aspect));
    }
  };

  const W = (label: string, k: TrackProp, step = 1, min?: number, max?: number, customChange?: (n: number) => void) => (
    <div className="relative">
      <NumField
        label={label}
        value={v(k)}
        step={step}
        min={min}
        max={max}
        onChange={(n) => (customChange ? customChange(n) : s.setProp(o.id, k, n))}
      />
      <button
        className={cn(
          'absolute right-0 top-0 transition',
          animated(k) ? 'text-key-400' : 'text-mist-700 hover:text-key-400'
        )}
        title="Keyframe at playhead"
        aria-label={`Keyframe ${PROP_META[k].label}`}
        onClick={() => s.addKeyframeHere(o.id, k)}
      >
        <Diamond className="h-3 w-3" />
      </button>
    </div>
  );

  const align = (how: string) => {
    const w = v('width') * Math.abs(v('scale_x'));
    const h = v('height') * Math.abs(v('scale_y'));
    if (how === 'l') s.setProp(o.id, 'position_x', 0);
    if (how === 'c') s.setProp(o.id, 'position_x', Math.round((p.canvas_width - w) / 2));
    if (how === 'r') s.setProp(o.id, 'position_x', Math.round(p.canvas_width - w));
    if (how === 't') s.setProp(o.id, 'position_y', 0);
    if (how === 'm') s.setProp(o.id, 'position_y', Math.round((p.canvas_height - h) / 2));
    if (how === 'b') s.setProp(o.id, 'position_y', Math.round(p.canvas_height - h));
  };

  const distribute = (axis: 'h' | 'v') => {
    const list = [...s.objects].sort((a, b) =>
      axis === 'h' ? a.position_x - b.position_x : a.position_y - b.position_y
    );
    if (list.length < 2) return;
    const totalDim = axis === 'h' ? p.canvas_width : p.canvas_height;
    const step = Math.round(totalDim / (list.length + 1));
    list.forEach((item, idx) => {
      if (axis === 'h') s.setProp(item.id, 'position_x', step * (idx + 1) - Math.round(item.width / 2));
      else s.setProp(item.id, 'position_y', step * (idx + 1) - Math.round(item.height / 2));
    });
    toast.success(`Distributed objects ${axis === 'h' ? 'horizontally' : 'vertically'}`);
  };

  const resetTransform = () => {
    s.setProp(o.id, 'rotation_deg', 0);
    s.setProp(o.id, 'scale_x', 1);
    s.setProp(o.id, 'scale_y', 1);
    setProps({ anchorX: 0.5, anchorY: 0.5 });
    if (prop.origWidth && prop.origHeight) {
      s.setProp(o.id, 'width', prop.origWidth as number);
      s.setProp(o.id, 'height', prop.origHeight as number);
    }
    toast.success('Reset transform to defaults');
  };

  const isGroup = o.object_type === 'group';
  const hasParent = Boolean(o.parent_object_id);
  const parents = s.objects.filter((x) => x.id !== o.id && x.parent_object_id !== o.id);

  return (
    <div className="pb-8 text-xs text-mist-200">
      {/* 1. OBJECT HEADER & ACTIONS */}
      <Section
        title="Object"
        right={
          <div className="flex items-center gap-1">
            <button
              className="rounded p-1 hover:bg-ink-800 text-mist-400 hover:text-white"
              aria-label="Duplicate"
              title="Duplicate (Ctrl D)"
              onClick={() => s.duplicateObject(o.id)}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            {isGroup ? (
              <button
                className="rounded p-1 hover:bg-ink-800 text-mist-400 hover:text-amber-400"
                aria-label="Ungroup"
                title="Ungroup"
                onClick={() => s.ungroup(o.id)}
              >
                <FolderMinus className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                className="rounded p-1 hover:bg-ink-800 text-mist-400 hover:text-brand-300"
                aria-label="Group"
                title="Group object"
                onClick={() => s.groupSelected()}
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              className="rounded p-1 hover:bg-ink-800 text-mist-400 hover:text-white"
              aria-label={o.is_visible ? 'Hide' : 'Show'}
              title={o.is_visible ? 'Hide' : 'Show'}
              onClick={() => s.patchObject(o.id, { isVisible: !o.is_visible })}
            >
              {o.is_visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-mist-500" />}
            </button>
            <button
              className="rounded p-1 hover:bg-ink-800 text-mist-400 hover:text-white"
              aria-label={o.is_locked ? 'Unlock' : 'Lock'}
              title={o.is_locked ? 'Unlock' : 'Lock'}
              onClick={() => s.patchObject(o.id, { isLocked: !o.is_locked })}
            >
              {o.is_locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5" />}
            </button>
            <button
              className="rounded p-1 text-bad hover:bg-ink-800"
              aria-label="Delete"
              title="Delete (Del)"
              onClick={() => s.removeObject(o.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      >
        <input
          key={o.id}
          className="field-sm font-medium text-white"
          defaultValue={o.name || ''}
          aria-label="Object name"
          onBlur={(e) =>
            e.target.value && e.target.value !== o.name && s.patchObject(o.id, { name: e.target.value })
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              (e.target as HTMLInputElement).blur();
            }
          }}
        />

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-mist-400">
          <span className="capitalize">{o.object_type.replace('_', ' ')}</span>
          {s.time > 0 && <span className="text-[10px] text-amber-400">✦ Editing @ {Math.round(s.time)}ms</span>}
        </div>

        {/* Asset Library Metadata Card */}
        {(Boolean(o.asset_id) || Boolean(prop.category) || Boolean(prop.src)) && (
          <div className="mt-2.5 rounded-lg border border-ink-800 bg-ink-950/60 p-2 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-mist-500">Asset</span>
              <span className="rounded bg-brand-500/20 px-1.5 py-0.2 text-[10px] font-medium text-brand-300 capitalize">
                {String(prop.category || (o.object_type === 'image' ? 'Image' : o.object_type)).replace('_', ' ')}
              </span>
            </div>
            {Boolean(prop.origWidth && prop.origHeight) && (
              <div className="flex items-center justify-between text-[10px] text-mist-400">
                <span>Native Resolution:</span>
                <span className="font-mono text-mist-300">{prop.origWidth as number} × {prop.origHeight as number} px</span>
              </div>
            )}
            {Boolean(prop.authorName) && (
              <div className="flex items-center justify-between text-[10px] text-mist-400">
                <span>Author:</span>
                <span className="truncate text-mist-300">{String(prop.authorName)}</span>
              </div>
            )}
          </div>
        )}
      </Section>

      {/* 2. TRANSFORM & ANCHOR */}
      <Section
        title="Transform"
        right={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUniformScale(!uniformScale)}
              className={cn(
                'flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border transition',
                uniformScale
                  ? 'border-brand-500/40 bg-brand-500/15 text-brand-300'
                  : 'border-ink-700 bg-ink-800 text-mist-400'
              )}
              title={uniformScale ? 'Uniform aspect ratio scaling locked' : 'Free proportional scaling'}
            >
              {uniformScale ? <LinkIcon className="h-2.5 w-2.5" /> : <Unlink className="h-2.5 w-2.5" />}
              <span>{uniformScale ? 'Locked' : 'Free'}</span>
            </button>
            <button
              type="button"
              onClick={resetTransform}
              className="rounded p-1 hover:bg-ink-800 text-mist-400 hover:text-white"
              title="Reset Transform"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          {W('X', 'position_x')}
          {W('Y', 'position_y')}
          {W('Width', 'width', 1, 1, undefined, handleWidthChange)}
          {W('Height', 'height', 1, 1, undefined, handleHeightChange)}
          {W('Rotation', 'rotation_deg')}
          {W('Opacity', 'opacity', 0.05, 0, 1)}
          {W('Scale X', 'scale_x', 0.05)}
          {W('Scale Y', 'scale_y', 0.05)}
        </div>

        {/* Quick Flips & 1-Click Keyframe All */}
        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            type="button"
            className="flex-1 rounded border border-ink-700 bg-ink-850 py-1 text-xs text-mist-300 hover:bg-ink-700 hover:text-white flex items-center justify-center gap-1"
            onClick={() => s.setProp(o.id, 'scale_x', Number(v('scale_x')) * -1)}
            title="Flip horizontally"
          >
            <FlipHorizontal className="h-3 w-3" />
            <span>Flip H</span>
          </button>
          <button
            type="button"
            className="flex-1 rounded border border-ink-700 bg-ink-850 py-1 text-xs text-mist-300 hover:bg-ink-700 hover:text-white flex items-center justify-center gap-1"
            onClick={() => s.setProp(o.id, 'scale_y', Number(v('scale_y')) * -1)}
            title="Flip vertically"
          >
            <FlipVertical className="h-3 w-3" />
            <span>Flip V</span>
          </button>
          <button
            type="button"
            className="rounded border border-key-500/40 bg-key-500/10 px-2 py-1 text-xs text-key-300 hover:bg-key-500/20 flex items-center gap-1"
            onClick={() => s.keyframeAllTransform(o.id)}
            title="Keyframe all transform properties at playhead"
          >
            <Diamond className="h-3 w-3" />
            <span>Key All</span>
          </button>
        </div>

        {/* 9-Point Anchor Selection Grid */}
        <div className="mt-3 flex items-center justify-between border-t border-ink-800 pt-2.5">
          <div>
            <span className="block text-[11px] font-medium text-mist-300">Anchor Origin</span>
            <span className="text-[10px] text-mist-500">Center of rotation & scale</span>
          </div>
          <div className="grid grid-cols-3 gap-1 rounded border border-ink-700 bg-ink-950 p-1">
            {ANCHORS.map((a) => {
              const active =
                (prop.anchorX ?? 0.5) === a.x && (prop.anchorY ?? 0.5) === a.y;
              return (
                <button
                  key={a.label}
                  type="button"
                  title={`Anchor: ${a.label}`}
                  onClick={() => setProps({ anchorX: a.x, anchorY: a.y })}
                  className={cn(
                    'h-4 w-4 rounded-sm transition flex items-center justify-center',
                    active
                      ? 'bg-brand-500 text-white ring-1 ring-white/50'
                      : 'bg-ink-800 hover:bg-ink-700 text-mist-500'
                  )}
                >
                  <span className={cn('h-1 w-1 rounded-full', active ? 'bg-white' : 'bg-mist-400')} />
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* 3. ALIGNMENT & DISTRIBUTION */}
      <Section title="Alignment & Distribution">
        <div className="space-y-2">
          <div className="flex gap-1">
            {[
              ['l', AlignStartVertical, 'Align left'],
              ['c', AlignCenterVertical, 'Center horizontally'],
              ['r', AlignEndVertical, 'Align right'],
              ['t', AlignStartHorizontal, 'Align top'],
              ['m', AlignCenterHorizontal, 'Center vertically'],
              ['b', AlignEndHorizontal, 'Align bottom'],
            ].map(([k, I, l]: any) => (
              <button
                key={k}
                className="flex-1 rounded border border-ink-700 bg-ink-850 py-1.5 hover:bg-ink-700 hover:text-white text-mist-300"
                aria-label={l}
                title={l}
                onClick={() => align(k)}
              >
                <I className="mx-auto h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          <div className="flex gap-1.5 pt-0.5">
            <button
              type="button"
              className="flex-1 rounded border border-ink-700 bg-ink-800/80 py-1 text-[11px] text-mist-400 hover:bg-ink-700 hover:text-white"
              onClick={() => distribute('h')}
              title="Distribute all objects horizontally across canvas"
            >
              Distribute Horiz
            </button>
            <button
              type="button"
              className="flex-1 rounded border border-ink-700 bg-ink-800/80 py-1 text-[11px] text-mist-400 hover:bg-ink-700 hover:text-white"
              onClick={() => distribute('v')}
              title="Distribute all objects vertically across canvas"
            >
              Distribute Vert
            </button>
          </div>
        </div>
      </Section>

      {/* 4. APPEARANCE & BLEND MODES */}
      <Section title="Appearance">
        <div className="space-y-3">
          {/* Blend Mode & Opacity */}
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-0.5 block text-[11px] text-mist-400">Blend Mode</span>
              <select
                className="field-sm capitalize"
                value={(prop.blendMode as string) || 'normal'}
                onChange={(e) => setProps({ blendMode: e.target.value })}
              >
                {BLEND_MODES.map((bm) => (
                  <option key={bm} value={bm}>
                    {bm.replace('-', ' ')}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-0.5 block text-[11px] text-mist-400">Opacity %</span>
              <input
                type="number"
                className="field-sm"
                min={0}
                max={100}
                value={Math.round(v('opacity') * 100)}
                onChange={(e) => s.setProp(o.id, 'opacity', Math.max(0, Math.min(1, +e.target.value / 100)))}
              />
            </label>
          </div>

          {/* Fill & Stroke */}
          <div className="grid grid-cols-3 items-end gap-2">
            <label className="block">
              <span className="mb-0.5 block text-[11px] text-mist-400">Fill</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  className="h-7 w-8 cursor-pointer rounded border border-ink-700 bg-transparent"
                  value={String(valueAt(o, tr, s.kfs, 'fill_color', s.time))}
                  onChange={(e) => s.setProp(o.id, 'fill_color', e.target.value.toUpperCase())}
                />
                <button
                  type="button"
                  className="text-mist-500 hover:text-key-400"
                  onClick={() => s.addKeyframeHere(o.id, 'fill_color')}
                  title="Keyframe fill color"
                >
                  <Diamond className="h-3 w-3" />
                </button>
              </div>
            </label>

            <label className="block">
              <span className="mb-0.5 block text-[11px] text-mist-400">Stroke</span>
              <input
                type="color"
                className="h-7 w-full cursor-pointer rounded border border-ink-700 bg-transparent"
                value={o.stroke_color || '#000000'}
                onChange={(e) => s.patchObject(o.id, { strokeColor: e.target.value.toUpperCase() })}
              />
            </label>

            <NumField
              label="Stroke Width"
              value={o.stroke_width}
              min={0}
              onChange={(n) => s.patchObject(o.id, { strokeWidth: n })}
            />
          </div>

          {/* Stroke Style */}
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-0.5 block text-[11px] text-mist-400">Stroke Pattern</span>
              <select
                className="field-sm"
                value={(prop.strokeStyle as string) || 'solid'}
                onChange={(e) => setProps({ strokeStyle: e.target.value })}
              >
                <option value="solid">Solid Line</option>
                <option value="dashed">Dashed (8px 6px)</option>
                <option value="dotted">Dotted (3px 4px)</option>
              </select>
            </label>

            {(o.object_type === 'shape' || o.object_type === 'image') && (
              <NumField
                label="Corner Radius"
                value={Number(prop.borderRadius ?? 0)}
                min={0}
                max={120}
                onChange={(n) => setProps({ borderRadius: n })}
              />
            )}
          </div>

          {/* Text-Specific Properties */}
          {o.object_type === 'text' && (
            <div className="mt-3 space-y-2 border-t border-ink-800 pt-2.5">
              <span className="block text-[11px] font-semibold text-mist-300">Typography</span>
              <textarea
                key={o.id}
                className="field-sm font-sans"
                rows={2}
                defaultValue={(prop.text as string) || ''}
                onBlur={(e) => setProps({ text: e.target.value })}
                aria-label="Text"
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-mist-400">Font Family</span>
                  <select
                    className="field-sm"
                    value={(prop.fontFamily as string) || 'Figtree, sans-serif'}
                    onChange={(e) => setProps({ fontFamily: e.target.value })}
                  >
                    <option value="Figtree, sans-serif">Figtree</option>
                    <option value="Inter, sans-serif">Inter</option>
                    <option value="Montserrat, sans-serif">Montserrat</option>
                    <option value="Cinzel, serif">Cinzel</option>
                    <option value="Playfair Display, serif">Playfair</option>
                    <option value="Orbitron, monospace">Orbitron</option>
                    <option value="JetBrains Mono, monospace">JetBrains Mono</option>
                    <option value="Impact, sans-serif">Impact</option>
                    <option value="Bebas Neue, sans-serif">Bebas Neue</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-mist-400">Weight</span>
                  <select
                    className="field-sm"
                    value={Number(prop.fontWeight || 700)}
                    onChange={(e) => setProps({ fontWeight: Number(e.target.value) })}
                  >
                    <option value={400}>400 (Regular)</option>
                    <option value={600}>600 (Semi-bold)</option>
                    <option value={700}>700 (Bold)</option>
                    <option value={800}>800 (Extra-bold)</option>
                    <option value={900}>900 (Black)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <NumField
                  label="Font size"
                  value={Number(prop.fontSize || 48)}
                  min={6}
                  max={300}
                  onChange={(n) => setProps({ fontSize: n })}
                />
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-mist-400">Align</span>
                  <select
                    className="field-sm capitalize"
                    value={(prop.align as string) || 'left'}
                    onChange={(e) => setProps({ align: e.target.value })}
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-mist-400">Case</span>
                  <select
                    className="field-sm"
                    value={(prop.textTransform as string) || 'none'}
                    onChange={(e) => setProps({ textTransform: e.target.value })}
                  >
                    <option value="none">Normal</option>
                    <option value="uppercase">UPPER</option>
                    <option value="lowercase">lower</option>
                    <option value="capitalize">Title</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <NumField
                  label="Letter spacing"
                  value={Number(prop.letterSpacing || 0)}
                  min={-10}
                  max={50}
                  onChange={(n) => setProps({ letterSpacing: n })}
                />
                <NumField
                  label="Line height"
                  value={Number(prop.lineHeight || 1.2)}
                  step={0.1}
                  min={0.5}
                  max={3}
                  onChange={(n) => setProps({ lineHeight: n })}
                />
              </div>
            </div>
          )}

          {/* Audio-Specific Properties */}
          {o.object_type === 'audio' && (
            <div className="mt-3 space-y-3 border-t border-ink-800 pt-2.5">
              <span className="block text-[11px] font-semibold text-pink-400">Audio Track Settings</span>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-mist-400">Volume ({Math.round(((prop.volume as number) ?? 1) * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={Number(prop.volume ?? 1)}
                  onChange={(e) => setProps({ volume: parseFloat(e.target.value) })}
                  className="h-1.5 w-32 cursor-pointer accent-pink-500"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-mist-400">Mute Audio</span>
                <button
                  type="button"
                  onClick={() => setProps({ muted: !prop.muted })}
                  className={cn(
                    'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                    prop.muted ? 'bg-bad/20 text-bad border border-bad/30' : 'bg-ink-800 text-mist-300 hover:bg-ink-700'
                  )}
                >
                  {prop.muted ? 'Muted' : 'Unmuted'}
                </button>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-mist-400">Loop Audio</span>
                <button
                  type="button"
                  onClick={() => setProps({ loop: !prop.loop })}
                  className={cn(
                    'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                    prop.loop ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30' : 'bg-ink-800 text-mist-300 hover:bg-ink-700'
                  )}
                >
                  {prop.loop ? 'Looping' : 'Once'}
                </button>
              </div>
            </div>
          )}
        </div>
      </Section>

      {/* 5. ADVANCED & HIERARCHY */}
      <Section title="Hierarchy & Layering">
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <NumField
              label="Z-Index Stack"
              value={o.z_index}
              onChange={(n) => s.patchObject(o.id, { zIndex: Math.round(n) })}
            />
            <label className="block">
              <span className="mb-0.5 block text-[11px] text-mist-400">Parent Link</span>
              <select
                className="field-sm"
                value={o.parent_object_id || ''}
                onChange={(e) => s.patchObject(o.id, { parentObjectId: e.target.value || null })}
              >
                <option value="">None (Root Canvas)</option>
                {parents.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name || x.object_type}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex gap-1">
            <button
              type="button"
              className="flex-1 rounded border border-ink-700 bg-ink-850 py-1 text-[11px] text-mist-300 hover:bg-ink-700 hover:text-white"
              onClick={() => s.reorder(o.id, 1)}
            >
              Bring Forward
            </button>
            <button
              type="button"
              className="flex-1 rounded border border-ink-700 bg-ink-850 py-1 text-[11px] text-mist-300 hover:bg-ink-700 hover:text-white"
              onClick={() => s.reorder(o.id, -1)}
            >
              Send Backward
            </button>
          </div>

          {hasParent && (
            <p className="text-[10px] text-mist-500">
              Parented to <span className="font-medium text-brand-300">{parents.find((p) => p.id === o.parent_object_id)?.name || 'Parent'}</span>. Transform inherits parent translation and rotation.
            </p>
          )}
        </div>
      </Section>
    </div>
  );
}
