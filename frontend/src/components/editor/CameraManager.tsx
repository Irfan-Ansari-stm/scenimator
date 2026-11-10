'use client';

import { useMemo, useState } from 'react';
import {
  Camera,
  Film,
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
  Play
} from 'lucide-react';
import { toast } from 'sonner';
import { useEditor, valueAt } from '@/lib/editorStore';
import { useUI } from '@/lib/uiStore';
import { cn } from '@/lib/utils';
import type { Obj, Scene } from '@/lib/types';

const TRANSITIONS = [
  { value: 'cut', label: 'Cut (Instant)' },
  { value: 'fade', label: 'Fade to Black' },
  { value: 'dissolve', label: 'Cross Dissolve' },
  { value: 'wipe', label: 'Wipe' },
  { value: 'slide', label: 'Slide Left' },
];

const CAMERA_PRESETS = [
  {
    name: 'Wide Establishing',
    zoom: 0.8,
    rot: 0,
    desc: 'Full scene vista view',
  },
  {
    name: 'Medium Shot',
    zoom: 1.25,
    rot: 0,
    desc: 'Balanced character focus',
  },
  {
    name: 'Dramatic Close-Up',
    zoom: 2.0,
    rot: 0,
    desc: 'Intense facial framing',
  },
  {
    name: 'Dutch Angle',
    zoom: 1.4,
    rot: 14,
    desc: 'Stylized cinematic tilt',
  },
];

