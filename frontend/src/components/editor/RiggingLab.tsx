'use client';

import { useMemo, useState } from 'react';
import {
  UserCheck,
  RotateCw,
  Plus,
  Play,
  Layers,
  Sparkles,
  ChevronRight,
  Move,
  Lock,
  Unlock,
  Key,
  Shield,
  Activity,
  Maximize2
} from 'lucide-react';
import { toast } from 'sonner';
import { useEditor, valueAt } from '@/lib/editorStore';
import { useUI } from '@/lib/uiStore';
import { cn } from '@/lib/utils';
import type { Obj } from '@/lib/types';

// Preset poses with FK (Forward Kinematics) bone joint angles in degrees
export const POSE_PRESETS = [
  {
    id: 't-pose',
    name: 'T-Pose (Rest)',
    icon: '🧍',
    angles: {
      Head: 0,
      Torso: 0,
      'Left Upper Arm': -90,
      'Left Forearm': 0,
      'Right Upper Arm': 90,
      'Right Forearm': 0,
      'Left Thigh': 0,
      'Left Shin': 0,
      'Right Thigh': 0,
      'Right Shin': 0,
    },
  },
  {
    id: 'idle',
    name: 'Idle Stance',
    icon: '🧘',
    angles: {
      Head: -3,
      Torso: 2,
      'Left Upper Arm': -15,
      'Left Forearm': -20,
      'Right Upper Arm': 15,
      'Right Forearm': 20,
      'Left Thigh': -6,
      'Left Shin': 8,
      'Right Thigh': 6,
      'Right Shin': -4,
    },
  },
  {
    id: 'walk-a',
    name: 'Walk - Stride A',
    icon: '🚶',
    angles: {
      Head: -2,
      Torso: 4,
      'Left Upper Arm': 35,
      'Left Forearm': 25,
      'Right Upper Arm': -40,
      'Right Forearm': 15,
      'Left Thigh': -35,
      'Left Shin': 10,
      'Right Thigh': 40,
      'Right Shin': 25,
    },
  },
  {
    id: 'walk-b',
    name: 'Walk - Stride B',
    icon: '🚶',
    angles: {
      Head: -2,
      Torso: 4,
      'Left Upper Arm': -40,
      'Left Forearm': 15,
      'Right Upper Arm': 35,
      'Right Forearm': 25,
      'Left Thigh': 40,
      'Left Shin': 25,
      'Right Thigh': -35,
      'Right Shin': 10,
    },
  },
  {
    id: 'run',
    name: 'Athletic Sprint',
    icon: '🏃',
    angles: {
      Head: -8,
      Torso: 14,
      'Left Upper Arm': 65,
      'Left Forearm': 60,
      'Right Upper Arm': -65,
      'Right Forearm': 50,
      'Left Thigh': -60,
      'Left Shin': 40,
      'Right Thigh': 65,
      'Right Shin': 70,
    },
  },
  {
    id: 'jump',
    name: 'Jump in Air',
    icon: '🦘',
    angles: {
      Head: -5,
      Torso: 8,
      'Left Upper Arm': -135,
      'Left Forearm': -35,
      'Right Upper Arm': 135,
      'Right Forearm': 35,
      'Left Thigh': -45,
      'Left Shin': 70,
      'Right Thigh': -30,
      'Right Shin': 60,
    },
  },
  {
    id: 'wave',
    name: 'Friendly Wave',
    icon: '👋',
    angles: {
      Head: 5,
      Torso: -2,
      'Left Upper Arm': -15,
      'Left Forearm': -10,
      'Right Upper Arm': 120,
      'Right Forearm': 65,
      'Left Thigh': -4,
      'Left Shin': 0,
      'Right Thigh': 4,
      'Right Shin': 0,
    },
  },
  {
    id: 'victory',
    name: 'Victory Cheer',
    icon: '🎉',
    angles: {
      Head: 0,
      Torso: 0,
      'Left Upper Arm': -135,
      'Left Forearm': -45,
      'Right Upper Arm': 135,
      'Right Forearm': 45,
      'Left Thigh': -15,
      'Left Shin': 10,
      'Right Thigh': 15,
      'Right Shin': 10,
    },
  },
];

