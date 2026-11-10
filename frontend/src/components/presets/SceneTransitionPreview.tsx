'use client';

import { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Sliders, Layers } from 'lucide-react';

interface Props {
  transitionType?: string;
  durationMs?: number;
  className?: string;
}

export function SceneTransitionPreview({
  transitionType = 'crossfade',
  durationMs = 600,
  className = '',
}: Props) {
  const [progress, setProgress] = useState(0); // 0 to 1
  const [isPlaying, setIsPlaying] = useState(true);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    let startTime = performance.now();
    const cycle = durationMs * 2.5; // duration plus pause

    const loop = (now: number) => {
      const elapsed = (now - startTime) % cycle;
      if (elapsed < durationMs) {
        setProgress(elapsed / durationMs);
      } else if (elapsed < durationMs + 800) {
        setProgress(1); // stay on scene B
      } else if (elapsed < durationMs * 2 + 800) {
        // reverse back to scene A
        const revElapsed = elapsed - (durationMs + 800);
        setProgress(1 - revElapsed / durationMs);
      } else {
        setProgress(0); // stay on scene A
      }

      if (isPlaying) {
        animRef.current = requestAnimationFrame(loop);
      }
    };

    if (isPlaying) {
      animRef.current = requestAnimationFrame(loop);
    }

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [transitionType, durationMs, isPlaying]);

  // Compute CSS transforms based on transition type
  const getSceneStyles = () => {
    const t = transitionType.toLowerCase();

    if (t.includes('crossfade') || t.includes('dissolve') || t.includes('fade')) {
      return {
        sceneA: { opacity: 1 - progress },
        sceneB: { opacity: progress },
      };
    }

    if (t.includes('slide_left') || t.includes('whip')) {
      return {
        sceneA: { transform: `translateX(${-progress * 100}%)` },
        sceneB: { transform: `translateX(${(1 - progress) * 100}%)` },
      };
    }

    if (t.includes('slide_right')) {
      return {
        sceneA: { transform: `translateX(${progress * 100}%)` },
        sceneB: { transform: `translateX(${-(1 - progress) * 100}%)` },
      };
    }

    if (t.includes('zoom_in') || t.includes('plunge')) {
      return {
        sceneA: {
          transform: `scale(${1 + progress * 1.5})`,
          opacity: 1 - progress,
        },
        sceneB: {
          transform: `scale(${0.4 + progress * 0.6})`,
          opacity: progress,
        },
      };
    }

    if (t.includes('iris_wipe')) {
      const clipRadius = progress * 150;
      return {
        sceneA: { opacity: 1 },
        sceneB: {
          clipPath: `circle(${clipRadius}% at 50% 50%)`,
          opacity: 1,
        },
      };
    }

    // Default Crossfade
    return {
      sceneA: { opacity: 1 - progress },
      sceneB: { opacity: progress },
    };
  };

  const styles = getSceneStyles();

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Simulation Viewport */}
      <div className="relative h-44 rounded-xl overflow-hidden border border-ink-800 bg-ink-950 shadow-inner">
        {/* Scene A: Blue Studio Scene */}
        <div
          className="absolute inset-0 flex flex-col items-center justify-center p-4 bg-gradient-to-tr from-sky-950 via-slate-900 to-indigo-950 text-sky-200 transition-none"
          style={styles.sceneA}
        >
          <div className="text-[10px] font-mono tracking-widest text-sky-400 uppercase mb-1">Scene 1 &bull; Active Outgoing</div>
          <div className="text-sm font-bold text-white flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" />
            Cyberpunk Studio
          </div>
          <div className="text-[11px] text-sky-300/80 mt-1">Camera Frame: Angle 01</div>
        </div>

        {/* Scene B: Purple Abstract Scene */}
        <div
          className="absolute inset-0 flex flex-col items-center justify-center p-4 bg-gradient-to-tr from-purple-950 via-fuchsia-950 to-slate-900 text-fuchsia-200 transition-none"
          style={styles.sceneB}
        >
          <div className="text-[10px] font-mono tracking-widest text-fuchsia-400 uppercase mb-1">Scene 2 &bull; Incoming Target</div>
          <div className="text-sm font-bold text-white flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-fuchsia-400" />
            Geometric Vector Arena
          </div>
          <div className="text-[11px] text-fuchsia-300/80 mt-1">Camera Frame: Angle 02</div>
        </div>

        {/* Overlay progress badge */}
        <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-ink-950/80 backdrop-blur-md border border-ink-800 text-[10px] text-mist-300 font-mono">
          Transition: {Math.round(progress * 100)}%
        </div>
      </div>

      {/* Scrubber & Controls */}
      <div className="flex items-center gap-3 bg-ink-850/60 p-2.5 rounded-lg border border-ink-800 text-xs">
        <button
          type="button"
          onClick={() => setIsPlaying(!isPlaying)}
          className="p-1.5 rounded-md bg-ink-800 text-mist-300 hover:text-mist-100 hover:bg-ink-700 transition"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>

        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={progress}
          onChange={(e) => {
            setIsPlaying(false);
            setProgress(parseFloat(e.target.value));
          }}
          className="flex-1 accent-brand-500 cursor-pointer"
        />

        <span className="text-[11px] font-mono text-mist-400 w-12 text-right">
          {Math.round(progress * 100)}%
        </span>
      </div>
    </div>
  );
}
