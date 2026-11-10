'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { AiPreset, Project, CanvasObject } from '@/lib/types';
import {
  Sparkles,
  Search,
  Filter,
  Plus,
  Play,
  RotateCcw,
  Check,
  AlertCircle,
  Trash2,
  Layers,
  ArrowRight,
  TrendingUp,
  X,
  Sliders
} from 'lucide-react';

const CATEGORIES = [
  { id: 'all', label: 'All Categories' },
  { id: 'walk', label: '🚶 Walk' },
  { id: 'run', label: '🏃 Run' },
  { id: 'jump', label: '🦘 Jump' },
  { id: 'idle', label: '🫁 Idle' },
  { id: 'camera', label: '🎥 Camera' },
  { id: 'dance', label: '💃 Dance' },
  { id: 'fly', label: '🦅 Fly' },
];

export default function MotionPresetsPage() {
  const [presets, setPresets] = useState<AiPreset[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Apply Modal state
  const [applyModalPreset, setApplyModalPreset] = useState<AiPreset | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [canvasObjects, setCanvasObjects] = useState<CanvasObject[]>([]);
  const [selectedObjectId, setSelectedObjectId] = useState<string>('');
  const [loopMode, setLoopMode] = useState<string>('loop');
  const [applying, setApplying] = useState<boolean>(false);

  // Create Custom Preset Modal state
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [createName, setCreateName] = useState<string>('');
  const [createCategory, setCreateCategory] = useState<string>('walk');
  const [createDescription, setCreateDescription] = useState<string>('');
  const [createProperty, setCreateProperty] = useState<string>('position_x');
  const [createEasing, setCreateEasing] = useState<string>('ease_in_out');
  const [createDurationMs, setCreateDurationMs] = useState<number>(2500);
  const [createIntensity, setCreateIntensity] = useState<number>(75);
  const [createKeyframes, setCreateKeyframes] = useState<Array<{ timeMs: number; value: number }>>([
    { timeMs: 0, value: 0 },
    { timeMs: 1250, value: 250 },
    { timeMs: 2500, value: 500 }
  ]);
  const [creating, setCreating] = useState<boolean>(false);

  // Load presets
  const loadPresets = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.ai.listPresets({
        category: selectedCategory !== 'all' ? selectedCategory : undefined,
        search: search.trim() || undefined
      });
      setPresets(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load motion presets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPresets();
  }, [selectedCategory, search]);

  // Load projects for applying
  useEffect(() => {
    api.projects.list()
      .then((p) => {
        setProjects(p);
        if (p.length > 0) setSelectedProjectId(p[0].id);
      })
      .catch(() => {});
  }, []);

  // When project selected in apply modal, fetch canvas objects
  useEffect(() => {
    if (!selectedProjectId) {
      setCanvasObjects([]);
      return;
    }
    api.scenes.list(selectedProjectId)
      .then(async (scenes) => {
        if (!scenes || scenes.length === 0) {
          setCanvasObjects([]);
          setSelectedObjectId('');
          return;
        }
        const objs = await api.objects.list(scenes[0].id).catch(() => []);
        setCanvasObjects(objs || []);
        if (objs && objs.length > 0) setSelectedObjectId(objs[0].id);
        else setSelectedObjectId('');
      })
      .catch(() => setCanvasObjects([]));
  }, [selectedProjectId]);

  const handleApplyPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyModalPreset || !selectedProjectId || !selectedObjectId) {
      setError('Please select a project and target canvas layer.');
      return;
    }

    setApplying(true);
    setError(null);
    try {
      const res = await api.ai.applyPreset(applyModalPreset.id, {
        projectId: selectedProjectId,
        objectId: selectedObjectId,
        loopMode
      });
      setSuccessMsg(`Preset "${applyModalPreset.name}" applied successfully to target object! Generated track ID: ${res.trackId}`);
      setApplyModalPreset(null);
      loadPresets();
    } catch (err: any) {
      setError(err?.message || 'Failed to apply preset to project');
    } finally {
      setApplying(false);
    }
  };

  const handleDeletePreset = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete custom preset "${name}"?`)) return;
    try {
      await api.ai.deletePreset(id);
      setSuccessMsg(`Preset "${name}" deleted.`);
      loadPresets();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete preset');
    }
  };

  const handleCreatePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createName.trim()) {
      setError('Preset name is required.');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      await api.ai.createPreset({
        name: createName.trim(),
        category: createCategory,
        description: createDescription.trim(),
        property: createProperty,
        easing: createEasing,
        durationMs: createDurationMs,
        intensity: createIntensity,
        keyframesPayload: createKeyframes
      });
      setSuccessMsg(`Preset "${createName}" created successfully!`);
      setShowCreateModal(false);
      setCreateName('');
      setCreateDescription('');
      loadPresets();
    } catch (err: any) {
      setError(err?.message || 'Failed to create preset');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-purple-500 to-pink-600 flex items-center justify-center text-white shadow-md shadow-purple-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">AI Motion Presets</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Pre-trained kinematic curves, character walkcycles, physics leaps, and cinematic camera trajectories.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-500 shadow-md shadow-indigo-500/20 active:scale-95 transition-all"
        >
          <Plus className="h-4 w-4" />
          <span>Create Custom Preset</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-sm flex items-start gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
          <div className="flex-1">{error}</div>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-3">
          <Check className="h-5 w-5 shrink-0 text-emerald-600" />
          <div className="flex-1">{successMsg}</div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search motion presets..."
            className="w-full pl-9 pr-3.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>
      </div>

      {/* Presets Grid */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center space-y-3">
          <div className="h-8 w-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Loading kinematic motion presets...</p>
        </div>
      ) : presets.length === 0 ? (
        <div className="py-20 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8">
          <Sparkles className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">No presets found</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Try adjusting your search query or category filter, or create a new custom motion preset.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {presets.map((preset) => {
            const keyframes = Array.isArray(preset.keyframes_payload) ? preset.keyframes_payload : [];
            return (
              <div
                key={preset.id}
                className="group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="text-xs px-2 py-0.5 rounded-full font-medium capitalize bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {preset.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {preset.is_system ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/80">
                          PRO PRESET
                        </span>
                      ) : (
                        <button
                          onClick={() => handleDeletePreset(preset.id, preset.name)}
                          className="text-slate-400 hover:text-red-500 transition-colors p-1"
                          title="Delete custom preset"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="font-semibold text-slate-900 dark:text-white text-base group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                    {preset.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 min-h-[32px]">
                    {preset.description || 'Natural motion trajectory synthesis.'}
                  </p>

                  {/* Motion Trajectory Visual Mini-Wave */}
                  <div className="my-3.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                    <div className="flex justify-between items-center text-[10px] font-mono text-slate-400 mb-1.5">
                      <span>Property: <strong className="text-slate-700 dark:text-slate-200">{preset.property}</strong></span>
                      <span>{(preset.duration_ms / 1000).toFixed(1)}s • {preset.easing}</span>
                    </div>

                    {/* Keyframe step preview bar */}
                    <div className="flex items-center gap-1 h-3 bg-slate-200 dark:bg-slate-800 rounded-full px-1">
                      {keyframes.map((kf, i) => (
                        <div
                          key={i}
                          className="h-2 w-2 rounded-full bg-indigo-500"
                          style={{ marginLeft: i > 0 ? `${Math.min(80, (kf.timeMs / preset.duration_ms) * 100)}%` : '0%' }}
                          title={`Time: ${kf.timeMs}ms, Val: ${kf.value}`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Metadata tags */}
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span className="flex items-center gap-1">
                      <TrendingUp className="h-3 w-3 text-emerald-500" />
                      <span>{preset.usage_count || 0} applies</span>
                    </span>
                    <span>Intensity: {preset.intensity || 75}%</span>
                  </div>
                </div>

                {/* Apply Button */}
                <div className="pt-4 mt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => setApplyModalPreset(preset)}
                    className="w-full py-2 px-3 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 text-slate-700 dark:text-slate-300 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Apply to Studio Project</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Apply Preset to Project Object */}
      {applyModalPreset && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Apply Preset to Project</h3>
                <p className="text-xs text-slate-500">Inject preset keyframes directly into your studio animation timeline.</p>
              </div>
              <button
                onClick={() => setApplyModalPreset(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 text-xs text-indigo-900 dark:text-indigo-200">
              Selected Preset: <strong>{applyModalPreset.name}</strong> ({applyModalPreset.property}, {(applyModalPreset.duration_ms / 1000).toFixed(1)}s)
            </div>

            <form onSubmit={handleApplyPreset} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Target Project
                </label>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Target Canvas Object / Layer
                </label>
                <select
                  value={selectedObjectId}
                  onChange={(e) => setSelectedObjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {canvasObjects.length === 0 ? (
                    <option value="">No canvas layers in this project</option>
                  ) : (
                    canvasObjects.map((o) => (
                      <option key={o.id} value={o.id}>{o.name} ({o.object_type})</option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Looping Behavior
                </label>
                <select
                  value={loopMode}
                  onChange={(e) => setLoopMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="loop">Continuous Loop</option>
                  <option value="none">Play Once & Stop</option>
                  <option value="pingpong">Ping-Pong Reverse</option>
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyModalPreset(null)}
                  className="flex-1 py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={applying || !selectedObjectId}
                  className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-500 disabled:opacity-50"
                >
                  {applying ? 'Applying Keyframes...' : 'Confirm & Apply Track'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Custom Preset */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Custom Motion Preset</h3>
                <p className="text-xs text-slate-500">Save a reusable animation curve for characters, cameras, and props.</p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePreset} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">Preset Name</label>
                  <input
                    type="text"
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="e.g. Heroic Cape Flutter"
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">Category</label>
                  <select
                    value={createCategory}
                    onChange={(e) => setCreateCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="walk">Walk</option>
                    <option value="run">Run</option>
                    <option value="jump">Jump</option>
                    <option value="idle">Idle</option>
                    <option value="camera">Camera</option>
                    <option value="dance">Dance</option>
                    <option value="fly">Fly</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">Description</label>
                <textarea
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  rows={2}
                  placeholder="Kinematic parameters and motion characteristics..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">Target Property</label>
                  <select
                    value={createProperty}
                    onChange={(e) => setCreateProperty(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="position_x">Horizontal Position (X)</option>
                    <option value="position_y">Vertical Position (Y)</option>
                    <option value="rotation_deg">Rotation (Degrees)</option>
                    <option value="scale_x">Scale X</option>
                    <option value="scale_y">Scale Y</option>
                    <option value="camera_zoom">Camera Zoom</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">Easing Curve</label>
                  <select
                    value={createEasing}
                    onChange={(e) => setCreateEasing(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="ease_in_out">Ease In / Out</option>
                    <option value="bounce">Bounce</option>
                    <option value="linear">Linear</option>
                    <option value="elastic">Elastic</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">Duration (ms)</label>
                  <input
                    type="number"
                    value={createDurationMs}
                    onChange={(e) => setCreateDurationMs(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">Intensity (%)</label>
                  <input
                    type="number"
                    value={createIntensity}
                    onChange={(e) => setCreateIntensity(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-500 disabled:opacity-50"
                >
                  {creating ? 'Saving Preset...' : 'Save Motion Preset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
