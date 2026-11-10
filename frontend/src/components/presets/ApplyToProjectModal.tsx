'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { 
  Check, Film, Layers, Sparkles, ExternalLink, ArrowRight, Play, Wand2 
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, Spinner, Field } from '../ui';
import type { DesignPresetItem, Project, Scene, Obj } from '@/lib/types';

interface Props {
  preset: DesignPresetItem | null;
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function ApplyToProjectModal({ preset, open, onClose, onSuccess }: Props) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedSceneId, setSelectedSceneId] = useState<string>('');
  const [targetMode, setTargetMode] = useState<'new_object' | 'existing_object' | 'scene_transition' | 'scene_effect'>('new_object');
  const [selectedObjectId, setSelectedObjectId] = useState<string>('');
  const [applying, setApplying] = useState(false);
  const [appliedProject, setAppliedProject] = useState<Project | null>(null);

  // Fetch all projects
  const { data: projects = [], isLoading: loadingProjects } = useQuery<Project[]>({
    queryKey: ['projects', 'list-for-presets'],
    queryFn: () => api.projects.list(),
    enabled: open,
  });

  // Auto-select first project
  useEffect(() => {
    if (projects.length > 0 && !selectedProjectId) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  // Fetch scenes when project selected
  const { data: scenes = [], isLoading: loadingScenes } = useQuery<Scene[]>({
    queryKey: ['scenes', selectedProjectId],
    queryFn: () => (selectedProjectId ? api.scenes.list(selectedProjectId) : Promise.resolve([])),
    enabled: Boolean(selectedProjectId),
  });

  // Auto-select first scene
  useEffect(() => {
    if (scenes.length > 0) {
      setSelectedSceneId(scenes[0].id);
    } else {
      setSelectedSceneId('');
    }
  }, [scenes]);

  // Fetch objects when scene selected
  const { data: objects = [], isLoading: loadingObjects } = useQuery<Obj[]>({
    queryKey: ['objects', selectedSceneId],
    queryFn: () => (selectedSceneId ? api.objects.list(selectedSceneId) : Promise.resolve([])),
    enabled: Boolean(selectedSceneId),
  });

  // Auto-select first object if any
  useEffect(() => {
    if (objects.length > 0) {
      setSelectedObjectId(objects[0].id);
    } else {
      setSelectedObjectId('');
    }
  }, [objects]);

  // Set default target mode based on preset type
  useEffect(() => {
    if (preset) {
      if (preset.category === 'transitions') {
        setTargetMode('scene_transition');
      } else if (preset.preset_type === 'visual_effect') {
        setTargetMode('existing_object');
      } else {
        setTargetMode('new_object');
      }
      setAppliedProject(null);
    }
  }, [preset]);

  if (!preset) return null;

  async function handleApply() {
    if (!selectedProjectId) {
      toast.error('Please select an active project.');
      return;
    }

    setApplying(true);
    try {
      const payload: any = {
        projectId: selectedProjectId,
        sceneId: selectedSceneId || undefined,
      };

      if (targetMode === 'existing_object') {
        if (!selectedObjectId) {
          toast.error('Please select an object on the canvas.');
          setApplying(false);
          return;
        }
        payload.objectId = selectedObjectId;
      }

      await api.presets.apply(preset!.id, payload);

      const proj = projects.find((p) => p.id === selectedProjectId) || null;
      setAppliedProject(proj);
      toast.success(`Applied "${preset!.name}" to project successfully!`);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Failed to apply preset to project');
    } finally {
      setApplying(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Apply "${preset.name}" to Animation Studio`}
    >
      <div className="space-y-5 text-sm text-mist-200">
        {appliedProject ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
              <Check className="h-6 w-6" />
            </div>
            <div>
              <h4 className="font-semibold text-emerald-200 text-base">Preset Successfully Applied!</h4>
              <p className="text-xs text-mist-400 mt-1">
                "{preset.name}" has been injected into <strong className="text-mist-200">{appliedProject.name}</strong>.
              </p>
            </div>
            <div className="pt-2 flex items-center justify-center gap-3">
              <Link
                href={`/dashboard?studio=canvas&project=${appliedProject.id}`}
                className="btn-primary py-2 px-4 text-xs inline-flex items-center gap-1.5"
              >
                <Play className="h-3.5 w-3.5" />
                Open Studio Canvas
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost py-2 px-4 text-xs"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Preset Information Pill */}
            <div className="flex items-center gap-3 p-3 rounded-lg bg-ink-850 border border-ink-800">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-500/20 text-brand-300 font-bold uppercase text-xs">
                {preset.preset_type.slice(0, 3)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-mist-100 truncate">{preset.name}</div>
                <div className="text-xs text-mist-400 truncate capitalize">{preset.category} &bull; v{preset.version} &bull; {preset.usage_count} uses</div>
              </div>
            </div>

            {/* Target Project Selection */}
            <div>
              <label className="block text-xs font-medium text-mist-300 mb-1.5">
                Target Animation Project
              </label>
              {loadingProjects ? (
                <div className="flex items-center gap-2 text-xs text-mist-500 py-2"><Spinner /> Loading projects...</div>
              ) : projects.length === 0 ? (
                <div className="p-3 rounded bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                  No active projects found. Create a project in Project Management first.
                </div>
              ) : (
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="field w-full text-xs"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.canvas_width || 1920}x{p.canvas_height || 1080} @ {p.frame_rate || 30}fps)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Scene Selection */}
            {selectedProjectId && (
              <div>
                <label className="block text-xs font-medium text-mist-300 mb-1.5">
                  Target Scene
                </label>
                {loadingScenes ? (
                  <div className="flex items-center gap-2 text-xs text-mist-500 py-2"><Spinner /> Loading scenes...</div>
                ) : scenes.length === 0 ? (
                  <div className="text-xs text-mist-400">No scenes in this project.</div>
                ) : (
                  <select
                    value={selectedSceneId}
                    onChange={(e) => setSelectedSceneId(e.target.value)}
                    className="field w-full text-xs"
                  >
                    {scenes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({Math.round((s.duration_ms || 3000) / 1000)}s)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Application Mode Selection */}
            {preset.category === 'transitions' ? (
              <div className="rounded-lg bg-ink-850 p-3 border border-ink-800 text-xs space-y-1">
                <span className="font-semibold text-brand-300">Scene Transition Mode</span>
                <p className="text-mist-400">
                  This transition will configure the outgoing and incoming transition timings for the selected scene in the timeline.
                </p>
              </div>
            ) : preset.preset_type === 'visual_effect' ? (
              <div className="space-y-2">
                <label className="block text-xs font-medium text-mist-300">Application Target</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setTargetMode('existing_object')}
                    className={`p-2.5 rounded-lg border text-left transition ${
                      targetMode === 'existing_object'
                        ? 'border-brand-500 bg-brand-500/10 text-brand-200'
                        : 'border-ink-800 bg-ink-850 text-mist-400 hover:text-mist-200'
                    }`}
                  >
                    <div className="font-semibold">Object Effect</div>
                    <div className="text-[11px] text-mist-500">Apply to a canvas layer</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode('scene_effect')}
                    className={`p-2.5 rounded-lg border text-left transition ${
                      targetMode === 'scene_effect'
                        ? 'border-brand-500 bg-brand-500/10 text-brand-200'
                        : 'border-ink-800 bg-ink-850 text-mist-400 hover:text-mist-200'
                    }`}
                  >
                    <div className="font-semibold">Scene Grade</div>
                    <div className="text-[11px] text-mist-500">Apply to entire scene</div>
                  </button>
                </div>

                {targetMode === 'existing_object' && (
                  <div className="mt-2">
                    <label className="block text-xs font-medium text-mist-400 mb-1">Select Canvas Object</label>
                    {loadingObjects ? (
                      <Spinner />
                    ) : objects.length === 0 ? (
                      <div className="text-xs text-amber-300">No objects in this scene. Add an object or select scene effect.</div>
                    ) : (
                      <select
                        value={selectedObjectId}
                        onChange={(e) => setSelectedObjectId(e.target.value)}
                        className="field w-full text-xs"
                      >
                        {objects.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({o.object_type})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-medium text-mist-300">Canvas Placement</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setTargetMode('new_object')}
                    className={`p-2.5 rounded-lg border text-left transition ${
                      targetMode === 'new_object'
                        ? 'border-brand-500 bg-brand-500/10 text-brand-200'
                        : 'border-ink-800 bg-ink-850 text-mist-400 hover:text-mist-200'
                    }`}
                  >
                    <div className="font-semibold">Add as New Object</div>
                    <div className="text-[11px] text-mist-500">Creates a new layer</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode('existing_object')}
                    className={`p-2.5 rounded-lg border text-left transition ${
                      targetMode === 'existing_object'
                        ? 'border-brand-500 bg-brand-500/10 text-brand-200'
                        : 'border-ink-800 bg-ink-850 text-mist-400 hover:text-mist-200'
                    }`}
                  >
                    <div className="font-semibold">Apply to Existing</div>
                    <div className="text-[11px] text-mist-500">Replaces selected styling</div>
                  </button>
                </div>

                {targetMode === 'existing_object' && (
                  <div className="mt-2">
                    <label className="block text-xs font-medium text-mist-400 mb-1">Select Canvas Object</label>
                    {loadingObjects ? (
                      <Spinner />
                    ) : objects.length === 0 ? (
                      <div className="text-xs text-amber-300">No objects in this scene. Switch to "Add as New Object".</div>
                    ) : (
                      <select
                        value={selectedObjectId}
                        onChange={(e) => setSelectedObjectId(e.target.value)}
                        className="field w-full text-xs"
                      >
                        {objects.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({o.object_type})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost py-2 px-4 text-xs"
                disabled={applying}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={applying || projects.length === 0}
                className="btn-primary py-2 px-5 text-xs inline-flex items-center gap-1.5"
              >
                {applying ? <Spinner /> : <Sparkles className="h-3.5 w-3.5" />}
                Apply to Canvas
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
