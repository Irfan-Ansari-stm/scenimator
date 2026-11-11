'use client';

import { useState, useMemo } from 'react';
import {
  Film,
  Camera,
  Plus,
  Trash2,
  Copy,
  Clock,
  Sparkles,
  Move,
  ZoomIn,
  RotateCw,
  Eye,
  Sliders,
  Grid,
  Check,
  ChevronRight,
  Play,
  ArrowRight,
  Layers,
  Palette
} from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useEditor } from '@/lib/editorStore';
import { SceneView } from '@/components/editor/SceneView';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Obj, Scene } from '@/lib/types';

const TRANSITION_TYPES = [
  { value: 'none', label: 'Cut (Instant)' },
  { value: 'fade', label: 'Fade to Black' },
  { value: 'crossfade', label: 'Cross Dissolve' },
  { value: 'slide', label: 'Slide Left' },
  { value: 'zoom', label: 'Zoom Transition' },
  { value: 'wipe', label: 'Wipe' },
];

const CAMERA_PRESETS = [
  { name: 'Establishing Wide', zoom: 0.8, rot: 0, x: 0, y: 0, desc: 'Full vista landscape' },
  { name: 'Standard Medium', zoom: 1.2, rot: 0, x: 0, y: 0, desc: 'Focus on actors' },
  { name: 'Dramatic Close-Up', zoom: 2.2, rot: 0, x: 0, y: 0, desc: 'Intense emotion & expression' },
  { name: 'Stylized Dutch Tilt', zoom: 1.4, rot: 15, x: 0, y: 0, desc: 'Action & tension angle' },
  { name: 'Bird’s Eye View', zoom: 0.9, rot: 0, x: 0, y: -120, desc: 'Top-down framing' },
];

