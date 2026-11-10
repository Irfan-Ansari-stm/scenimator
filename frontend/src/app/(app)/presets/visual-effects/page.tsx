'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Palette, Search, Plus, Sparkles, Filter, Check, Copy, Trash2, Edit3, 
  Play, Cpu, Sliders, Eye, RefreshCw, Terminal, AlertCircle 
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Spinner, Modal } from '@/components/ui';
import { PresetCard } from '@/components/presets/PresetCard';
import { ApplyToProjectModal } from '@/components/presets/ApplyToProjectModal';
import { ShaderPreviewCanvas } from '@/components/presets/ShaderPreviewCanvas';
import type { DesignPresetItem, PresetCategoryItem, ShaderDefinition } from '@/lib/types';

export default function VisualEffectsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sort, setSort] = useState('popular');

  // Modals state
  const [applyPreset, setApplyPreset] = useState<DesignPresetItem | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [inspectShaderPreset, setInspectShaderPreset] = useState<DesignPresetItem | null>(null);
  const [editingPreset, setEditingPreset] = useState<DesignPresetItem | null>(null);

  // Form state
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('blur');
  const [formDescription, setFormDescription] = useState('');
  const [formEffectType, setFormEffectType] = useState('filter');
  const [formCssFilter, setFormCssFilter] = useState('blur(12px)');
  const [isGpuShader, setIsGpuShader] = useState(false);
  const [formFragmentShader, setFormFragmentShader] = useState(`precision mediump float;
uniform sampler2D u_image;
uniform float u_time;
varying vec2 v_uv;
void main() {
  vec4 color = texture2D(u_image, v_uv);
  gl_FragColor = color;
}`);
  const [saving, setSaving] = useState(false);
  const [shaderValidationErrors, setShaderValidationErrors] = useState<string[]>([]);

  // Fetch Categories
  const { data: categories = [] } = useQuery<PresetCategoryItem[]>({
    queryKey: ['presets', 'visual-effects', 'categories'],
    queryFn: () => api.presets.visualEffects.categories(),
  });

  // Fetch Visual Effect Presets
  const { data: response, isLoading } = useQuery({
    queryKey: ['presets', 'visual-effects', 'list', selectedCategory, search, sort],
    queryFn: () =>
      api.presets.visualEffects.list({
        category: selectedCategory !== 'all' ? selectedCategory : undefined,
        search: search.trim() || undefined,
        sort,
        limit: 50,
      }),
  });

  const presets = response?.items || [];

  // Fetch user favorites
  const { data: userFavorites = [] } = useQuery({
    queryKey: ['presets', 'user-favorites'],
    queryFn: () => api.presets.userFavorites(),
  });

  const favoriteIds = useMemo(() => {
    return new Set(userFavorites.map((f) => f.preset_id));
  }, [userFavorites]);

  // Duplicate mutation
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.presets.duplicate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'visual-effects'] });
      toast.success('Visual effect duplicated as workspace preset');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to duplicate effect'),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.presets.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'visual-effects'] });
      toast.success('Visual effect deleted successfully');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete effect'),
  });

  async function handleValidateShader() {
    setShaderValidationErrors([]);
    try {
      const res = await api.presets.visualEffects.validateShader({
        fragmentShader: formFragmentShader,
        uniforms: { u_time: { type: 'float', default: 0.0 } },
      });
      if (res.valid) {
        toast.success('GLSL Shader syntax validated successfully!');
      } else {
        setShaderValidationErrors(res.errors);
        toast.error('Shader validation failed. Check syntax.');
      }
    } catch (err: any) {
      toast.error(err.message || 'Validation request failed');
    }
  }

  async function handleSaveEffect(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim()) {
      toast.error('Effect name is required');
      return;
    }

    setSaving(true);
    try {
      const config = {
        effectType: formEffectType,
        cssFilter: formCssFilter,
      };

      let shaderDefinition = null;
      if (isGpuShader) {
        shaderDefinition = {
          shaderType: 'fragment' as const,
          fragmentShader: formFragmentShader,
          uniforms: {
            u_time: { type: 'float' as const, default: 0.0 },
          },
        };
      }

      if (editingPreset) {
        await api.presets.update(editingPreset.id, {
          name: formName.trim(),
          description: formDescription,
          category: formCategory,
          config,
          shader_definition: shaderDefinition,
        });
        toast.success(`Updated effect "${formName}"`);
      } else {
        await api.presets.create({
          preset_type: 'visual_effect',
          name: formName.trim(),
          description: formDescription,
          category: formCategory,
          config,
          shader_definition: shaderDefinition,
        });
        toast.success(`Created custom effect "${formName}"`);
      }

      setCreateModalOpen(false);
      setEditingPreset(null);
      qc.invalidateQueries({ queryKey: ['presets', 'visual-effects'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save visual effect');
    } finally {
      setSaving(false);
    }
  }

  function openEditModal(preset: DesignPresetItem) {
    const cfg = preset.config || {};
    setEditingPreset(preset);
    setFormName(preset.name);
    setFormCategory(preset.category);
    setFormDescription(preset.description || '');
    setFormEffectType(cfg.effectType || 'filter');
    setFormCssFilter(cfg.cssFilter || '');
    if (preset.shader_definition) {
      setIsGpuShader(true);
      setFormFragmentShader(preset.shader_definition.fragmentShader || '');
    } else {
      setIsGpuShader(false);
    }
    setCreateModalOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-500 text-white shadow-lg shadow-cyan-500/20">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
                Visual Effects & Shaders
                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 font-normal">
                  Design System
                </span>
              </h1>
              <p className="text-xs text-mist-400 mt-0.5">
                Real-time post-processing filters, Hollywood color grading, and GPU-compiled WebGL shaders for Studio Canvas.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setEditingPreset(null);
              setFormName('');
              setFormDescription('');
              setFormCssFilter('contrast(1.2) saturate(1.3)');
              setIsGpuShader(false);
              setCreateModalOpen(true);
            }}
            className="btn-primary py-2 px-4 text-xs inline-flex items-center gap-1.5 shadow-lg shadow-brand-500/20"
          >
            <Plus className="h-3.5 w-3.5" />
            New Effect Preset
          </button>
        </div>
      </div>

      {/* Featured Shader Hero Showcase if inspecting a shader */}
      {inspectShaderPreset && (
        <div className="rounded-2xl border border-brand-500/30 bg-ink-950/80 p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-5 w-5 text-brand-400" />
              <h3 className="text-sm font-semibold text-mist-100">
                GPU WebGL Shader Lab: {inspectShaderPreset.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setInspectShaderPreset(null)}
              className="text-xs text-mist-400 hover:text-mist-200"
            >
              Close Inspector &times;
            </button>
          </div>

          <ShaderPreviewCanvas
            shaderDefinition={inspectShaderPreset.shader_definition}
            cssFilterFallback={inspectShaderPreset.config?.cssFilter}
            width={480}
            height={240}
          />

          <div className="flex items-center justify-between text-xs pt-2 border-t border-ink-800">
            <div className="text-mist-400 font-mono text-[11px]">
              Uniforms: {Object.keys(inspectShaderPreset.shader_definition?.uniforms || {}).join(', ') || 'u_time, u_resolution'}
            </div>
            <button
              type="button"
              onClick={() => setApplyPreset(inspectShaderPreset)}
              className="btn-primary py-1.5 px-3.5 text-xs inline-flex items-center gap-1.5"
            >
              <Play className="h-3.5 w-3.5" />
              Apply Shader to Canvas
            </button>
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-ink-900/60 p-3 rounded-2xl border border-ink-800">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              selectedCategory === 'all'
                ? 'bg-brand-500 text-white font-semibold shadow'
                : 'bg-ink-850 text-mist-400 hover:text-mist-200 border border-ink-800'
            }`}
          >
            All Effects ({response?.total || 0})
          </button>
          {categories.map((c) => (
            <button
              key={c.category}
              type="button"
              onClick={() => setSelectedCategory(c.category)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition ${
                selectedCategory === c.category
                  ? 'bg-brand-500 text-white font-semibold shadow'
                  : 'bg-ink-850 text-mist-400 hover:text-mist-200 border border-ink-800'
              }`}
            >
              {c.category.replace('_', ' ')} ({c.count})
            </button>
          ))}
        </div>

        {/* Search & Sort Controls */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-mist-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search visual effects & shaders..."
              className="field text-xs pl-8 pr-3 py-1.5 w-48 sm:w-64"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="field text-xs py-1.5 px-2.5"
          >
            <option value="popular">Most Popular</option>
            <option value="recent">Recently Added</option>
            <option value="name">Alphabetical</option>
          </select>
        </div>
      </div>

      {/* Effects Gallery Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-mist-400 gap-3">
          <Spinner />
          <span className="text-xs">Loading visual effects and shader catalog...</span>
        </div>
      ) : presets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-800 bg-ink-900/30 p-12 text-center">
          <Palette className="mx-auto h-8 w-8 text-mist-500 mb-2" />
          <h3 className="text-sm font-semibold text-mist-200">No visual effects found</h3>
          <p className="text-xs text-mist-400 mt-1 max-w-sm mx-auto">
            Try adjusting your search filters or compile a new custom WebGL shader.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {presets.map((preset) => (
            <PresetCard
              key={preset.id}
              preset={preset}
              isFavorited={favoriteIds.has(preset.id)}
              onApply={(p) => setApplyPreset(p)}
              onPreview={(p) => setInspectShaderPreset(p)}
              onEdit={(p) => openEditModal(p)}
              onDelete={(p) => {
                if (confirm(`Delete visual effect "${p.name}"?`)) {
                  deleteMutation.mutate(p.id);
                }
              }}
              onDuplicate={(p) => duplicateMutation.mutate(p.id)}
            />
          ))}
        </div>
      )}

      {/* Universal Apply to Project Modal */}
      <ApplyToProjectModal
        preset={applyPreset}
        open={Boolean(applyPreset)}
        onClose={() => setApplyPreset(null)}
        onSuccess={() => qc.invalidateQueries({ queryKey: ['presets', 'visual-effects'] })}
      />

      {/* Create / Edit Custom Visual Effect Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false);
          setEditingPreset(null);
        }}
        title={editingPreset ? `Edit Effect "${editingPreset.name}"` : 'Create Custom Visual Effect & Shader'}
      >
        <form onSubmit={handleSaveEffect} className="space-y-4 max-w-xl text-xs text-mist-200">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-mist-300 mb-1">Effect Name *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Cyberpunk Glitch"
                className="field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-mist-300 mb-1">Category</label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                className="field w-full text-xs"
              >
                <option value="blur">Blur & Gaussian</option>
                <option value="glow">Radiant Glow</option>
                <option value="color_grade">Color Grade & LUT</option>
                <option value="stylize">Stylize & Pixelate</option>
                <option value="distortion">Distortion & Wave</option>
                <option value="shader">WebGL GLSL Shader</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-mist-300 mb-1">CSS Filter Value</label>
            <input
              type="text"
              value={formCssFilter}
              onChange={(e) => setFormCssFilter(e.target.value)}
              placeholder="e.g. saturate(1.4) contrast(1.2) hue-rotate(-10deg)"
              className="field w-full text-xs font-mono"
            />
          </div>

          {/* Toggle GPU Shader */}
          <div className="p-3 rounded-lg bg-ink-850 border border-ink-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-brand-400" />
                <span className="font-semibold text-mist-200">WebGL GPU Shader Mode</span>
              </div>
              <input
                type="checkbox"
                checked={isGpuShader}
                onChange={(e) => setIsGpuShader(e.target.checked)}
                className="h-4 w-4 accent-brand-500 rounded cursor-pointer"
              />
            </div>

            {isGpuShader && (
              <div className="space-y-2 pt-2 border-t border-ink-800">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-mist-300">
                    GLSL Fragment Shader Code
                  </label>
                  <button
                    type="button"
                    onClick={handleValidateShader}
                    className="text-[11px] text-brand-400 hover:text-brand-300 font-semibold inline-flex items-center gap-1"
                  >
                    <Terminal className="h-3 w-3" /> Validate Syntax
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={formFragmentShader}
                  onChange={(e) => setFormFragmentShader(e.target.value)}
                  className="field w-full font-mono text-[11px] text-mist-200"
                />

                {shaderValidationErrors.length > 0 && (
                  <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px] space-y-1">
                    <div className="font-semibold flex items-center gap-1">
                      <AlertCircle className="h-3.5 w-3.5" /> Validation Errors:
                    </div>
                    {shaderValidationErrors.map((err, i) => (
                      <div key={i}>&bull; {err}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-ink-800">
            <button
              type="button"
              onClick={() => {
                setCreateModalOpen(false);
                setEditingPreset(null);
              }}
              className="btn-ghost py-2 px-4 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary py-2 px-5 text-xs inline-flex items-center gap-1.5"
            >
              {saving ? <Spinner /> : <Check className="h-3.5 w-3.5" />}
              {editingPreset ? 'Update Effect' : 'Save Effect Preset'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