export function CameraManager() {
  const s = useEditor();
  const ui = useUI();
  const { project, scenes, sceneId, objects, tracks, kfs, time } = s;

  const currentScene = scenes.find((x) => x.id === sceneId) || scenes[0];
  const cameraObj = objects.find((o) => o.object_type === 'camera');

  // Active camera track values
  const camZoom = cameraObj
    ? Number(valueAt(cameraObj, tracks[cameraObj.id] || [], kfs, 'camera_zoom', time)) || 1
    : 1;
  const camX = cameraObj
    ? Number(valueAt(cameraObj, tracks[cameraObj.id] || [], kfs, 'position_x', time)) || 0
    : 0;
  const camY = cameraObj
    ? Number(valueAt(cameraObj, tracks[cameraObj.id] || [], kfs, 'position_y', time)) || 0
    : 0;
  const camRot = cameraObj
    ? Number(valueAt(cameraObj, tracks[cameraObj.id] || [], kfs, 'rotation_deg', time)) || 0
    : 0;

  // Ensure camera exists
  const handleEnsureCamera = async () => {
    if (cameraObj) {
      s.select(cameraObj.id);
      return;
    }
    const W = project?.canvas_width || 1920;
    const H = project?.canvas_height || 1080;
    const cam = await s.addObject({
      objectType: 'camera',
      name: 'Main Camera',
      positionX: 0,
      positionY: 0,
      width: W,
      height: H,
      properties: {
        cameraZoom: 1,
        safeZones: true,
      },
    });
    if (cam) {
      s.select(cam.id);
      ui.set({ cameraGuides: true });
      toast.success('Main Camera added to scene!');
    }
  };

  // Adjust camera zoom
  const handleZoomChange = async (z: number) => {
    if (!cameraObj) await handleEnsureCamera();
    const targetCam = cameraObj || s.objects.find((o) => o.object_type === 'camera');
    if (!targetCam) return;
    await s.setProp(targetCam.id, 'camera_zoom', z);
  };

  // Adjust camera position
  const handlePanChange = async (axis: 'x' | 'y', val: number) => {
    if (!cameraObj) await handleEnsureCamera();
    const targetCam = cameraObj || s.objects.find((o) => o.object_type === 'camera');
    if (!targetCam) return;
    await s.setProp(targetCam.id, axis === 'x' ? 'position_x' : 'position_y', val);
  };

  // Adjust camera rotation
  const handleRotChange = async (r: number) => {
    if (!cameraObj) await handleEnsureCamera();
    const targetCam = cameraObj || s.objects.find((o) => o.object_type === 'camera');
    if (!targetCam) return;
    await s.setProp(targetCam.id, 'rotation_deg', r);
  };

  // Keyframe all camera transforms at current time
  const handleKeyframeCamera = async () => {
    if (!cameraObj) await handleEnsureCamera();
    const targetCam = cameraObj || s.objects.find((o) => o.object_type === 'camera');
    if (!targetCam) return;

    await s.addKeyframeHere(targetCam.id, 'camera_zoom');
    await s.addKeyframeHere(targetCam.id, 'position_x');
    await s.addKeyframeHere(targetCam.id, 'position_y');
    await s.addKeyframeHere(targetCam.id, 'rotation_deg');
    toast.success(`Keyframed Camera at ${Math.round(time)}ms!`);
  };

  // Apply camera preset
  const handleApplyPreset = async (preset: typeof CAMERA_PRESETS[0]) => {
    if (!cameraObj) await handleEnsureCamera();
    const targetCam = cameraObj || s.objects.find((o) => o.object_type === 'camera');
    if (!targetCam) return;

    await s.setProp(targetCam.id, 'camera_zoom', preset.zoom);
    await s.setProp(targetCam.id, 'rotation_deg', preset.rot);
    await s.setProp(targetCam.id, 'position_x', 0);
    await s.setProp(targetCam.id, 'position_y', 0);
    toast.success(`Applied ${preset.name} camera shot`);
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 space-y-4 text-xs select-none">
      {/* Module Header */}
      <div className="flex items-center justify-between pb-2 border-b border-ink-700">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
            <Camera className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-semibold text-mist-100">Scene & Camera</h3>
            <p className="text-[10px] text-mist-400">Cinematics & Sequence Manager</p>
          </div>
        </div>
        <button
          onClick={() => ui.set({ cameraGuides: !ui.cameraGuides })}
          className={cn(
            'flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors',
            ui.cameraGuides ? 'bg-amber-500/20 text-amber-300' : 'bg-ink-800 text-mist-400 hover:text-white'
          )}
          title="Toggle Rule of Thirds and Safe Zone guides on canvas"
        >
          <Grid className="h-3 w-3" />
          {ui.cameraGuides ? 'Guides On' : 'Guides Off'}
        </button>
      </div>

      {/* Scene Manager Section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-medium text-mist-300 flex items-center gap-1.5">
            <Film className="h-3.5 w-3.5 text-brand-400" />
            Project Scenes ({scenes.length})
          </label>
          <button
            onClick={() => s.addScene()}
            className="flex items-center gap-1 text-[11px] font-medium text-brand-400 hover:text-brand-300 transition-colors"
          >
            <Plus className="h-3 w-3" />
            New Scene
          </button>
        </div>

        {/* Scene list */}
        <div className="space-y-1.5">
          {scenes.map((sc, idx) => {
            const isActive = sc.id === (sceneId || currentScene?.id);
            return (
              <div
                key={sc.id}
                className={cn(
                  'flex items-center justify-between rounded-lg p-2 border transition-all',
                  isActive
                    ? 'border-amber-500/80 bg-amber-500/10 text-white'
                    : 'border-ink-700 bg-ink-800/80 text-mist-300 hover:border-ink-600'
                )}
              >
                <button
                  onClick={() => s.loadScene(sc.id)}
                  className="flex items-center gap-2 text-left truncate flex-1"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-ink-700/80 text-[10px] font-mono">
                    {idx + 1}
                  </span>
                  <div className="truncate">
                    <div className="font-medium truncate">{sc.name || `Scene ${idx + 1}`}</div>
                    <div className="text-[10px] text-mist-400">
                      {(sc.duration_ms / 1000).toFixed(1)}s · {sc.transition_type || 'cut'}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 pl-2">
                  <button
                    onClick={() => s.duplicateScene(sc.id)}
                    className="p-1 rounded text-mist-400 hover:text-white hover:bg-ink-700"
                    title="Duplicate Scene"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  {scenes.length > 1 && (
                    <button
                      onClick={() => s.removeScene(sc.id)}
                      className="p-1 rounded text-mist-400 hover:text-bad hover:bg-ink-700"
                      title="Delete Scene"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Scene Settings */}
        {currentScene && (
          <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5 space-y-2">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-mist-400">
              Active Scene Properties
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-mist-400 block mb-0.5">Duration (sec)</label>
                <input
                  type="number"
                  min="1"
                  max="600"
                  step="0.5"
                  value={((currentScene.duration_ms || 10000) / 1000).toFixed(1)}
                  onChange={(e) => {
                    const sec = Math.max(0.5, +e.target.value || 1);
                    s.updateScene(currentScene.id, { durationMs: Math.round(sec * 1000) });
                  }}
                  className="field-sm w-full"
                />
              </div>

              <div>
                <label className="text-[10px] text-mist-400 block mb-0.5">Transition</label>
                <select
                  value={currentScene.transition_type || 'cut'}
                  onChange={(e) => s.updateScene(currentScene.id, { transitionType: e.target.value })}
                  className="field-sm w-full"
                >
                  {TRANSITIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[10px] text-mist-400 block mb-0.5">Background Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={currentScene.background_color || project?.background_color || '#ffffff'}
                  onChange={(e) => s.updateScene(currentScene.id, { backgroundColor: e.target.value })}
                  className="h-7 w-9 rounded cursor-pointer border border-ink-600 bg-transparent"
                />
                <input
                  type="text"
                  value={currentScene.background_color || project?.background_color || '#ffffff'}
                  onChange={(e) => s.updateScene(currentScene.id, { backgroundColor: e.target.value })}
                  className="field-sm flex-1 font-mono text-[11px]"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Cinematic Camera Controls */}
      <div className="space-y-3 pt-2 border-t border-ink-700">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-medium text-mist-300 flex items-center gap-1.5">
            <Camera className="h-3.5 w-3.5 text-amber-400" />
            Active Camera Actor
          </label>
          {!cameraObj ? (
            <button
              onClick={handleEnsureCamera}
              className="flex items-center gap-1 text-[11px] font-medium text-amber-400 hover:text-amber-300 transition-colors"
            >
              <Plus className="h-3 w-3" />
              Add Camera
            </button>
          ) : (
            <span className="text-[10px] text-amber-400/80 font-mono">Live Frustum</span>
          )}
        </div>

        {/* Camera HUD Sliders */}
        <div className="rounded-lg border border-ink-700 bg-ink-800/80 p-3 space-y-3">
          {/* Camera Zoom */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-mist-300 flex items-center gap-1">
                <ZoomIn className="h-3 w-3 text-amber-400" />
                Camera Zoom / Focal
              </span>
              <span className="font-mono text-amber-300">{camZoom.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="3"
              step="0.05"
              value={camZoom}
              onChange={(e) => handleZoomChange(+e.target.value)}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* Camera Pan X & Y */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-mist-400">
                <span>Pan X</span>
                <span className="font-mono">{Math.round(camX)}px</span>
              </div>
              <input
                type="range"
                min="-800"
                max="800"
                step="10"
                value={camX}
                onChange={(e) => handlePanChange('x', +e.target.value)}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-mist-400">
                <span>Pan Y</span>
                <span className="font-mono">{Math.round(camY)}px</span>
              </div>
              <input
                type="range"
                min="-600"
                max="600"
                step="10"
                value={camY}
                onChange={(e) => handlePanChange('y', +e.target.value)}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Camera Rotation / Roll */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-mist-300 flex items-center gap-1">
                <RotateCw className="h-3 w-3 text-amber-400" />
                Camera Roll / Tilt
              </span>
              <span className="font-mono text-amber-300">{Math.round(camRot)}°</span>
            </div>
            <input
              type="range"
              min="-45"
              max="45"
              step="1"
              value={camRot}
              onChange={(e) => handleRotChange(+e.target.value)}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* Keyframe Camera button */}
          <button
            onClick={handleKeyframeCamera}
            className="btn-ghost w-full border border-ink-600 !py-1 text-[11px] text-amber-300 hover:border-amber-500"
          >
            <Sparkles className="h-3 w-3 mr-1" />
            Keyframe Camera at Playhead ({Math.round(time)}ms)
          </button>
        </div>

        {/* Cinematic Shot Presets */}
        <div className="space-y-2">
          <label className="text-[11px] font-medium text-mist-300">Cinematic Framing Presets</label>
          <div className="grid grid-cols-2 gap-1.5">
            {CAMERA_PRESETS.map((cp) => (
              <button
                key={cp.name}
                onClick={() => handleApplyPreset(cp)}
                className="flex flex-col rounded-lg border border-ink-700 bg-ink-800/90 p-2 text-left hover:border-amber-500/60 hover:bg-ink-800 transition-all group"
              >
                <span className="font-medium text-mist-200 group-hover:text-amber-300 truncate">
                  {cp.name}
                </span>
                <span className="text-[9px] text-mist-500 truncate">{cp.desc}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
