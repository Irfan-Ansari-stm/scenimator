'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Type, Search, Plus, Sparkles, Filter, RefreshCw, Sliders, Play, Layers, 
  Eye, Heart, Copy, Trash2, ArrowRight, Check, Upload, BookOpen 
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Spinner, Modal, Field } from '@/components/ui';
import { PresetCard } from '@/components/presets/PresetCard';
import { ApplyToProjectModal } from '@/components/presets/ApplyToProjectModal';
import { FontManagerModal } from '@/components/presets/FontManagerModal';
import type { DesignPresetItem, PresetCategoryItem } from '@/lib/types';

export default function TypographyPresetsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sort, setSort] = useState('popular');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Modals state
  const [applyPreset, setApplyPreset] = useState<DesignPresetItem | null>(null);
  const [fontModalOpen, setFontModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [previewPreset, setPreviewPreset] = useState<DesignPresetItem | null>(null);
  const [editingPreset, setEditingPreset] = useState<DesignPresetItem | null>(null);

  // Form State for Create / Edit
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState('headings');
  const [formText, setFormText] = useState('Creative Headline');
  const [formFontFamily, setFormFontFamily] = useState('Inter, sans-serif');
  const [formFontSize, setFormFontSize] = useState(54);
  const [formFontWeight, setFormFontWeight] = useState(800);
  const [formTextColor, setFormTextColor] = useState('#FFFFFF');
  const [formTextAlign, setFormTextAlign] = useState('center');
  const [formLetterSpacing, setFormLetterSpacing] = useState(0);
  const [formLineHeight, setFormLineHeight] = useState(1.2);
  const [formAnimation, setFormAnimation] = useState('bounce');
  const [saving, setSaving] = useState(false);

  // Fetch Categories
  const { data: categories = [] } = useQuery<PresetCategoryItem[]>({
    queryKey: ['presets', 'typography', 'categories'],
    queryFn: () => api.presets.typography.categories(),
  });

  // Fetch Typography Presets
  const { data: response, isLoading, refetch } = useQuery({
    queryKey: ['presets', 'typography', 'list', selectedCategory, search, sort],
    queryFn: () =>
      api.presets.typography.list({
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
      qc.invalidateQueries({ queryKey: ['presets', 'typography'] });
      toast.success('Preset duplicated as custom workspace preset');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to duplicate preset'),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.presets.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'typography'] });
      toast.success('Preset deleted successfully');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete preset'),
  });

  async function handleSavePreset(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim()) {
      toast.error('Preset name is required');
      return;
    }

    setSaving(true);
    try {
      const config = {
        textContent: formText,
        fontFamily: formFontFamily,
        fontSize: formFontSize,
        fontWeight: formFontWeight,
        textColor: formTextColor,
        textAlign: formTextAlign,
        letterSpacing: formLetterSpacing,
        lineHeight: formLineHeight,
        animationPreset: formAnimation,
      };

      if (editingPreset) {
        await api.presets.update(editingPreset.id, {
          name: formName.trim(),
          description: formDescription,
          category: formCategory,
          config,
        });
        toast.success(`Updated preset "${formName}"`);
      } else {
        await api.presets.create({
          preset_type: 'typography',
          name: formName.trim(),
          description: formDescription,
          category: formCategory,
          config,
        });
        toast.success(`Created custom typography preset "${formName}"`);
      }

      setCreateModalOpen(false);
      setEditingPreset(null);
      qc.invalidateQueries({ queryKey: ['presets', 'typography'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save preset');
    } finally {
      setSaving(false);
    }
  }

  function openEditModal(preset: DesignPresetItem) {
    const cfg = preset.config || {};
    setEditingPreset(preset);
    setFormName(preset.name);
    setFormDescription(preset.description || '');
    setFormCategory(preset.category);
    setFormText(cfg.textContent || preset.name);
    setFormFontFamily(cfg.fontFamily || 'Inter, sans-serif');
    setFormFontSize(cfg.fontSize || 48);
    setFormFontWeight(cfg.fontWeight || 700);
    setFormTextColor(cfg.textColor || '#FFFFFF');
    setFormTextAlign(cfg.textAlign || 'center');
    setFormLetterSpacing(cfg.letterSpacing || 0);
    setFormLineHeight(cfg.lineHeight || 1.2);
    setFormAnimation(cfg.animationPreset || 'none');
    setCreateModalOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 text-white shadow-lg shadow-brand-500/20">
              <Type className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
                Typography & Text Presets
                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 font-normal">
                  Design System
                </span>
              </h1>
              <p className="text-xs text-mist-400 mt-0.5">
                Professional typography hierarchy, kinetic animated titles, and font asset management for Studio Canvas.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setFontModalOpen(true)}
            className="btn-secondary py-2 px-3.5 text-xs inline-flex items-center gap-1.5"
          >
            <BookOpen className="h-3.5 w-3.5 text-brand-400" />
            Manage Fonts
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingPreset(null);
              setFormName('');
              setFormDescription('');
              setFormText('Creative Title');
              setCreateModalOpen(true);
            }}
            className="btn-primary py-2 px-4 text-xs inline-flex items-center gap-1.5 shadow-lg shadow-brand-500/20"
          >
            <Plus className="h-4 w-4" />
            New Text Preset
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
            All Presets ({response?.total || 0})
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
              placeholder="Search typography..."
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

      {/* Preset Gallery Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-mist-400 gap-3">
          <Spinner />
          <span className="text-xs">Loading typography library...</span>
        </div>
      ) : presets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-800 bg-ink-900/30 p-12 text-center">
          <Type className="mx-auto h-8 w-8 text-mist-500 mb-2" />
          <h3 className="text-sm font-semibold text-mist-200">No typography presets found</h3>
          <p className="text-xs text-mist-400 mt-1 max-w-sm mx-auto">
            Try adjusting your search query or category filters, or create a new custom typography style.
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
              onPreview={(p) => setPreviewPreset(p)}
              onEdit={(p) => openEditModal(p)}
              onDelete={(p) => {
                if (confirm(`Delete preset "${p.name}"?`)) {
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
        onSuccess={() => qc.invalidateQueries({ queryKey: ['presets', 'typography'] })}
      />

      {/* Font Assets Management Modal */}
      <FontManagerModal
        open={fontModalOpen}
        onClose={() => setFontModalOpen(false)}
        onSelectFont={(family) => {
          setFormFontFamily(family);
          toast.success(`Font family set to ${family}`);
        }}
      />

      {/* Create / Edit Custom Preset Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false);
          setEditingPreset(null);
        }}
        title={editingPreset ? `Edit "${editingPreset.name}"` : 'Create Custom Typography Preset'}
      >
        <form onSubmit={handleSavePreset} className="space-y-4 max-w-xl text-xs text-mist-200">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-mist-300 mb-1">Preset Name *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Neon Cyber Headline"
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
                <option value="headings">Headings</option>
                <option value="body">Body Text</option>
                <option value="animated">Animated Titles</option>
                <option value="social">Social Media</option>
                <option value="broadcast">Broadcast / Lower Thirds</option>
                <option value="editorial">Editorial</option>
                <option value="terminal">Code Terminal</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-mist-300 mb-1">Default Sample Text</label>
            <input
              type="text"
              required
              value={formText}
              onChange={(e) => setFormText(e.target.value)}
              className="field w-full text-xs"
            />
          </div>

          {/* Live Stylizer Preview */}
          <div className="rounded-xl bg-ink-950 p-4 border border-ink-800 text-center overflow-hidden">
            <span
              style={{
                fontFamily: formFontFamily,
                fontSize: `${Math.min(32, formFontSize * 0.5)}px`,
                fontWeight: formFontWeight,
                color: formTextColor,
                textAlign: formTextAlign as any,
                letterSpacing: `${formLetterSpacing}px`,
                lineHeight: formLineHeight,
              }}
              className="block truncate max-w-full"
            >
              {formText}
            </span>
          </div>

          {/* Typography Controls */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Font Family</label>
              <input
                type="text"
                value={formFontFamily}
                onChange={(e) => setFormFontFamily(e.target.value)}
                className="field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Font Size ({formFontSize}px)</label>
              <input
                type="number"
                min="12"
                max="200"
                value={formFontSize}
                onChange={(e) => setFormFontSize(Number(e.target.value))}
                className="field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Weight ({formFontWeight})</label>
              <select
                value={formFontWeight}
                onChange={(e) => setFormFontWeight(Number(e.target.value))}
                className="field w-full text-xs"
              >
                <option value={300}>300 - Light</option>
                <option value={400}>400 - Regular</option>
                <option value={600}>600 - Semi-Bold</option>
                <option value={700}>700 - Bold</option>
                <option value={900}>900 - Extra Bold</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Text Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={formTextColor}
                  onChange={(e) => setFormTextColor(e.target.value)}
                  className="h-7 w-8 rounded border-0 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={formTextColor}
                  onChange={(e) => setFormTextColor(e.target.value)}
                  className="field flex-1 text-xs py-1"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Alignment</label>
              <select
                value={formTextAlign}
                onChange={(e) => setFormTextAlign(e.target.value)}
                className="field w-full text-xs"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-mist-400 mb-1">Animation Preset</label>
              <select
                value={formAnimation}
                onChange={(e) => setFormAnimation(e.target.value)}
                className="field w-full text-xs"
              >
                <option value="none">None</option>
                <option value="fade_in">Fade In</option>
                <option value="slide_in">Slide In</option>
                <option value="bounce">Bounce Scale</option>
                <option value="typewriter">Typewriter</option>
              </select>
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
              {editingPreset ? 'Update Preset' : 'Save Custom Preset'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
