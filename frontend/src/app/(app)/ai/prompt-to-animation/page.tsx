'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Project, CanvasObject, AiRequest, AiModel } from '@/lib/types';
import {
  Sparkles,
  Play,
  Pause,
  RotateCcw,
  ExternalLink,
  Copy,
  Check,
  AlertCircle,
  Clock,
  Layers,
  Wand2,
  Film,
  Info,
  Coins
} from 'lucide-react';

const PROMPT_SUGGESTIONS = [
  { label: '🏃 Athletic Sprint', prompt: 'High-energy acceleration run with forward torso lean and wide strides', type: 'character_motion', style: 'natural', duration: 3000 },
  { label: '🦘 High Jump', prompt: 'Windup squat anticipation followed by explosive vertical leap and cushion landing', type: 'character_motion', style: 'bouncy', duration: 2500 },
  { label: '🎥 Dolly Zoom', prompt: 'Cinematic Hitchcock vertigo dolly-in with dramatic focal magnification', type: 'camera_motion', style: 'cinematic', duration: 4000 },
  { label: '🫁 Organic Breathing', prompt: 'Subtle chest expansion and rhythmic resting posture loop', type: 'character_motion', style: 'natural', duration: 3000 },
  { label: '🌪️ 360 Spin Flip', prompt: 'Smooth full rotational flip through 360 degrees with deceleration', type: 'object_motion', style: 'elastic', duration: 2000 },
];