export function RiggingLab() {
  const s = useEditor();
  const ui = useUI();
  const { objects, selectedId, time, tracks, kfs } = s;

  // Find character roots in the active scene
  const characterRoots = useMemo(
    () =>
      objects.filter(
        (o) =>
          o.object_type === 'character_part' &&
          (!o.parent_object_id || !objects.some((p) => p.id === o.parent_object_id))
      ),
    [objects]
  );

  // Selected object or selected character root
  const activeObj = objects.find((o) => o.id === selectedId);
  const activeRoot = useMemo(() => {
    if (!activeObj) return characterRoots[0] || null;
    if (activeObj.object_type === 'character_part') {
      let curr = activeObj;
      while (curr.parent_object_id) {
        const parent = objects.find((p) => p.id === curr.parent_object_id);
        if (!parent) break;
        curr = parent;
      }
      return curr;
    }
    return characterRoots[0] || null;
  }, [activeObj, objects, characterRoots]);

  // Child bones under this character
  const rigBones = useMemo(() => {
    if (!activeRoot) return [];
    return objects.filter(
      (o) =>
        o.parent_object_id === activeRoot.id ||
        (o.parent_object_id && objects.some((p) => p.parent_object_id === activeRoot.id && p.id === o.parent_object_id))
    );
  }, [activeRoot, objects]);

  // Selected bone
  const activeBone = useMemo(() => {
    if (ui.activeBoneId) {
      return objects.find((o) => o.id === ui.activeBoneId) || null;
    }
    if (activeObj && activeObj.parent_object_id) return activeObj;
    return rigBones[0] || null;
  }, [ui.activeBoneId, activeObj, objects, rigBones]);

  // Current angle for the active bone
  const currentAngle = useMemo(() => {
    if (!activeBone) return 0;
    const tr = tracks[activeBone.id] || [];
    return Number(valueAt(activeBone, tr, kfs, 'rotation_deg', time)) || 0;
  }, [activeBone, tracks, kfs, time]);

  // Spawn preset rigged humanoid into current scene
  const handleSpawnRiggedHumanoid = async () => {
    const W = s.project?.canvas_width || 1920;
    const H = s.project?.canvas_height || 1080;
    const rootX = Math.round(W / 2 - 100);
    const rootY = Math.round(H / 2 - 200);

    // 1. Root / Torso
    const root = await s.addObject({
      objectType: 'character_part',
      name: 'Hero Character',
      positionX: rootX,
      positionY: rootY,
      width: 140,
      height: 220,
      fillColor: '#4F46E5',
      strokeColor: '#FFFFFF',
      strokeWidth: 3,
      properties: { rig: true, isCharacterRoot: true, bone: true },
    });
    if (!root) return;

    // 2. Head
    await s.addObject({
      objectType: 'character_part',
      parentObjectId: root.id,
      name: 'Head',
      positionX: 30,
      positionY: -80,
      width: 80,
      height: 80,
      fillColor: '#FBBF24',
      strokeColor: '#FFFFFF',
      strokeWidth: 2,
      properties: { rig: true, bone: true, pivot: [0.5, 0.9] },
    });

    // 3. Left Arm
    const leftArm = await s.addObject({
      objectType: 'character_part',
      parentObjectId: root.id,
      name: 'Left Upper Arm',
      positionX: -35,
      positionY: 20,
      width: 40,
      height: 90,
      fillColor: '#6366F1',
      strokeColor: '#FFFFFF',
      strokeWidth: 2,
      properties: { rig: true, bone: true, pivot: [0.5, 0.1] },
    });
    if (leftArm) {
      await s.addObject({
        objectType: 'character_part',
        parentObjectId: leftArm.id,
        name: 'Left Forearm',
        positionX: 0,
        positionY: 80,
        width: 35,
        height: 80,
        fillColor: '#818CF8',
        strokeColor: '#FFFFFF',
        strokeWidth: 2,
        properties: { rig: true, bone: true, pivot: [0.5, 0.1] },
      });
    }

    // 4. Right Arm
    const rightArm = await s.addObject({
      objectType: 'character_part',
      parentObjectId: root.id,
      name: 'Right Upper Arm',
      positionX: 135,
      positionY: 20,
      width: 40,
      height: 90,
      fillColor: '#6366F1',
      strokeColor: '#FFFFFF',
      strokeWidth: 2,
      properties: { rig: true, bone: true, pivot: [0.5, 0.1] },
    });
    if (rightArm) {
      await s.addObject({
        objectType: 'character_part',
        parentObjectId: rightArm.id,
        name: 'Right Forearm',
        positionX: 0,
        positionY: 80,
        width: 35,
        height: 80,
        fillColor: '#818CF8',
        strokeColor: '#FFFFFF',
        strokeWidth: 2,
        properties: { rig: true, bone: true, pivot: [0.5, 0.1] },
      });
    }

    // 5. Left Leg
    const leftLeg = await s.addObject({
      objectType: 'character_part',
      parentObjectId: root.id,
      name: 'Left Thigh',
      positionX: 15,
      positionY: 210,
      width: 45,
      height: 110,
      fillColor: '#1E293B',
      strokeColor: '#FFFFFF',
      strokeWidth: 2,
      properties: { rig: true, bone: true, pivot: [0.5, 0.1] },
    });
    if (leftLeg) {
      await s.addObject({
        objectType: 'character_part',
        parentObjectId: leftLeg.id,
        name: 'Left Shin',
        positionX: 0,
        positionY: 100,
        width: 40,
        height: 100,
        fillColor: '#334155',
        strokeColor: '#FFFFFF',
        strokeWidth: 2,
        properties: { rig: true, bone: true, pivot: [0.5, 0.1] },
      });
    }

    // 6. Right Leg
    const rightLeg = await s.addObject({
      objectType: 'character_part',
      parentObjectId: root.id,
      name: 'Right Thigh',
      positionX: 80,
      positionY: 210,
      width: 45,
      height: 110,
      fillColor: '#1E293B',
      strokeColor: '#FFFFFF',
      strokeWidth: 2,
      properties: { rig: true, bone: true, pivot: [0.5, 0.1] },
    });
    if (rightLeg) {
      await s.addObject({
        objectType: 'character_part',
        parentObjectId: rightLeg.id,
        name: 'Right Shin',
        positionX: 0,
        positionY: 100,
        width: 40,
        height: 100,
        fillColor: '#334155',
        strokeColor: '#FFFFFF',
        strokeWidth: 2,
        properties: { rig: true, bone: true, pivot: [0.5, 0.1] },
      });
    }

    s.select(root.id);
    ui.set({ rigOverlay: true });
    toast.success('Spawned Rigged Hero Character into scene!');
  };

  // Apply a pose preset to the active character
  const handleApplyPose = async (pose: typeof POSE_PRESETS[0]) => {
    if (!activeRoot) {
      toast.error('Please select or spawn a rigged character first');
      return;
    }

    const bonesToPose = [activeRoot, ...rigBones];
    let appliedCount = 0;

    for (const bone of bonesToPose) {
      const boneName = bone.name || '';
      const matchedAngle = Object.entries(pose.angles).find(([name]) =>
        boneName.toLowerCase().includes(name.toLowerCase())
      );

      if (matchedAngle !== undefined) {
        const angle = matchedAngle[1];
        // Set live rotation and keyframe at current playhead
        await s.setProp(bone.id, 'rotation_deg', angle);
        appliedCount++;
      }
    }

    toast.success(`Applied "${pose.name}" (${appliedCount} bones keyframed at ${Math.round(time)}ms)`);
  };

  // Set rotation on currently selected bone
  const handleAngleChange = async (deg: number) => {
    if (!activeBone) return;
    await s.setProp(activeBone.id, 'rotation_deg', deg);
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 space-y-4 text-xs select-none">
      {/* Module Header */}
      <div className="flex items-center justify-between pb-2 border-b border-ink-700">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
            <UserCheck className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-semibold text-mist-100">Rigging Lab</h3>
            <p className="text-[10px] text-mist-400">2D Skeletal & Kinematics Studio</p>
          </div>
        </div>
        <button
          onClick={() => ui.set({ rigOverlay: !ui.rigOverlay })}
          className={cn(
            'flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors',
            ui.rigOverlay ? 'bg-indigo-500/20 text-indigo-300' : 'bg-ink-800 text-mist-400 hover:text-white'
          )}
          title="Toggle visual skeleton bone overlay on canvas"
        >
          <Activity className="h-3 w-3" />
          {ui.rigOverlay ? 'Bones Visible' : 'Bones Hidden'}
        </button>
      </div>

      {/* Character Selector & Creator */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-medium text-mist-300">Active Character Rig</label>
          <button
            onClick={handleSpawnRiggedHumanoid}
            className="flex items-center gap-1 text-[11px] font-medium text-brand-400 hover:text-brand-300 transition-colors"
          >
            <Plus className="h-3 w-3" />
            Spawn Rigged Hero
          </button>
        </div>

        {characterRoots.length > 0 ? (
          <div className="space-y-1">
            {characterRoots.map((cr) => (
              <button
                key={cr.id}
                onClick={() => {
                  s.select(cr.id);
                  ui.set({ activeBoneId: null });
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-2.5 py-2 border transition-all text-left',
                  activeRoot?.id === cr.id
                    ? 'border-indigo-500 bg-indigo-500/15 text-white font-medium shadow-sm'
                    : 'border-ink-700 bg-ink-800/80 text-mist-300 hover:border-ink-600'
                )}
              >
                <div className="flex items-center gap-2 truncate">
                  <div className="h-2 w-2 rounded-full bg-indigo-400" />
                  <span className="truncate">{cr.name || 'Rigged Character'}</span>
                </div>
                <span className="text-[10px] text-mist-400">
                  {objects.filter((o) => o.parent_object_id === cr.id).length} bones
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-ink-700 bg-ink-800/40 p-3 text-center">
            <p className="text-[11px] text-mist-400 mb-2">No rigged characters in this scene yet.</p>
            <button
              onClick={handleSpawnRiggedHumanoid}
              className="btn-primary w-full !py-1.5 text-[11px]"
            >
              <Plus className="h-3.5 w-3.5" />
              Spawn Complete Humanoid Rig
            </button>
          </div>
        )}
      </div>

      {/* Posing Presets Library */}
      {activeRoot && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-mist-300">Posing Presets</label>
            <span className="text-[10px] text-mist-500">Auto-Keyframes Timeline</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {POSE_PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => handleApplyPose(p)}
                className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-800/90 p-2 text-left hover:border-indigo-500/60 hover:bg-ink-800 transition-all group"
              >
                <span className="text-base group-hover:scale-110 transition-transform">{p.icon}</span>
                <div className="truncate">
                  <div className="font-medium text-mist-200 group-hover:text-white truncate">{p.name}</div>
                  <div className="text-[9px] text-mist-500">Pose & Keyframe</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bone Hierarchy & Selected Bone Controls */}
      {activeRoot && (
        <div className="space-y-3 pt-1 border-t border-ink-700">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-mist-300">Skeleton Hierarchy</label>
            <span className="text-[10px] text-mist-400">{rigBones.length + 1} Joints</span>
          </div>

          {/* Bone list */}
          <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-ink-700 bg-ink-950/60 p-1.5">
            <button
              onClick={() => {
                s.select(activeRoot.id);
                ui.set({ activeBoneId: activeRoot.id });
              }}
              className={cn(
                'flex w-full items-center justify-between rounded px-2 py-1 text-left transition-colors',
                (activeBone?.id === activeRoot.id || selectedId === activeRoot.id)
                  ? 'bg-indigo-600/30 text-white font-medium'
                  : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800'
              )}
            >
              <div className="flex items-center gap-1.5 truncate">
                <Shield className="h-3 w-3 text-indigo-400" />
                <span className="truncate">{activeRoot.name} (Root Spine)</span>
              </div>
            </button>

            {rigBones.map((bone) => {
              const isSelected = activeBone?.id === bone.id || selectedId === bone.id;
              return (
                <button
                  key={bone.id}
                  onClick={() => {
                    s.select(bone.id);
                    ui.set({ activeBoneId: bone.id });
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded pl-5 pr-2 py-1 text-left transition-colors',
                    isSelected
                      ? 'bg-indigo-600/30 text-white font-medium'
                      : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800'
                  )}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <ChevronRight className="h-2.5 w-2.5 text-indigo-400/80" />
                    <span className="truncate">{bone.name || 'Joint'}</span>
                  </div>
                  <span className="font-mono text-[10px] text-mist-500">
                    {Math.round(Number(valueAt(bone, tracks[bone.id] || [], kfs, 'rotation_deg', time)) || 0)}°
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Bone FK Controls */}
          {activeBone && (
            <div className="rounded-lg border border-ink-700 bg-ink-800/80 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 truncate font-medium text-white">
                  <RotateCw className="h-3.5 w-3.5 text-indigo-400" />
                  <span className="truncate">{activeBone.name} FK Rotation</span>
                </div>
                <span className="font-mono text-xs text-indigo-300 font-semibold">{Math.round(currentAngle)}°</span>
              </div>

              {/* Angle slider */}
              <div className="space-y-1">
                <input
                  type="range"
                  min="-180"
                  max="180"
                  value={Math.round(currentAngle)}
                  onChange={(e) => handleAngleChange(+e.target.value)}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
                <div className="flex justify-between text-[9px] text-mist-500 font-mono">
                  <span>-180°</span>
                  <button
                    onClick={() => handleAngleChange(0)}
                    className="hover:text-indigo-400 transition-colors"
                    title="Reset to 0°"
                  >
                    Reset (0°)
                  </button>
                  <span>+180°</span>
                </div>
              </div>

              {/* Quick Keyframe button */}
              <button
                onClick={async () => {
                  await s.addKeyframeHere(activeBone.id, 'rotation_deg');
                  toast.success(`Keyframe added for ${activeBone.name} at ${Math.round(time)}ms`);
                }}
                className="btn-ghost w-full border border-ink-600 !py-1 text-[11px] text-indigo-300 hover:border-indigo-500"
              >
                <Key className="h-3 w-3 mr-1" />
                Add Rotation Keyframe Here
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
