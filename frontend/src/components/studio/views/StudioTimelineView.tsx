'use client';

import { useState, useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Timeline } from '@/components/editor/Timeline';
import { SceneView } from '@/components/editor/SceneView';
import { useEditor } from '@/lib/editorStore';
import { useUI } from '@/lib/uiStore';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Diamond, Plus, Sliders, Play, Pause, ZoomIn, ZoomOut, Maximize2, Sparkles } from 'lucide-react';

export function StudioTimelineView() {
  const s = useEditor();
  const { zoom, set } = useUI();
  const [splitRatio, setSplitRatio] = useState(45); // percentage for top preview
  const project = s.project;

  // Asset queries for objects on the canvas preview
  const assetIds = useMemo(
    () => [...new Set(s.objects.map((o) => o.asset_id).filter(Boolean) as string[])],
    [s.objects]
  );
  const assetQs = useQueries({
    queries: assetIds.map((aid) => ({
      queryKey: ['asset', aid],
      queryFn: () => api.assets.get(aid),
      staleTime: 300_000,
    })),
  });
  const assetMap = useMemo(
    () => Object.fromEntries(assetQs.filter((q) => q.data).map((q) => [q.data!.id, q.data])),
    [assetQs]
  );

  const scale = project
    ? Math.max(0.1, Math.min(600 / project.canvas_width, 320 / project.canvas_height))
    : 0.3;

  return (
    <div className="flex flex-col h-full w-full select-none bg-ink-950 overflow-hidden">
      {/* 1. TOP LIVE PREVIEW & KEYFRAME QUICK ACTIONS */}
      <div
        style={{ height: `${splitRatio}%` }}
        className="relative shrink-0 border-b border-ink-800 bg-ink-900/60 flex flex-col overflow-hidden"
      >
        {/* Top Header / Mode Indicator */}
        <div className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-ink-800/80 bg-ink-950/60 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-brand-300 flex items-center gap-1.5">
              <Diamond className="h-3.5 w-3.5 text-brand-400" />
              Animation Preview
            </span>
            <span className="text-mist-500">•</span>
            <span className="text-mist-400 text-[11px]">
              {s.selectedId ? `Object: ${s.objects.find((o) => o.id === s.selectedId)?.name || 'Selected'}` : 'No object selected (click an object to keyframe)'}
            </span>
          </div>

          {/* Quick Keyframing Shortcuts */}
          <div className="flex items-center gap-2">
            {s.selectedId && (
              <>
                <button
                  onClick={() => s.keyframeAllTransform(s.selectedId!)}
                  className="btn-xs btn-subtle text-brand-300 border-brand-500/30 hover:bg-brand-500/20"
                  title="Add Keyframe for Position, Scale, Rotation and Opacity at current playhead"
                >
                  <Diamond className="h-3 w-3 mr-1" />
                  Keyframe All Transforms
                </button>
                <button
                  onClick={() => s.addKeyframeHere(s.selectedId!, 'position_x')}
                  className="btn-xs btn-subtle"
                >
                  + Position KF
                </button>
                <button
                  onClick={() => s.addKeyframeHere(s.selectedId!, 'rotation_deg')}
                  className="btn-xs btn-subtle"
                >
                  + Rotation KF
                </button>
                <button
                  onClick={() => s.addKeyframeHere(s.selectedId!, 'scale_x')}
                  className="btn-xs btn-subtle"
                >
                  + Scale KF
                </button>
              </>
            )}

            <div className="flex items-center gap-1 border-l border-ink-800 pl-2">
              <button
                onClick={() => setSplitRatio(35)}
                className={cn('btn-xs', splitRatio === 35 ? 'btn-primary' : 'btn-ghost')}
                title="Expand Timeline"
              >
                Large Timeline
              </button>
              <button
                onClick={() => setSplitRatio(50)}
                className={cn('btn-xs', splitRatio === 50 ? 'btn-primary' : 'btn-ghost')}
                title="Balanced View"
              >
                Split 50/50
              </button>
            </div>
          </div>
        </div>

        {/* Scaled Preview Canvas */}
        <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
          {project && (
            <div className="relative shadow-2xl rounded-lg overflow-hidden border border-ink-700/80">
              <SceneView interactive scale={scale} assetMap={assetMap} />
            </div>
          )}
        </div>
      </div>

      {/* 2. BOTTOM MULTI-TRACK TIMELINE & KEYFRAME EDITOR */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-ink-950">
        <Timeline />
      </div>
    </div>
  );
}