export default function PromptToAnimationPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [canvasObjects, setCanvasObjects] = useState<CanvasObject[]>([]);
  const [selectedObjectId, setSelectedObjectId] = useState<string>('');

  const [prompt, setPrompt] = useState<string>('Natural walking stride with arm swing and gentle vertical bounce');
  const [negativePrompt, setNegativePrompt] = useState<string>('');
  const [animationType, setAnimationType] = useState<string>('character_motion');
  const [motionStyle, setMotionStyle] = useState<string>('natural');
  const [motionIntensity, setMotionIntensity] = useState<number>(75);
  const [durationSec, setDurationSec] = useState<number>(3);
  const [loopRequested, setLoopRequested] = useState<boolean>(true);
  const [preserveProportions, setPreserveProportions] = useState<boolean>(true);
  const [models, setModels] = useState<AiModel[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('claude-3-5-sonnet-animation');
  const [creditBalance, setCreditBalance] = useState<number>(500);

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<AiRequest | null>(null);
  const [recentJobs, setRecentJobs] = useState<AiRequest[]>([]);
  const [copied, setCopied] = useState<boolean>(false);

  // Preview player animation state
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackTimeMs, setPlaybackTimeMs] = useState<number>(0);
  const animFrameRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(performance.now());

  // Load initial data
  useEffect(() => {
    async function loadData() {
      try {
        const [projRes, modRes, credRes] = await Promise.allSettled([
          api.projects.list(),
          api.ai.listModels(),
          api.ai.getCredits()
        ]);

        if (projRes.status === 'fulfilled' && projRes.value) {
          setProjects(projRes.value);
          if (projRes.value.length > 0) {
            setSelectedProjectId(projRes.value[0].id);
          }
        }
        if (modRes.status === 'fulfilled' && modRes.value) {
          setModels(modRes.value);
        }
        if (credRes.status === 'fulfilled' && credRes.value) {
          setCreditBalance(credRes.value.balance);
        }
      } catch (err) {
        console.error('Failed to load prompt-to-animation initial data', err);
      }
    }
    loadData();
  }, []);

  // When project changes, fetch canvas objects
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
        if (objs && objs.length > 0) {
          setSelectedObjectId(objs[0].id);
        } else {
          setSelectedObjectId('');
        }
      })
      .catch(() => setCanvasObjects([]));
  }, [selectedProjectId]);

  // Load recent generations
  const refreshRecent = async (projId: string) => {
    if (!projId) return;
    try {
      const jobs = await api.ai.list(projId, { limit: 5 });
      setRecentJobs(jobs);
      if (jobs.length > 0 && !currentResult) {
        setCurrentResult(jobs[0]);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (selectedProjectId) {
      refreshRecent(selectedProjectId);
    }
  }, [selectedProjectId]);

  // Handle generation submission
  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) {
      setError('Please select a target Studio project first.');
      return;
    }
    if (!prompt.trim()) {
      setError('Please enter a description for the animation.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await api.ai.generate({
        projectId: selectedProjectId,
        objectId: selectedObjectId || undefined,
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim() || undefined,
        animationType,
        motionStyle,
        motionIntensity,
        durationMs: durationSec * 1000,
        loopRequested,
        preserveProportions,
        modelKey: selectedModel,
        creditCost: 1
      });

      setCurrentResult(res);
      setSuccessMsg('AI Animation synthesized successfully! Keyframes generated and synchronized.');
      setCreditBalance((prev) => Math.max(0, prev - 1));
      setPlaybackTimeMs(0);
      setIsPlaying(true);
      refreshRecent(selectedProjectId);
    } catch (err: any) {
      setError(err?.message || 'Failed to synthesize animation. Please check guardrails and credits.');
    } finally {
      setLoading(false);
    }
  };

  // Preview loop
  const totalDurationMs = currentResult?.duration_ms || durationSec * 1000;
  useEffect(() => {
    const tick = (now: number) => {
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;

      if (isPlaying) {
        setPlaybackTimeMs((prev) => {
          const next = prev + delta;
          if (next >= totalDurationMs) {
            return loopRequested ? 0 : totalDurationMs;
          }
          return next;
        });
      }
      animFrameRef.current = requestAnimationFrame(tick);
    };

    lastTickRef.current = performance.now();
    animFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isPlaying, totalDurationMs, loopRequested]);

  // Compute interpolated value for current playback time
  const keyframes: Array<{ timeMs: number; value: number }> =
    currentResult?.result_payload?.keyframes || [
      { timeMs: 0, value: 0 },
      { timeMs: Math.round(totalDurationMs / 2), value: 200 },
      { timeMs: totalDurationMs, value: 400 },
    ];
  const targetProperty = currentResult?.result_payload?.property || 'position_x';

  let currentAnimValue = 0;
  if (keyframes.length > 0) {
    if (playbackTimeMs <= keyframes[0].timeMs) {
      currentAnimValue = keyframes[0].value;
    } else if (playbackTimeMs >= keyframes[keyframes.length - 1].timeMs) {
      currentAnimValue = keyframes[keyframes.length - 1].value;
    } else {
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (playbackTimeMs >= keyframes[i].timeMs && playbackTimeMs <= keyframes[i + 1].timeMs) {
          const t0 = keyframes[i].timeMs;
          const t1 = keyframes[i + 1].timeMs;
          const v0 = keyframes[i].value;
          const v1 = keyframes[i + 1].value;
          const progress = (playbackTimeMs - t0) / (t1 - t0 || 1);
          currentAnimValue = v0 + (v1 - v0) * progress;
          break;
        }
      }
    }
  }

  // Calculate CSS transform based on target property
  let previewTransform = 'translate(0px, 0px) rotate(0deg) scale(1)';
  if (targetProperty === 'position_x') {
    previewTransform = `translateX(${currentAnimValue * 0.35}px)`;
  } else if (targetProperty === 'position_y') {
    previewTransform = `translateY(${currentAnimValue * 0.4}px)`;
  } else if (targetProperty === 'rotation_deg') {
    previewTransform = `rotate(${currentAnimValue}deg)`;
  } else if (targetProperty === 'scale_y' || targetProperty === 'scale_x') {
    previewTransform = `scale(${currentAnimValue})`;
  } else if (targetProperty === 'camera_zoom') {
    previewTransform = `scale(${currentAnimValue})`;
  }

  const handleCopyJson = () => {
    if (!currentResult?.result_payload) return;
    navigator.clipboard.writeText(JSON.stringify(currentResult.result_payload, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Prompt-to-Animation</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Transform natural language descriptions into professional keyframed motion tracks.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/ai/credit-metering"
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/80 text-indigo-700 dark:text-indigo-300 text-sm font-medium hover:bg-indigo-100 transition-colors"
          >
            <Coins className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>Balance: <strong>{creditBalance}</strong> Credits</span>
          </Link>
          <Link
            href="/ai/generation-queue"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Layers className="h-4 w-4" />
            <span>View Queue</span>
          </Link>
        </div>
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

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form: Synthesis Parameters */}
        <div className="lg:col-span-6 space-y-5">
          <form onSubmit={handleGenerate} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
            {/* Project & Canvas Object Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Target Project
                </label>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  {projects.length === 0 ? (
                    <option value="">No projects available</option>
                  ) : (
                    projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name || 'Untitled Project'}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Target Object / Layer
                </label>
                <select
                  value={selectedObjectId}
                  onChange={(e) => setSelectedObjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="">General Project Motion (Unlinked)</option>
                  {canvasObjects.map((obj) => (
                    <option key={obj.id} value={obj.id}>
                      {obj.name || `Object (${obj.object_type})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Prompt input */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Motion Description Prompt <span className="text-red-500">*</span>
                </label>
                <span className="text-xs text-slate-400">
                  {prompt.length}/2000 chars
                </span>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder="Describe the action in detail (e.g., Wind up squat, then explosive vertical leap into backflip cushion landing)..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
              />

              {/* Prompt Suggestions */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span className="text-xs text-slate-400 flex items-center gap-1 mr-1">
                  <Sparkles className="h-3 w-3" /> Quick Ideas:
                </span>
                {PROMPT_SUGGESTIONS.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPrompt(item.prompt);
                      setAnimationType(item.type);
                      setMotionStyle(item.style);
                      setDurationSec(item.duration / 1000);
                    }}
                    className="text-xs px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 transition-colors border border-slate-200 dark:border-slate-700"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Negative Prompt */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Negative Prompt (Optional)
              </label>
              <input
                type="text"
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                placeholder="jerky motion, unnatural overshoot, abrupt stops, distortion"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            {/* AI Model Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Generative AI Model Engine
              </label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                {models.length > 0 ? (
                  models.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.name} ({m.credit_cost} Credit{m.credit_cost > 1 ? 's' : ''}) — {m.description || 'Motion Synth'}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="claude-3-5-sonnet-animation">Claude 3.5 Sonnet (Animation Planner) — High Precision</option>
                    <option value="openai-sora-motion">OpenAI Sora Motion Presets — Photorealistic Kinematics</option>
                    <option value="stable-animation-v2">Stable Animation v2 — Stylized Vector Trajectories</option>
                  </>
                )}
              </select>
            </div>

            {/* Animation Type & Motion Style */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Animation Type
                </label>
                <select
                  value={animationType}
                  onChange={(e) => setAnimationType(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="character_motion">Character Locomotion / Kinematics</option>
                  <option value="camera_motion">Camera Sweep / Zoom / Pan</option>
                  <option value="object_motion">Prop / Object Transform</option>
                  <option value="dance">Rhythmic Dance Cycle</option>
                  <option value="walk">Forward Walk Loop</option>
                  <option value="jump">Acrobatic Jump / Hop</option>
                  <option value="idle">Organic Idle / Breathing</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Motion Dynamics Style
                </label>
                <select
                  value={motionStyle}
                  onChange={(e) => setMotionStyle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="natural">Natural & Fluid (Ease In/Out)</option>
                  <option value="bouncy">Elastic Bouncy (Physics Bounce)</option>
                  <option value="robotic">Robotic & Rigid (Linear)</option>
                  <option value="elastic">Cartoon Elastic (Overshoot)</option>
                </select>
              </div>
            </div>

            {/* Sliders: Duration & Motion Intensity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Duration</span>
                  <span className="font-mono text-indigo-600 dark:text-indigo-400 font-medium">{durationSec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="10"
                  step="0.5"
                  value={durationSec}
                  onChange={(e) => setDurationSec(parseFloat(e.target.value))}
                  className="w-full accent-indigo-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Intensity</span>
                  <span className="font-mono text-indigo-600 dark:text-indigo-400 font-medium">{motionIntensity}%</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="100"
                  step="5"
                  value={motionIntensity}
                  onChange={(e) => setMotionIntensity(parseInt(e.target.value, 10))}
                  className="w-full accent-indigo-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                />
              </div>
            </div>

            {/* Checkboxes */}
            <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={loopRequested}
                  onChange={(e) => setLoopRequested(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                />
                Seamless Loop Track
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={preserveProportions}
                  onChange={(e) => setPreserveProportions(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                />
                Preserve Aspect Proportions
              </label>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl font-medium text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 active:scale-[0.99] shadow-md shadow-indigo-500/20 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 transition-all"
              >
                {loading ? (
                  <>
                    <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Synthesizing Keyframe Trajectory...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Generate AI Motion Track (1 Credit)</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Live Interactive Preview & Keyframe Viewer */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Motion Simulator Preview
                </h3>
              </div>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
                Property: {targetProperty}
              </span>
            </div>

            {/* Visual Canvas Viewport */}
            <div className="relative w-full h-64 bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
              {/* Grid backdrop */}
              <div
                className="absolute inset-0 opacity-15"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #6366f1 1px, transparent 0)',
                  backgroundSize: '24px 24px'
                }}
              />

              {/* Target Animated Element */}
              <div
                className="relative flex flex-col items-center justify-center p-4 transition-transform ease-linear"
                style={{
                  transform: previewTransform,
                  willChange: 'transform'
                }}
              >
                <div className="h-20 w-20 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 shadow-xl shadow-indigo-500/30 flex items-center justify-center text-white font-bold text-lg border-2 border-white/20">
                  {targetProperty === 'camera_zoom' ? '🎥' : '✨'}
                </div>
                <span className="mt-2 text-xs font-mono text-indigo-200 bg-slate-900/80 px-2 py-0.5 rounded-md border border-slate-700">
                  Val: {typeof currentAnimValue === 'number' ? currentAnimValue.toFixed(1) : currentAnimValue}
                </span>
              </div>

              {/* Status pill overlay */}
              <div className="absolute top-3 right-3 text-xs font-mono bg-slate-900/90 text-slate-300 px-2.5 py-1 rounded-md border border-slate-800">
                {(playbackTimeMs / 1000).toFixed(2)}s / {(totalDurationMs / 1000).toFixed(2)}s
              </div>
            </div>

            {/* Playback Controls & Scrubber */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 transition-colors"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setPlaybackTimeMs(0)}
                  className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
                  title="Rewind"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                {/* Progress bar */}
                <div
                  className="flex-1 h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden cursor-pointer relative"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    setPlaybackTimeMs(ratio * totalDurationMs);
                  }}
                >
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all"
                    style={{ width: `${(playbackTimeMs / totalDurationMs) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Keyframe Table & Details */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Synthesized Keyframes ({keyframes.length})
                </span>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="text-xs flex items-center gap-1 text-slate-500 hover:text-indigo-600 transition-colors"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>

              <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-1.5 px-3">Time (ms)</th>
                      <th className="py-1.5 px-3">Value</th>
                      <th className="py-1.5 px-3">Easing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                    {keyframes.map((kf, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                        <td className="py-1.5 px-3">{kf.timeMs}ms</td>
                        <td className="py-1.5 px-3 font-semibold text-indigo-600 dark:text-indigo-400">{kf.value}</td>
                        <td className="py-1.5 px-3 text-slate-500">{currentResult?.result_payload?.easing || 'ease_in_out'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-wrap gap-2.5">
                {selectedProjectId && (
                  <Link
                    href={`/dashboard?studio=canvas&projectId=${selectedProjectId}`}
                    className="flex-1 py-2 px-3 text-center text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open in Studio Canvas</span>
                  </Link>
                )}
                {selectedProjectId && (
                  <Link
                    href={`/dashboard?studio=timeline&projectId=${selectedProjectId}`}
                    className="flex-1 py-2 px-3 text-center text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>Inspect Timeline Track</span>
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Mini Recent History */}
          {recentJobs.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Recent Synthesized Prompts
              </h4>
              <div className="space-y-2">
                {recentJobs.slice(0, 3).map((job) => (
                  <div
                    key={job.id}
                    onClick={() => setCurrentResult(job)}
                    className={`p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                      currentResult?.id === job.id
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-semibold text-slate-900 dark:text-white capitalize">
                        {job.animation_type?.replace('_', ' ') || 'Motion'}
                      </span>
                      <span className="text-slate-400 font-mono">
                        {new Date(job.requested_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 line-clamp-1">{job.prompt}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
