'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Sliders, Search, Plus, Sparkles, Filter, Check, Copy, Trash2, Edit3, 
  Play, Film, ArrowRight, Layers, Eye, RefreshCw, Wand2 
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Spinner, Modal } from '@/components/ui';
import { PresetCard } from '@/components/presets/PresetCard';
import { ApplyToProjectModal } from '@/components/presets/ApplyToProjectModal';
import { BezierCurveEditor } from '@/components/presets/BezierCurveEditor';
import { SceneTransitionPreview } from '@/components/presets/SceneTransitionPreview';
import type { DesignPresetItem, PresetCategoryItem } from '@/lib/types';

export default function MotionEasingPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sort, setSort] = useState('popular');

  // Modals state
  const [applyPreset, setApplyPreset] = useState<DesignPresetItem | null>(null);
  const [inspectTransitionPreset, setInspectTransitionPreset] = useState<DesignPresetItem | null>(null);

  // Active bezier curve being edited in live editor
  const [activeCurve, setActiveCurve] = useState<[number, number, number, number]>([0.42, 0.0, 0.58, 1.0]);

  // Fetch Categories
  const { data: categories = [] } = useQuery<PresetCategoryItem[]>({
    queryKey: ['presets', 'motion-easing', 'categories'],
    queryFn: () => api.presets.motion.categories(),
  });

  // Fetch Motion Easing & Transitions Presets
  const { data: response, isLoading } = useQuery({
    queryKey: ['presets', 'motion-easing', 'list', selectedCategory, search, sort],
    queryFn: () =>
      api.presets.motion.list({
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

  // Save custom easing preset mutation
  const saveCustomEasing = async (name: string, curve: [number, number, number, number]) => {
    try {
      await api.presets.create({
        preset_type: 'motion_easing',
        name,
        category: 'custom',
        bezier_curve: curve,
        config: {
          easingType: 'custom',
          css: `cubic-bezier(${curve.join(', ')})`,
        },
      });
      toast.success(`Custom easing preset "${name}" saved!`);
      qc.invalidateQueries({ queryKey: ['presets', 'motion-easing'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save easing preset');
    }
  };

  // Duplicate mutation
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.presets.duplicate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'motion-easing'] });
      toast.success('Motion preset duplicated as workspace preset');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to duplicate preset'),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.presets.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'motion-easing'] });
      toast.success('Motion preset deleted successfully');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete preset'),
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-violet-600 to-purple-500 text-white shadow-lg shadow-violet-500/20">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
                Motion Easing & Transitions
                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 font-normal">
                  Design System
                </span>
              </h1>
              <p className="text-xs text-mist-400 mt-0.5">
                Cubic bezier interpolation curves, physics easing, and scene transitions for Timeline, Keyframes, and Scene Manager.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Bezier Curve Editor Studio */}
      <BezierCurveEditor
        initialCurve={activeCurve}
        onChange={(c) => setActiveCurve(c)}
        onSave={saveCustomEasing}
      />

      {/* Scene Transition Live Simulator if inspecting a transition */}
      {inspectTransitionPreset && (
        <div className="rounded-2xl border border-brand-500/30 bg-ink-950/80 p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Film className="h-5 w-5 text-brand-400" />
              <h3 className="text-sm font-semibold text-mist-100">
                Scene Transition Simulator: {inspectTransitionPreset.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setInspectTransitionPreset(null)}
              className="text-xs text-mist-400 hover:text-mist-200"
            >
              Close Simulator &times;
            </button>
          </div>

          <SceneTransitionPreview
            transitionType={inspectTransitionPreset.config?.transitionType || inspectTransitionPreset.slug}
            durationMs={inspectTransitionPreset.config?.durationMs || 600}
          />

          <div className="flex items-center justify-between text-xs pt-2 border-t border-ink-800">
            <span className="text-mist-400">
              Timing: {inspectTransitionPreset.config?.timing || 'ease_in_out'} &bull; Duration: {inspectTransitionPreset.config?.durationMs || 600}ms
            </span>
            <button
              type="button"
              onClick={() => setApplyPreset(inspectTransitionPreset)}
              className="btn-primary py-1.5 px-3.5 text-xs inline-flex items-center gap-1.5"
            >
              <Play className="h-3.5 w-3.5" />
              Apply to Scene Manager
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
              placeholder="Search motion & transitions..."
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

      {/* Motion & Transitions Gallery Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-mist-400 gap-3">
          <Spinner />
          <span className="text-xs">Loading motion easing and transition catalog...</span>
        </div>
      ) : presets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-800 bg-ink-900/30 p-12 text-center">
          <Sliders className="mx-auto h-8 w-8 text-mist-500 mb-2" />
          <h3 className="text-sm font-semibold text-mist-200">No motion presets found</h3>
          <p className="text-xs text-mist-400 mt-1 max-w-sm mx-auto">
            Try adjusting your search criteria or save a new cubic bezier curve from the interactive editor above.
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
              onPreview={(p) => {
                if (p.category === 'transitions') {
                  setInspectTransitionPreset(p);
                } else if (p.bezier_curve && p.bezier_curve.length === 4) {
                  setActiveCurve([p.bezier_curve[0], p.bezier_curve[1], p.bezier_curve[2], p.bezier_curve[3]]);
                  window.scrollTo({ top: 120, behavior: 'smooth' });
                  toast.success(`Loaded "${p.name}" into Interactive Bezier Editor`);
                }
              }}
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
        onSuccess={() => qc.invalidateQueries({ queryKey: ['presets', 'motion-easing'] })}
      />
    </div>
  );
}
