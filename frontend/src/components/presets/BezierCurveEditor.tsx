'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Play, RotateCcw, Save, Check, Sparkles, Sliders } from 'lucide-react';
import { toast } from 'sonner';
import BezierEasing from 'bezier-easing';

interface Props {
  initialCurve?: number[]; // [x1, y1, x2, y2]
  onChange?: (curve: [number, number, number, number]) => void;
  onSave?: (name: string, curve: [number, number, number, number]) => void;
}

const PRESETS: Record<string, [number, number, number, number]> = {
  'Linear': [0.0, 0.0, 1.0, 1.0],
  'Ease In': [0.42, 0.0, 1.0, 1.0],
  'Ease Out': [0.0, 0.0, 0.58, 1.0],
  'Ease In Out': [0.42, 0.0, 0.58, 1.0],
  'Ease In Sine': [0.12, 0.0, 0.39, 0.0],
  'Ease Out Sine': [0.61, 1.0, 0.88, 1.0],
  'Ease In Out Sine': [0.37, 0.0, 0.63, 1.0],
  'Ease In Cubic': [0.32, 0.0, 0.67, 0.0],
  'Ease Out Cubic': [0.33, 1.0, 0.68, 1.0],
  'Ease In Out Cubic': [0.65, 0.0, 0.35, 1.0],
  'Ease In Back': [0.36, 0.0, 0.66, -0.56],
  'Ease Out Back': [0.34, 1.56, 0.64, 1.0],
  'Dramatic Snappy': [0.16, 1.0, 0.3, 1.0],
};

