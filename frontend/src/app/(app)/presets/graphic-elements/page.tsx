'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Sparkles, Search, Plus, Upload, Filter, Check, Copy, Trash2, Edit3, Play, 
  Layers, Tag, Info, Image as ImageIcon 
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Spinner, Modal } from '@/components/ui';
import { PresetCard } from '@/components/presets/PresetCard';
import { ApplyToProjectModal } from '@/components/presets/ApplyToProjectModal';
import type { DesignPresetItem, PresetCategoryItem } from '@/lib/types';

export default function GraphicElementsPage() {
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
  const [formCategory, setFormCategory] = useState('stickers');
  const [formDescription, setFormDescription] = useState('');
  const [formTags, setFormTags] = useState('sticker, vector');
  const [formSvgData, setFormSvgData] = useState('');
  const [formWidth, setFormWidth] = useState(160);
  const [formHeight, setFormHeight] = useState(160);
  const [saving, setSaving] = useState(false);

  // Fetch Categories
  const { data: categories = [] } = useQuery<PresetCategoryItem[]>({
    queryKey: ['presets', 'graphic-elements', 'categories'],
    queryFn: () => api.presets.graphicElements.categories(),
  });

  // Fetch Graphic Elements Presets
  const { data: response, isLoading } = useQuery({
    queryKey: ['presets', 'graphic-elements', 'list', selectedCategory, search, sort],
    queryFn: () =>
      api.presets.graphicElements.list({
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
      qc.invalidateQueries({ queryKey: ['presets', 'graphic-elements'] });
      toast.success('Graphic element duplicated as workspace preset');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to duplicate element'),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.presets.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'graphic-elements'] });
      toast.success('Graphic element deleted successfully');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete element'),
  });

  async function handleSaveGraphic(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim()) {
      toast.error('Element name is required');
      return;
    }
    if (!formSvgData.trim()) {
      toast.error('SVG graphic code is required');
      return;
    }

    setSaving(true);
    try {
      const tagsArray = formTags.split(',').map((t) => t.trim()).filter(Boolean);
      const config = {
        elementType: 'vector',
        svgData: formSvgData.trim(),
        defaultWidth: formWidth,
        defaultHeight: formHeight,
      };

      if (editingPreset) {
        await api.presets.update(editingPreset.id, {
          name: formName.trim(),
          description: formDescription,
          category: formCategory,
          tags: tagsArray,
          config,
        });
        toast.success(`Updated graphic "${formName}"`);
      } else {
        await api.presets.create({
          preset_type: 'graphic_element',
          name: formName.trim(),
          description: formDescription,
          category: formCategory,
          tags: tagsArray,
          config,
        });
        toast.success(`Created custom graphic "${formName}"`);
      }

      setCreateModalOpen(false);
      setEditingPreset(null);
      qc.invalidateQueries({ queryKey: ['presets', 'graphic-elements'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save graphic element');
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
    setFormTags((preset.tags || []).join(', '));
    setFormSvgData(cfg.svgData || '');
    setFormWidth(cfg.defaultWidth || 160);
    setFormHeight(cfg.defaultHeight || 160);
    setCreateModalOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-pink-600 to-rose-500 text-white shadow-lg shadow-pink-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
                Graphic Elements & Stickers
                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 font-normal">
                  Design System
                </span>
              </h1>
              <p className="text-xs text-mist-400 mt-0.5">
                Stickers, animated emojis, badges, social buttons, lower third graphics, and overlays for Studio Canvas.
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
              setFormSvgData('<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#EC4899"/></svg>');
              setCreateModalOpen(true);
            }}
            className="btn-primary py-2 px-4 text-xs inline-flex items-center gap-1.5 shadow-lg shadow-brand-500/20"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Graphic / Sticker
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
            All Elements ({response?.total || 0})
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
              {c.category} ({c.count})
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
              placeholder="Search stickers & graphics..."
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

      {/* Elements Gallery Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-mist-400 gap-3">
          <Spinner />
          <span className="text-xs">Loading graphic elements library...</span>
        </div>
      ) : presets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-800 bg-ink-900/30 p-12 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-mist-500 mb-2" />
          <h3 className="text-sm font-semibold text-mist-200">No graphic elements found</h3>
          <p className="text-xs text-mist-400 mt-1 max-w-sm mx-auto">
            Try adjusting your search query or upload a new SVG sticker or UI element.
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
                if (confirm(`Delete graphic element "${p.name}"?`)) {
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
        onSuccess={() => qc.invalidateQueries({ queryKey: ['presets', 'graphic-elements'] })}
      />

      {/* Create / Edit Custom Graphic Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false);
          setEditingPreset(null);
        }}
        title={editingPreset ? `Edit Graphic "${editingPreset.name}"` : 'Upload or Create Graphic Element'}
      >
        <form onSubmit={handleSaveGraphic} className="space-y-4 max-w-xl text-xs text-mist-200">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-mist-300 mb-1">Graphic Name *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. YouTube Subscribe Button"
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
                <option value="stickers">Stickers & Decals</option>
                <option value="badges">Badges & Seals</option>
                <option value="social">Social Media</option>
                <option value="overlays">Camera & HUD Overlays</option>
                <option value="ui_elements">UI Controls</option>
                <option value="icons">Vector Icons</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-mist-300 mb-1">Tags (Comma-separated)</label>
            <input
              type="text"
              value={formTags}
              onChange={(e) => setFormTags(e.target.value)}
              placeholder="e.g. fire, trending, hot, sticker"
              className="field w-full text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-mist-300 mb-1">
              SVG Graphic Code * (Sanitized to prevent script execution)
            </label>
            <textarea
              rows={4}
              required
              value={formSvgData}
              onChange={(e) => setFormSvgData(e.target.value)}
              placeholder="<svg viewBox='0 0 100 100'>...</svg>"
              className="field w-full font-mono text-[11px]"
            />
          </div>

          {/* Live Preview Box */}
          <div className="h-32 rounded-xl bg-ink-950 p-4 border border-ink-800 flex items-center justify-center">
            {formSvgData.trim() ? (
              <div
                className="max-h-full max-w-full [&>svg]:max-h-24 [&>svg]:w-auto drop-shadow-md"
                dangerouslySetInnerHTML={{ __html: formSvgData }}
              />
            ) : (
              <span className="text-mist-500 text-xs">Enter valid SVG code to see preview</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Default Width ({formWidth}px)</label>
              <input
                type="number"
                min="20"
                max="1200"
                value={formWidth}
                onChange={(e) => setFormWidth(Number(e.target.value))}
                className="field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Default Height ({formHeight}px)</label>
              <input
                type="number"
                min="20"
                max="1200"
                value={formHeight}
                onChange={(e) => setFormHeight(Number(e.target.value))}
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
              {editingPreset ? 'Update Graphic' : 'Save Graphic Element'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
