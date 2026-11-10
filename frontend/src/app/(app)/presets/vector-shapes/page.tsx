'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Shapes, Search, Plus, Sparkles, Upload, Filter, Check, Copy, Trash2, Edit3, Play, Eye
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Spinner, Modal } from '@/components/ui';
import { PresetCard } from '@/components/presets/PresetCard';
import { ApplyToProjectModal } from '@/components/presets/ApplyToProjectModal';
import type { DesignPresetItem, PresetCategoryItem } from '@/lib/types';

export default function VectorShapesLibraryPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sort, setSort] = useState('popular');

  // Modals state
  const [applyPreset, setApplyPreset] = useState<DesignPresetItem | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<DesignPresetItem | null>(null);

  // Form state
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('basic');
  const [formDescription, setFormDescription] = useState('');
  const [formShapeType, setFormShapeType] = useState('rect');
  const [formPathData, setFormPathData] = useState('M 20 20 L 180 20 L 180 180 L 20 180 Z');
  const [formViewBox, setFormViewBox] = useState('0 0 200 200');
  const [formFillColor, setFormFillColor] = useState('#6366F1');
  const [formStrokeColor, setFormStrokeColor] = useState('#818CF8');
  const [formStrokeWidth, setFormStrokeWidth] = useState(2);
  const [formBorderRadius, setFormBorderRadius] = useState(16);
  const [formOpacity, setFormOpacity] = useState(1.0);
  const [svgInputMode, setSvgInputMode] = useState<'svg_code' | 'path_data'>('path_data');
  const [rawSvgCode, setRawSvgCode] = useState('');
  const [saving, setSaving] = useState(false);

  // Fetch Categories
  const { data: categories = [] } = useQuery<PresetCategoryItem[]>({
    queryKey: ['presets', 'vector-shapes', 'categories'],
    queryFn: () => api.presets.vectorShapes.categories(),
  });

  // Fetch Vector Shape Presets
  const { data: response, isLoading } = useQuery({
    queryKey: ['presets', 'vector-shapes', 'list', selectedCategory, search, sort],
    queryFn: () =>
      api.presets.vectorShapes.list({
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
      qc.invalidateQueries({ queryKey: ['presets', 'vector-shapes'] });
      toast.success('Vector shape duplicated as workspace preset');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to duplicate shape'),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.presets.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'vector-shapes'] });
      toast.success('Vector shape deleted successfully');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete shape'),
  });

  async function handleSaveShape(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim()) {
      toast.error('Shape name is required');
      return;
    }

    setSaving(true);
    try {
      const config: any = {
        shapeType: formShapeType,
        pathData: formPathData,
        viewBox: formViewBox,
        fillColor: formFillColor,
        strokeColor: formStrokeColor,
        strokeWidth: formStrokeWidth,
        borderRadius: formBorderRadius,
        opacity: formOpacity,
      };

      if (svgInputMode === 'svg_code' && rawSvgCode.trim()) {
        config.svgData = rawSvgCode.trim();
      }

      if (editingPreset) {
        await api.presets.update(editingPreset.id, {
          name: formName.trim(),
          description: formDescription,
          category: formCategory,
          config,
        });
        toast.success(`Updated vector shape "${formName}"`);
      } else {
        await api.presets.create({
          preset_type: 'vector_shape',
          name: formName.trim(),
          description: formDescription,
          category: formCategory,
          config,
        });
        toast.success(`Created custom vector shape "${formName}"`);
      }

      setCreateModalOpen(false);
      setEditingPreset(null);
      qc.invalidateQueries({ queryKey: ['presets', 'vector-shapes'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save vector shape');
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
    setFormShapeType(cfg.shapeType || 'rect');
    setFormPathData(cfg.pathData || 'M 20 20 L 180 20 L 180 180 L 20 180 Z');
    setFormViewBox(cfg.viewBox || '0 0 200 200');
    setFormFillColor(cfg.fillColor || '#6366F1');
    setFormStrokeColor(cfg.strokeColor || '#818CF8');
    setFormStrokeWidth(cfg.strokeWidth || 2);
    setFormBorderRadius(cfg.borderRadius || 0);
    setFormOpacity(cfg.opacity ?? 1.0);
    if (cfg.svgData) {
      setSvgInputMode('svg_code');
      setRawSvgCode(cfg.svgData);
    } else {
      setSvgInputMode('path_data');
    }
    setCreateModalOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-sky-500 text-white shadow-lg shadow-indigo-500/20">
              <Shapes className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
                Vector Shapes Library
                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 font-normal">
                  Design System
                </span>
              </h1>
              <p className="text-xs text-mist-400 mt-0.5">
                Scalable vector shapes, geometric polygons, badges, arrows, and sanitized custom SVG geometry for Studio Canvas.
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
              setSvgInputMode('svg_code');
              setRawSvgCode('');
              setCreateModalOpen(true);
            }}
            className="btn-primary py-2 px-4 text-xs inline-flex items-center gap-1.5 shadow-lg shadow-brand-500/20"
          >
            <Upload className="h-3.5 w-3.5" />
            Import / Create Shape
          </button>
        </div>
      </div>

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
            All Shapes ({response?.total || 0})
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
              placeholder="Search vector shapes..."
              className="field text-xs pl-8 pr-3 py-1.5 w-48 sm:w-60"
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

      {/* Shapes Gallery Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-mist-400 gap-3">
          <Spinner />
          <span className="text-xs">Loading vector shapes library...</span>
        </div>
      ) : presets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-800 bg-ink-900/30 p-12 text-center">
          <Shapes className="mx-auto h-8 w-8 text-mist-500 mb-2" />
          <h3 className="text-sm font-semibold text-mist-200">No vector shapes found</h3>
          <p className="text-xs text-mist-400 mt-1 max-w-sm mx-auto">
            Try adjusting your search criteria or import a custom SVG vector file.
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
              onEdit={(p) => openEditModal(p)}
              onDelete={(p) => {
                if (confirm(`Delete vector shape "${p.name}"?`)) {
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
        onSuccess={() => qc.invalidateQueries({ queryKey: ['presets', 'vector-shapes'] })}
      />

      {/* Create / Edit Custom Vector Shape Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false);
          setEditingPreset(null);
        }}
        title={editingPreset ? `Edit Shape "${editingPreset.name}"` : 'Import or Create Vector Shape'}
      >
        <form onSubmit={handleSaveShape} className="space-y-4 max-w-xl text-xs text-mist-200">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-mist-300 mb-1">Shape Name *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Hexagon Shield"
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
                <option value="basic">Basic Shapes</option>
                <option value="geometric">Geometric Shapes</option>
                <option value="arrows">Arrows & Pointers</option>
                <option value="stars_badges">Stars & Badges</option>
                <option value="speech_bubbles">Speech Bubbles</option>
                <option value="flowchart">Flowchart Shapes</option>
                <option value="decorative">Decorative Shapes</option>
              </select>
            </div>
          </div>

          {/* Mode Switch: Path Data vs Raw SVG */}
          <div className="flex items-center gap-2 border-b border-ink-800 pb-2">
            <button
              type="button"
              onClick={() => setSvgInputMode('path_data')}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                svgInputMode === 'path_data'
                  ? 'bg-brand-500 text-white'
                  : 'bg-ink-850 text-mist-400 hover:text-mist-200'
              }`}
            >
              Path Data (d=...)
            </button>
            <button
              type="button"
              onClick={() => setSvgInputMode('svg_code')}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                svgInputMode === 'svg_code'
                  ? 'bg-brand-500 text-white'
                  : 'bg-ink-850 text-mist-400 hover:text-mist-200'
              }`}
            >
              Paste Sanitized SVG
            </button>
          </div>

          {svgInputMode === 'svg_code' ? (
            <div>
              <label className="block text-xs font-medium text-mist-300 mb-1">
                Raw SVG Code (Scripts automatically sanitized & stripped)
              </label>
              <textarea
                rows={4}
                value={rawSvgCode}
                onChange={(e) => setRawSvgCode(e.target.value)}
                placeholder="<svg viewBox='0 0 100 100'><path ... /></svg>"
                className="field w-full font-mono text-[11px]"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-mist-400 mb-1">SVG Path String (d)</label>
                <input
                  type="text"
                  required
                  value={formPathData}
                  onChange={(e) => setFormPathData(e.target.value)}
                  className="field w-full text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-mist-400 mb-1">ViewBox</label>
                <input
                  type="text"
                  value={formViewBox}
                  onChange={(e) => setFormViewBox(e.target.value)}
                  className="field w-full text-xs font-mono"
                />
              </div>
            </div>
          )}

          {/* Live Preview Box */}
          <div className="h-32 rounded-xl bg-ink-950 p-3 border border-ink-800 flex items-center justify-center">
            {svgInputMode === 'svg_code' && rawSvgCode.trim() ? (
              <div
                className="max-h-full max-w-full [&>svg]:max-h-24 [&>svg]:w-auto"
                dangerouslySetInnerHTML={{ __html: rawSvgCode }}
              />
            ) : (
              <svg viewBox={formViewBox} className="w-20 h-20">
                <path
                  d={formPathData}
                  fill={formFillColor}
                  stroke={formStrokeColor}
                  strokeWidth={formStrokeWidth}
                  opacity={formOpacity}
                />
              </svg>
            )}
          </div>

          {/* Color & Stroke Controls */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Fill Color</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={formFillColor}
                  onChange={(e) => setFormFillColor(e.target.value)}
                  className="h-7 w-8 rounded border-0 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={formFillColor}
                  onChange={(e) => setFormFillColor(e.target.value)}
                  className="field flex-1 text-xs py-1"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Stroke Color</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={formStrokeColor}
                  onChange={(e) => setFormStrokeColor(e.target.value)}
                  className="h-7 w-8 rounded border-0 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={formStrokeColor}
                  onChange={(e) => setFormStrokeColor(e.target.value)}
                  className="field flex-1 text-xs py-1"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Stroke Width ({formStrokeWidth}px)</label>
              <input
                type="number"
                min="0"
                max="20"
                value={formStrokeWidth}
                onChange={(e) => setFormStrokeWidth(Number(e.target.value))}
                className="field w-full text-xs"
              />
            </div>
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
              {editingPreset ? 'Update Shape' : 'Save Vector Shape'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