export function StudioSceneCameraView() {
  const s = useEditor();
  const qc = useQueryClient();
  const { scenes, sceneId, project, objects } = s;

  const currentScene = scenes.find((sc) => sc.id === sceneId) || scenes[0] || null;

  // Virtual Camera State
  const [camZoom, setCamZoom] = useState(1.0);
  const [camRot, setCamRot] = useState(0);
  const [camPanX, setCamPanX] = useState(0);
  const [camPanY, setCamPanY] = useState(0);
  const [safeArea, setSafeArea] = useState(true);
  const [ruleOfThirds, setRuleOfThirds] = useState(true);

  // Add Scene Mutation
  const addSceneMutation = useMutation({
    mutationFn: async () => {
      if (!project) throw new Error('No project loaded');
      return api.studio.createScene(project.id, {
        name: `Scene ${scenes.length + 1}`,
        durationMs: 8000,
        transitionType: 'crossfade',
        transitionDurationMs: 600,
        backgroundColor: '#0F172A',
      });
    },
    onSuccess: (newScene) => {
      s.addScene();
      toast.success(`Created ${newScene.name}`);
    },
  });

  // Duplicate Scene Mutation
  const duplicateSceneMutation = useMutation({
    mutationFn: async (id: string) => {
      return s.duplicateScene(id);
    },
  });

  // Update Scene Settings
  const updateCurrentScene = async (patch: Partial<Scene>) => {
    if (!currentScene) return;
    await s.updateScene(currentScene.id, patch);
    toast.success('Scene settings updated');
  };

  // Animate Camera to Keyframes on Timeline
  const keyframeCamera = async () => {
    // Find or create a camera object in active scene
    let camObj: Obj | null | undefined = objects.find((o) => o.object_type === 'camera');
    if (!camObj && sceneId) {
      camObj = await s.addObject({
        objectType: 'camera',
        name: 'Virtual Director Camera',
        positionX: camPanX,
        positionY: camPanY,
        width: 100,
        height: 100,
        rotationDeg: camRot,
        properties: { zoom: camZoom },
      });
    }

    if (camObj) {
      await s.patchObject(camObj.id, {
        positionX: camPanX,
        positionY: camPanY,
        rotationDeg: camRot,
        properties: { zoom: camZoom },
      });
      await s.addKeyframeHere(camObj.id, 'position_x');
      await s.addKeyframeHere(camObj.id, 'rotation_deg');
      toast.success(`Keyframed Camera at ${s.time}ms (Zoom: ${camZoom}x, Rot: ${camRot}°)`);
    }
  };

  // Scale for live preview canvas
  const scale = project
    ? Math.max(0.12, Math.min(650 / project.canvas_width, 420 / project.canvas_height))
    : 0.35;

  return (
    <div className="flex h-full w-full select-none bg-ink-950 overflow-hidden">
      {/* 1. LEFT PANEL: SCENE SEQUENCE MANAGER */}
      <aside className="w-80 shrink-0 border-r border-ink-800 bg-ink-900/95 flex flex-col p-4 space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between border-b border-ink-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-brand-300">
            <Film className="h-4 w-4 text-brand-400" />
            <span>Scene Sequence</span>
          </div>
          <button
            onClick={() => addSceneMutation.mutate()}
            disabled={addSceneMutation.isPending}
            className="btn-xs btn-primary gap-1"
          >
            <Plus className="h-3 w-3" />
            New Scene
          </button>
        </div>

        {/* Scene Cards List */}
        <div className="space-y-2">
          {scenes.map((sc, idx) => {
            const isCurrent = sc.id === currentScene?.id;
            return (
              <div
                key={sc.id}
                onClick={() => s.loadScene(sc.id)}
                className={cn(
                  'p-3 rounded-xl border transition cursor-pointer flex flex-col gap-2',
                  isCurrent
                    ? 'bg-brand-500/15 border-brand-500/50 shadow-md'
                    : 'bg-ink-850/60 border-ink-800 hover:bg-ink-800 text-mist-300'
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded bg-ink-800 flex items-center justify-center font-mono text-[10px] text-mist-300 font-bold">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-xs text-mist-100 truncate">{sc.name}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateSceneMutation.mutate(sc.id);
                      }}
                      className="p-1 rounded hover:bg-ink-700 text-mist-400 hover:text-mist-100"
                      title="Duplicate Scene"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    {scenes.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          s.removeScene(sc.id);
                        }}
                        className="p-1 rounded hover:bg-rose-500/20 text-mist-400 hover:text-rose-400"
                        title="Delete Scene"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-mist-400 border-t border-ink-800/60 pt-2 font-mono">
                  <span>{(sc.duration_ms / 1000).toFixed(1)}s</span>
                  <span className="capitalize bg-ink-800/80 px-1.5 py-0.5 rounded text-[10px]">
                    {sc.transition_type || 'None'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Scene Settings */}
        {currentScene && (
          <div className="pt-4 border-t border-ink-800 space-y-3">
            <span className="text-[11px] font-semibold text-mist-400 uppercase tracking-wider block">
              Active Scene Properties
            </span>

            <div>
              <label className="text-[11px] text-mist-400 mb-1 block">Scene Title</label>
              <input
                className="field text-xs py-1.5"
                value={currentScene.name}
                onChange={(e) => s.updateScene(currentScene.id, { name: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-mist-400 mb-1 block">Duration (sec)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  className="field text-xs py-1.5"
                  value={Math.round(currentScene.duration_ms / 1000)}
                  onChange={(e) =>
                    s.updateScene(currentScene.id, { durationMs: Number(e.target.value) * 1000 })
                  }
                />
              </div>

              <div>
                <label className="text-[11px] text-mist-400 mb-1 block">Transition</label>
                <select
                  className="field text-xs py-1.5 capitalize"
                  value={currentScene.transition_type || 'none'}
                  onChange={(e) =>
                    s.updateScene(currentScene.id, { transitionType: e.target.value })
                  }
                >
                  {TRANSITION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* 2. CENTER: VIRTUAL CAMERA LIVE VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0 bg-ink-950 overflow-hidden">
        {/* Camera Toolbar */}
        <div className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-ink-800 bg-ink-900/80 text-xs">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-brand-300 font-semibold">
              <Camera className="h-4 w-4 text-brand-400" />
              <span>Cinematic Camera View</span>
            </div>
            <span className="text-mist-500">•</span>
            <span className="text-mist-400 font-mono text-[11px]">
              Zoom: {camZoom.toFixed(2)}x | Tilt: {camRot}° | Pan: ({camPanX}, {camPanY})
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSafeArea((v) => !v)}
              className={cn('btn-xs', safeArea ? 'btn-primary' : 'btn-subtle')}
              title="Toggle Safe Area Guides (Action & Title Safe)"
            >
              Safe Areas
            </button>
            <button
              onClick={() => setRuleOfThirds((v) => !v)}
              className={cn('btn-xs', ruleOfThirds ? 'btn-primary' : 'btn-subtle')}
              title="Toggle Rule of Thirds Cinematic Grid"
            >
              Rule of Thirds
            </button>
            <button
              onClick={keyframeCamera}
              className="btn-xs btn-primary gap-1 ml-2"
            >
              <Sparkles className="h-3 w-3" />
              Keyframe Camera
            </button>
          </div>
        </div>

        {/* Interactive Camera Viewport */}
        <div className="flex-1 flex items-center justify-center p-8 overflow-hidden relative">
          {project && (
            <div
              className="relative shadow-2xl rounded-xl border border-ink-700 bg-ink-900 overflow-hidden transition-transform duration-100"
              style={{
                transform: `scale(${camZoom}) rotate(${camRot}deg) translate(${camPanX}px, ${camPanY}px)`,
              }}
            >
              <SceneView interactive scale={scale} assetMap={{}} />

              {/* Overlays: Safe Area & Rule of Thirds */}
              {safeArea && (
                <div className="absolute inset-0 pointer-events-none border border-amber-500/30 m-6 rounded border-dashed">
                  <span className="absolute top-1 left-2 text-[9px] font-mono text-amber-400/60 uppercase">
                    Title Safe (80%)
                  </span>
                </div>
              )}
              {ruleOfThirds && (
                <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                  <div className="border-r border-b border-cyan-500/20" />
                  <div className="border-r border-b border-cyan-500/20" />
                  <div className="border-b border-cyan-500/20" />
                  <div className="border-r border-b border-cyan-500/20" />
                  <div className="border-r border-b border-cyan-500/20" />
                  <div className="border-b border-cyan-500/20" />
                  <div className="border-r border-cyan-500/20" />
                  <div className="border-r border-cyan-500/20" />
                  <div />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. RIGHT PANEL: CAMERA CONTROLS & CINEMATIC PRESETS */}
      <aside className="w-80 shrink-0 border-l border-ink-800 bg-ink-900/95 flex flex-col p-4 space-y-6 overflow-y-auto">
        <div className="border-b border-ink-800 pb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-mist-300 flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5 text-brand-400" />
            Camera Controls
          </h3>
        </div>

        {/* Sliders */}
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-mist-400">Zoom / Focal Length</span>
              <span className="font-mono text-brand-300 font-bold">{camZoom.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3.0}
              step={0.05}
              value={camZoom}
              onChange={(e) => setCamZoom(Number(e.target.value))}
              className="w-full h-1.5 bg-ink-800 rounded-lg appearance-none cursor-pointer accent-brand-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-mist-400">Camera Tilt (Roll)</span>
              <span className="font-mono text-brand-300 font-bold">{camRot}°</span>
            </div>
            <input
              type="range"
              min={-45}
              max={45}
              value={camRot}
              onChange={(e) => setCamRot(Number(e.target.value))}
              className="w-full h-1.5 bg-ink-800 rounded-lg appearance-none cursor-pointer accent-brand-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-mist-400">Pan X</span>
              <span className="font-mono text-brand-300 font-bold">{camPanX}px</span>
            </div>
            <input
              type="range"
              min={-400}
              max={400}
              value={camPanX}
              onChange={(e) => setCamPanX(Number(e.target.value))}
              className="w-full h-1.5 bg-ink-800 rounded-lg appearance-none cursor-pointer accent-brand-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-mist-400">Pan Y</span>
              <span className="font-mono text-brand-300 font-bold">{camPanY}px</span>
            </div>
            <input
              type="range"
              min={-400}
              max={400}
              value={camPanY}
              onChange={(e) => setCamPanY(Number(e.target.value))}
              className="w-full h-1.5 bg-ink-800 rounded-lg appearance-none cursor-pointer accent-brand-500"
            />
          </div>

          <button
            onClick={() => {
              setCamZoom(1);
              setCamRot(0);
              setCamPanX(0);
              setCamPanY(0);
            }}
            className="btn-xs btn-subtle w-full text-center"
          >
            Reset Camera to Default
          </button>
        </div>

        {/* Cinematic Shot Presets */}
        <div className="pt-4 border-t border-ink-800 space-y-2">
          <span className="text-[11px] font-semibold text-mist-400 uppercase tracking-wider block">
            Cinematic Shot Presets
          </span>
          <div className="space-y-1.5">
            {CAMERA_PRESETS.map((p) => (
              <button
                key={p.name}
                onClick={() => {
                  setCamZoom(p.zoom);
                  setCamRot(p.rot);
                  setCamPanX(p.x);
                  setCamPanY(p.y);
                }}
                className="w-full p-2.5 rounded-lg border border-ink-700 bg-ink-800/80 hover:border-brand-500/50 hover:bg-ink-750 text-left transition flex items-center justify-between group"
              >
                <div>
                  <span className="block text-xs font-semibold text-mist-100 group-hover:text-brand-300">
                    {p.name}
                  </span>
                  <span className="block text-[10px] text-mist-500">{p.desc}</span>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-mist-500 group-hover:text-brand-400 transition" />
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
