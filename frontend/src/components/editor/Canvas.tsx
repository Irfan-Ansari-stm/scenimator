'use client';
import { useEffect, useRef, useState } from 'react';
import { Grid3x3, Maximize, Minus, Plus, Magnet, Hand } from 'lucide-react';
import { SceneView } from './SceneView';
import { useEditor } from '@/lib/editorStore';
import { useUI } from '@/lib/uiStore';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export function Canvas({ assetMap }: { assetMap: Record<string, any> }) {
  const s = useEditor();
  const project = s.project;
  const { zoom, grid, snap, set } = useUI();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isSpaceDown, setIsSpaceDown] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keyboard space listener for panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(target.tagName) || target.isContentEditable) return;
      if (e.code === 'Space' && !e.repeat) {
        setIsSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpaceDown(false);
        setIsPanning(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  if (!project) return null;

  const fit = Math.max(0.05, Math.min((size.w - 64) / project.canvas_width, (size.h - 64) / project.canvas_height));
  const scale = zoom === 'fit' ? fit : zoom;
  const bump = (d: number) => set({ zoom: Math.min(4, Math.max(0.1, +(scale + d).toFixed(2))) });

  // Handle Drag & Drop onto Canvas
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const dataStr = e.dataTransfer.getData('application/json');
    if (!dataStr) return;

    try {
      const data = JSON.parse(dataStr);
      const svgEl = document.getElementById('animatepro-canvas-svg');
      let posX = Math.round(project.canvas_width / 2 - 100);
      let posY = Math.round(project.canvas_height / 2 - 100);

      if (svgEl) {
        const svgRect = svgEl.getBoundingClientRect();
        posX = Math.max(0, Math.min(project.canvas_width - 100, Math.round((e.clientX - svgRect.left) / scale)));
        posY = Math.max(0, Math.min(project.canvas_height - 100, Math.round((e.clientY - svgRect.top) / scale)));
      }

      if (data.type === 'asset' && data.asset) {
        await s.addAsset({ ...data.asset, position_x: posX, position_y: posY });
        toast.success(`Added ${data.asset.name} to canvas`);
      } else if (data.type === 'shape' && data.shape) {
        await s.addObject({ ...data.shape, positionX: posX, positionY: posY });
        toast.success('Added shape to canvas');
      } else if (data.type === 'text' && data.text) {
        await s.addObject({ ...data.text, positionX: posX, positionY: posY });
        toast.success('Added text to canvas');
      }
    } catch {
      // ignore malformed drop data
    }
  };

  // Mouse pan handlers
  const onPointerDown = (e: React.PointerEvent) => {
    if (isSpaceDown || e.button === 1) {
      e.preventDefault();
      setIsPanning(true);
      panStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (isPanning) {
      const dx = e.clientX - panStart.current.x;
      const dy = e.clientY - panStart.current.y;
      setPan({ x: panStart.current.panX + dx, y: panStart.current.panY + dy });
    }
  };

  const onPointerUp = () => {
    setIsPanning(false);
  };

  return (
    <div
      className={cn(
        'relative min-h-0 flex-1 bg-ink-950 overflow-hidden select-none',
        isSpaceDown ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={handleDrop}
    >
      <div ref={box} className="absolute inset-0 overflow-hidden">
        <div
          className="flex min-h-full min-w-full items-center justify-center p-8 transition-transform duration-75"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}
        >
          <SceneView interactive scale={scale} assetMap={assetMap} />
        </div>
      </div>

      {/* Floating Canvas Controls Toolbar */}
      <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border border-ink-600 bg-ink-900/95 p-1 text-xs shadow-lg backdrop-blur-sm z-30">
        <button
          className="rounded p-1.5 hover:bg-ink-700 text-mist-300 hover:text-mist-100"
          onClick={() => bump(-0.1)}
          aria-label="Zoom out"
          title="Zoom out"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-12 text-center tabular-nums text-mist-200 font-mono">
          {Math.round(scale * 100)}%
        </span>
        <button
          className="rounded p-1.5 hover:bg-ink-700 text-mist-300 hover:text-mist-100"
          onClick={() => bump(0.1)}
          aria-label="Zoom in"
          title="Zoom in"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          className={cn(
            'rounded p-1.5 hover:bg-ink-700 transition-colors',
            zoom === 'fit' ? 'text-brand-300 bg-ink-800' : 'text-mist-400 hover:text-mist-100'
          )}
          onClick={() => {
            set({ zoom: 'fit' });
            setPan({ x: 0, y: 0 });
          }}
          aria-label="Fit to screen"
          title="Fit to screen (Resets Pan)"
        >
          <Maximize className="h-3.5 w-3.5" />
        </button>
        <span className="mx-1 h-4 w-px bg-ink-700" />
        <button
          className={cn(
            'rounded p-1.5 hover:bg-ink-700 transition-colors',
            grid ? 'text-brand-300 bg-ink-800' : 'text-mist-400 hover:text-mist-100'
          )}
          onClick={() => set({ grid: !grid })}
          aria-label="Toggle grid"
          title="Grid (Snaps to 10px)"
        >
          <Grid3x3 className="h-3.5 w-3.5" />
        </button>
        <button
          className={cn(
            'rounded p-1.5 hover:bg-ink-700 transition-colors',
            snap ? 'text-brand-300 bg-ink-800' : 'text-mist-400 hover:text-mist-100'
          )}
          onClick={() => set({ snap: !snap })}
          aria-label="Toggle snapping"
          title="Snapping"
        >
          <Magnet className="h-3.5 w-3.5" />
        </button>
        <span className="mx-1 h-4 w-px bg-ink-700" />
        <button
          className={cn(
            'rounded p-1.5 hover:bg-ink-700 transition-colors',
            isSpaceDown ? 'text-amber-300 bg-amber-500/20' : 'text-mist-400 hover:text-mist-100'
          )}
          onClick={() => setIsSpaceDown(!isSpaceDown)}
          title="Pan Tool (Hold Space + Drag)"
        >
          <Hand className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