export function BezierCurveEditor({ initialCurve = [0.42, 0.0, 0.58, 1.0], onChange, onSave }: Props) {
  const [curve, setCurve] = useState<[number, number, number, number]>([
    initialCurve[0] ?? 0.42,
    initialCurve[1] ?? 0.0,
    initialCurve[2] ?? 0.58,
    initialCurve[3] ?? 1.0,
  ]);
  const [activeHandle, setActiveHandle] = useState<1 | 2 | null>(null);
  const [customName, setCustomName] = useState('');
  const [showSaveInput, setShowSaveInput] = useState(false);
  const [animProgress, setAnimProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const animRef = useRef<number | null>(null);

  // Sync when initialCurve changes externally
  useEffect(() => {
    if (initialCurve && initialCurve.length === 4) {
      setCurve([initialCurve[0], initialCurve[1], initialCurve[2], initialCurve[3]]);
    }
  }, [initialCurve]);

  // Notify parent
  const updateCurve = (newCurve: [number, number, number, number]) => {
    setCurve(newCurve);
    if (onChange) onChange(newCurve);
  };

  // Convert normalized curve coordinates [0..1] to SVG viewBox (300 x 300 with padding)
  const pad = 40;
  const size = 220; // coordinate space from 0 to 1

  const toSvgX = (x: number) => pad + x * size;
  const toSvgY = (y: number) => pad + (1 - y) * size;

  const fromSvgX = (px: number) => Math.max(0, Math.min(1, (px - pad) / size));
  const fromSvgY = (py: number) => Math.max(-0.8, Math.min(1.8, 1 - (py - pad) / size));

  const p0 = { x: toSvgX(0), y: toSvgY(0) };
  const p1 = { x: toSvgX(curve[0]), y: toSvgY(curve[1]) };
  const p2 = { x: toSvgX(curve[2]), y: toSvgY(curve[3]) };
  const p3 = { x: toSvgX(1), y: toSvgY(1) };

  // Mouse drag handler for handle control
  const handlePointerDown = (handleNum: 1 | 2) => (e: React.PointerEvent) => {
    e.preventDefault();
    setActiveHandle(handleNum);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!activeHandle || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    const normX = Number(fromSvgX(clientX).toFixed(3));
    const normY = Number(fromSvgY(clientY).toFixed(3));

    if (activeHandle === 1) {
      updateCurve([normX, normY, curve[2], curve[3]]);
    } else {
      updateCurve([curve[0], curve[1], normX, normY]);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setActiveHandle(null);
  };

  // Real-time animation loop simulating the easing curve
  useEffect(() => {
    let startTime = performance.now();
    const duration = 1600; // ms

    let easingFn: (t: number) => number;
    try {
      // Clamping bezier-easing parameters to avoid illegal bounds
      const x1 = Math.max(0, Math.min(1, curve[0]));
      const x2 = Math.max(0, Math.min(1, curve[2]));
      easingFn = BezierEasing(x1, curve[1], x2, curve[3]);
    } catch {
      easingFn = (t: number) => t;
    }

    const loop = (now: number) => {
      const elapsed = (now - startTime) % duration;
      const progress = elapsed / duration;
      const eased = easingFn(progress);
      setAnimProgress(eased);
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
  }, [curve, isPlaying]);

  return (
    <div className="rounded-2xl border border-ink-800 bg-ink-900 p-5 space-y-5 text-mist-100 select-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-mist-100 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-brand-400" />
            Interactive Cubic Bezier Motion Curve
          </h3>
          <p className="text-xs text-mist-400">
            Drag control points P1 and P2 to craft custom physics acceleration curves.
          </p>
        </div>

        {/* Quick Presets Dropdown */}
        <div className="flex items-center gap-2">
          <select
            onChange={(e) => {
              if (PRESETS[e.target.value]) {
                updateCurve(PRESETS[e.target.value]);
              }
            }}
            className="field text-xs py-1.5 px-2.5"
          >
            <option value="">Quick Easing Presets...</option>
            {Object.keys(PRESETS).map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => updateCurve([0.42, 0.0, 0.58, 1.0])}
            title="Reset to default ease-in-out"
            className="p-1.5 rounded-lg bg-ink-800 text-mist-400 hover:text-mist-100 hover:bg-ink-750 transition"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-center">
        {/* SVG Bezier Canvas */}
        <div className="relative mx-auto flex items-center justify-center p-3 rounded-xl bg-ink-950/80 border border-ink-800 shadow-inner">
          <svg
            ref={svgRef}
            width="300"
            height="300"
            viewBox="0 0 300 300"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="cursor-crosshair touch-none overflow-visible"
          >
            {/* Background Grid & Axes */}
            <defs>
              <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse">
                <path d="M 22 0 L 0 0 0 22" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect x={pad} y={pad} width={size} height={size} fill="url(#grid)" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />

            {/* Diagonal Linear Baseline */}
            <line x1={p0.x} y1={p0.y} x2={p3.x} y2={p3.y} stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />

            {/* Handle Lines */}
            <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#8B5CF6" strokeWidth="2" strokeDasharray="4 2" />
            <line x1={p3.x} y1={p3.y} x2={p2.x} y2={p2.y} stroke="#38BDF8" strokeWidth="2" strokeDasharray="4 2" />

            {/* Cubic Bezier Curve */}
            <path
              d={`M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`}
              fill="none"
              stroke="#A78BFA"
              strokeWidth="4"
              strokeLinecap="round"
            />

            {/* Start (0,0) and End (1,1) Points */}
            <circle cx={p0.x} cy={p0.y} r="5" fill="#64748B" />
            <circle cx={p3.x} cy={p3.y} r="5" fill="#64748B" />

            {/* Control Point 1 (Purple) */}
            <circle
              cx={p1.x}
              cy={p1.y}
              r="8"
              fill="#8B5CF6"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              className="cursor-grab active:cursor-grabbing hover:scale-125 transition-transform"
              onPointerDown={handlePointerDown(1)}
            />

            {/* Control Point 2 (Cyan) */}
            <circle
              cx={p2.x}
              cy={p2.y}
              r="8"
              fill="#38BDF8"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              className="cursor-grab active:cursor-grabbing hover:scale-125 transition-transform"
              onPointerDown={handlePointerDown(2)}
            />
          </svg>
        </div>

        {/* Live Simulation & Parameter Readout */}
        <div className="space-y-4">
          {/* Real-time Motion Simulation Track */}
          <div className="p-4 rounded-xl bg-ink-950/60 border border-ink-800 space-y-3">
            <div className="flex items-center justify-between text-xs text-mist-400">
              <span className="font-semibold text-mist-200">Real-Time Easing Simulation</span>
              <button
                type="button"
                onClick={() => setIsPlaying(!isPlaying)}
                className="text-[11px] text-brand-400 hover:text-brand-300 inline-flex items-center gap-1 font-semibold"
              >
                <Play className={`h-3 w-3 ${isPlaying ? 'text-emerald-400' : ''}`} />
                {isPlaying ? 'Playing' : 'Paused'}
              </button>
            </div>

            {/* Animated Slider Track */}
            <div className="relative h-10 rounded-lg bg-ink-850 border border-ink-800 flex items-center px-4 overflow-hidden">
              {/* Target Marker */}
              <div className="absolute right-4 top-2 bottom-2 w-0.5 bg-brand-500/50" />
              {/* Animated Puck */}
              <div
                className="h-7 w-7 rounded-lg bg-gradient-to-tr from-brand-500 to-indigo-400 shadow-lg shadow-brand-500/40 border border-white/40 flex items-center justify-center text-[10px] font-bold text-white transition-none"
                style={{
                  transform: `translateX(${animProgress * 200}px)`,
                }}
              >
                ●
              </div>
            </div>

            {/* CSS / Math formula readout */}
            <div className="flex items-center justify-between text-xs font-mono bg-ink-900 p-2.5 rounded-lg border border-ink-800 text-mist-300">
              <span>cubic-bezier({curve.join(', ')})</span>
            </div>
          </div>

          {/* Coordinate Inputs */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-ink-850/60 border border-ink-800 space-y-2">
              <div className="font-semibold text-purple-400 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-purple-400" />
                Control Point P1
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-mist-400">X1 (0-1)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={curve[0]}
                    onChange={(e) => updateCurve([Number(e.target.value), curve[1], curve[2], curve[3]])}
                    className="field w-full text-xs py-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-mist-400">Y1</label>
                  <input
                    type="number"
                    step="0.01"
                    min="-1"
                    max="2"
                    value={curve[1]}
                    onChange={(e) => updateCurve([curve[0], Number(e.target.value), curve[2], curve[3]])}
                    className="field w-full text-xs py-1"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-ink-850/60 border border-ink-800 space-y-2">
              <div className="font-semibold text-sky-400 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Control Point P2
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-mist-400">X2 (0-1)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={curve[2]}
                    onChange={(e) => updateCurve([curve[0], curve[1], Number(e.target.value), curve[3]])}
                    className="field w-full text-xs py-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-mist-400">Y2</label>
                  <input
                    type="number"
                    step="0.01"
                    min="-1"
                    max="2"
                    value={curve[3]}
                    onChange={(e) => updateCurve([curve[0], curve[1], curve[2], Number(e.target.value)])}
                    className="field w-full text-xs py-1"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Save as Custom Easing Preset */}
          {onSave && (
            <div className="pt-2">
              {showSaveInput ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Custom Easing Preset Name..."
                    className="field flex-1 text-xs py-1.5"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customName.trim()) {
                        toast.error('Preset name is required');
                        return;
                      }
                      onSave(customName.trim(), curve);
                      setShowSaveInput(false);
                      setCustomName('');
                    }}
                    className="btn-primary py-1.5 px-3 text-xs inline-flex items-center gap-1"
                  >
                    <Check className="h-3.5 w-3.5" /> Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSaveInput(false)}
                    className="btn-ghost py-1.5 px-2.5 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSaveInput(true)}
                  className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <Save className="h-3.5 w-3.5 text-brand-400" />
                  Save as Custom Easing Preset
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
