'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal, Badge } from '@/components/ui';
import { UserCheck, GitFork, Play, Sparkles, ExternalLink, Activity } from 'lucide-react';
import { assetUrl } from '@/lib/utils';
import type { CreativeAsset } from '@/lib/types';

interface CharacterRigModalProps {
  asset: CreativeAsset | null;
  onClose: () => void;
}

export function CharacterRigModal({ asset, onClose }: CharacterRigModalProps) {
  const router = useRouter();
  const [activePreset, setActivePreset] = useState<string>('walk_cycle');

  if (!asset) return null;

  const url = assetUrl(asset);
  const rigNodes = asset.rigDefinition || [];
  const presets = ['walk_cycle', 'idle_breathing', 'run_sprint', 'jump', 'wave_gesture'];

  const handleOpenStudio = () => {
    onClose();
    router.push('/dashboard?studio=rigging');
  };

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title={`Rig Hierarchy — ${asset.name}`}
      wide
      footer={
        <div className="flex items-center justify-between w-full">
          <span className="text-xs text-mist-400 font-mono">
            {rigNodes.length} Articulated Joints • Kinematic Mesh Ready
          </span>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="btn-ghost text-xs">
              Close
            </button>
            <button
              onClick={handleOpenStudio}
              className="btn-primary text-xs bg-indigo-600 hover:bg-indigo-500 gap-1.5"
            >
              <UserCheck className="h-4 w-4" />
              Open in Character Rigging Lab
            </button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left: Rig Preview Visualizer */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-ink-800 bg-ink-950 p-6 min-h-[340px] relative">
          {url ? (
            <img
              src={url}
              alt={asset.name}
              className="max-h-[300px] w-full object-contain rounded-lg"
            />
          ) : (
            <UserCheck className="h-16 w-16 text-mist-600" />
          )}

          {/* Skeleton overlay marker overlay mockup */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="h-4/5 w-1/2 border border-dashed border-indigo-400/40 rounded-xl flex items-center justify-center">
              <span className="rounded bg-indigo-900/80 px-2 py-0.5 text-[10px] font-mono text-indigo-200">
                FK Bones Active
              </span>
            </div>
          </div>
        </div>

        {/* Right: Bone Hierarchy Tree & Presets */}
        <div className="space-y-4">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-mist-400 mb-2 flex items-center gap-1.5">
              <GitFork className="h-3.5 w-3.5 text-indigo-400" />
              Skeletal Nodes ({rigNodes.length})
            </h4>
            <div className="max-h-48 overflow-y-auto space-y-1 rounded-lg border border-ink-800 bg-ink-950/60 p-2 text-xs font-mono scrollbar-thin">
              {rigNodes.length > 0 ? (
                rigNodes.map((node, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between py-1 px-2 rounded bg-ink-900/80 border border-ink-800/60 text-mist-300"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                      {node.name}
                    </span>
                    <span className="text-[10px] text-mist-400">
                      Parent: {node.parent || 'Root'}
                    </span>
                  </div>
                ))
              ) : (
                <div className="p-3 text-center text-mist-500 text-xs">
                  Standard biped skeletal configuration applied.
                </div>
              )}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-mist-400 mb-2 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Motion Animation Presets
            </h4>
            <div className="grid grid-cols-2 gap-2">
              {presets.map((preset) => (
                <button
                  key={preset}
                  onClick={() => setActivePreset(preset)}
                  className={`flex items-center justify-between rounded-lg border p-2 text-xs text-left transition ${
                    activePreset === preset
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-200 font-semibold'
                      : 'border-ink-800 bg-ink-900/60 text-mist-400 hover:border-ink-700'
                  }`}
                >
                  <span className="capitalize">{preset.replace('_', ' ')}</span>
                  <Play className="h-3 w-3 text-indigo-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
