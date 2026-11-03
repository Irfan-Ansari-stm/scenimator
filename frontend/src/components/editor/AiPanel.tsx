'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  RotateCcw,
  Sparkles,
  Check,
  History,
  Bot,
  Play,
  Layers,
  Wand2,
  Film,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Section } from './Inputs';
import { Badge, Spinner, statusTone } from '../ui';
import { api, ApiError } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { cn, timeAgo } from '@/lib/utils';
import type { AiRequest } from '@/lib/types';

const SUGGESTIONS: Record<string, string[]> = {
  character: [
    'Make the character walk forward naturally',
    'Make the character wave hand excitedly',
    'Make the character jump with anticipatory crouch',
    'Subtle idle breathing and breathing sway',
  ],
  camera: [
    'Slowly zoom in on the hero subject',
    'Pan the camera smoothly across the scene',
    'Dynamic zoom-out to reveal the entire background',
  ],
  object: [
    'Bounce the object up and down with elastic impact',
    'Slide the object in smoothly from the left edge',
    'Subtle floating and gentle rotation wobble',
  ],
};

const CHARACTER_PRESETS = [
  { id: 'walk', label: 'Walk Cycle', prompt: 'Make the character walk forward with smooth cyclic footsteps', type: 'character_motion', style: 'natural' },
  { id: 'run', label: 'Sprint / Run', prompt: 'Fast energetic sprint motion with high knee lifts', type: 'character_motion', style: 'bouncy' },
  { id: 'jump', label: 'High Jump', prompt: 'Jump up with anticipation and land smoothly with knee bend', type: 'character_motion', style: 'bouncy' },
  { id: 'wave', label: 'Wave Hand', prompt: 'Friendly waving motion with hand and head nod', type: 'character_motion', style: 'natural' },
  { id: 'dance', label: 'Groove Dance', prompt: 'Rhythmic hip-hop dance swaying side to side to the beat', type: 'character_motion', style: 'elastic' },
  { id: 'idle', label: 'Idle Stance', prompt: 'Gentle idle breathing and subtle weight shift', type: 'character_motion', style: 'natural' },
  { id: 'camera_sweep', label: 'Camera Sweep', prompt: 'Slow cinematic camera pan and zoom into focus', type: 'camera_motion', style: 'natural' },
  { id: 'elastic_pop', label: 'Elastic Pop', prompt: 'Pop in with elastic overshoot scale and bounce into frame', type: 'object_motion', style: 'elastic' },
];

export function AiPanel() {
  const s = useEditor();
  const qc = useQueryClient();
  const o = s.objects.find((x) => x.id === s.selectedId);
  const pid = s.project!.id;

  const isChar = o?.object_type === 'character_part';
  const isCam = o?.object_type === 'camera';

  const [prompt, setPrompt] = useState('');
  const [type, setType] = useState<'character_motion' | 'camera_motion' | 'object_motion'>('object_motion');
  const [style, setStyle] = useState<'natural' | 'bouncy' | 'robotic' | 'elastic'>('natural');
  const [intensity, setIntensity] = useState(70);
  const [dur, setDur] = useState(5);
  const [keep, setKeep] = useState(true);
  const [loop, setLoop] = useState(false);
  const [auto, setAuto] = useState(true);
  const [last, setLast] = useState<AiRequest | null>(null);
  const [kept, setKept] = useState(true);

  const effType = isChar ? 'character_motion' : isCam ? 'camera_motion' : type;

  // History query
  const hist = useQuery({
    queryKey: ['ai', pid],
    queryFn: () => api.ai.list(pid, { limit: 12 }),
  });

  // Generate mutation
  const gen = useMutation({
    mutationFn: () =>
      api.ai.generate(pid, {
        prompt,
        objectId: auto ? o?.id : undefined,
        animationType: effType,
        motionStyle: style,
        motionIntensity: intensity,
        durationMs: dur * 1000,
        preserveProportions: keep,
        loopRequested: loop,
      }),
    onSuccess: async (r) => {
      setLast(r);
      setKept(false);
      await s.reloadAnim();
      qc.invalidateQueries({ queryKey: ['ai', pid] });
      qc.invalidateQueries({ queryKey: ['usage'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });

      // Automatically seek to start and play generated motion
      s.setTime(0);
      s.setPlaying(true);
      toast.success('AI animation generated! Previewing on canvas now.');
    },
    onError: (e) =>
      toast.error(
        e instanceof ApiError && e.status === 429
          ? `${e.message}`
          : e instanceof Error
          ? e.message
          : 'AI generation failed'
      ),
  });

  const discard = async () => {
    if (!last?.result_payload?.trackId) {
      setLast(null);
      return;
    }
    const t = Object.values(s.tracks)
      .flat()
      .find((x) => x.id === last.result_payload.trackId);
    if (t) await s.removeTrack(t.id);
    setLast(null);
    setKept(true);
    toast.info('Discarded generated motion keyframes');
  };

  const sug = SUGGESTIONS[isChar ? 'character' : isCam ? 'camera' : 'object'];
  const noTarget = auto && !o && effType !== 'camera_motion';

  return (
    <div className="pb-8 text-xs text-mist-200">
      {/* 1. PROMPT INPUT & SUGGESTIONS */}
      <Section
        title="AI Motion Prompt"
        right={<span className="text-[10px] text-mist-500">{prompt.length} / 2000</span>}
      >
        <div className="space-y-2">
          <textarea
            className="field-sm font-sans"
            rows={3}
            maxLength={2000}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Make the character walk forward smoothly with natural arm swings"
            aria-label="Animation prompt"
          />

          <div className="flex flex-wrap gap-1">
            {sug.map((x) => (
              <button
                key={x}
                type="button"
                className="rounded-full border border-ink-700 bg-ink-850 px-2 py-0.5 text-[10px] text-mist-300 hover:border-brand-500/50 hover:bg-ink-800 transition"
                onClick={() => setPrompt(x)}
              >
                {x}
              </button>
            ))}
          </div>
        </div>
      </Section>

      {/* 2. ONE-CLICK MOTION RECIPES */}
      <Section title="Quick Motion Presets">
        <p className="text-[10px] text-mist-500 mb-2">
          Pick a template to instantly fill prompt and motion parameters:
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {CHARACTER_PRESETS.map((cp) => (
            <button
              key={cp.id}
              type="button"
              className="flex items-center gap-1.5 rounded border border-ink-700 bg-ink-850 p-2 text-left hover:border-brand-500/50 hover:bg-ink-800 transition"
              onClick={() => {
                setPrompt(cp.prompt);
                setType(cp.type as any);
                setStyle(cp.style as any);
              }}
            >
              <Sparkles className="h-3 w-3 text-brand-400 shrink-0" />
              <span className="font-medium text-white truncate text-[11px]">{cp.label}</span>
            </button>
          ))}
        </div>
      </Section>

      {/* 3. GENERATION PARAMETERS */}
      <Section title="Motion Controls">
        <div className="space-y-3 text-xs">
          <label className="block">
            <span className="mb-0.5 block text-[11px] text-mist-400">Target Type</span>
            <select
              className="field-sm capitalize"
              value={effType}
              disabled={isChar || isCam}
              onChange={(e) => setType(e.target.value as any)}
            >
              <option value="character_motion">Character Motion</option>
              <option value="camera_motion">Camera Motion (Scene Viewport)</option>
              <option value="object_motion">Object / Vector Motion</option>
            </select>
          </label>

          <div>
            <span className="mb-1 block text-[11px] text-mist-400">Motion Style</span>
            <div className="grid grid-cols-4 gap-1">
              {(['natural', 'bouncy', 'robotic', 'elastic'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStyle(k)}
                  className={cn(
                    'rounded border py-1 capitalize text-[11px] font-medium transition',
                    style === k
                      ? 'border-brand-400 bg-brand-500/20 text-white'
                      : 'border-ink-700 bg-ink-850 hover:bg-ink-800 text-mist-400'
                  )}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <div className="flex justify-between text-[11px] text-mist-400 mb-0.5">
              <span>Motion Intensity</span>
              <span className="font-mono text-white">{intensity}%</span>
            </div>
            <input
              type="range"
              className="w-full accent-brand-500"
              min={0}
              max={100}
              value={intensity}
              onChange={(e) => setIntensity(+e.target.value)}
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-[11px] text-mist-400 mb-0.5">
              <span>Animation Duration</span>
              <span className="font-mono text-white">{dur}s</span>
            </div>
            <input
              type="range"
              className="w-full accent-brand-500"
              min={1}
              max={30}
              value={dur}
              onChange={(e) => setDur(+e.target.value)}
            />
          </label>

          <div className="space-y-1.5 pt-1 border-t border-ink-800">
            <label className="flex items-center justify-between text-[11px] cursor-pointer">
              <span className="text-mist-300">Auto-target active selection</span>
              <input
                type="checkbox"
                className="accent-brand-500 rounded"
                checked={auto}
                onChange={(e) => setAuto(e.target.checked)}
              />
            </label>

            <label className="flex items-center justify-between text-[11px] cursor-pointer">
              <span className="text-mist-300">Loop generated motion curves</span>
              <input
                type="checkbox"
                className="accent-brand-500 rounded"
                checked={loop}
                onChange={(e) => setLoop(e.target.checked)}
              />
            </label>

            <label className="flex items-center justify-between text-[11px] cursor-pointer">
              <span className="text-mist-300">Preserve character proportions</span>
              <input
                type="checkbox"
                className="accent-brand-500 rounded"
                checked={keep}
                onChange={(e) => setKeep(e.target.checked)}
              />
            </label>
          </div>
        </div>
      </Section>

      {/* 4. GENERATION TRIGGER & PREVIEW BANNER */}
      <div className="space-y-2 px-3 py-3">
        {noTarget && (
          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 p-2 rounded">
            Select an object on the canvas first, or switch to Camera Motion.
          </p>
        )}

        <button
          className="btn-primary w-full py-2 flex items-center justify-center gap-1.5 font-medium shadow-md"
          disabled={!prompt.trim() || gen.isPending}
          onClick={() => gen.mutate()}
        >
          {gen.isPending ? (
            <>
              <Spinner />
              <span>Synthesizing motion curves...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Generate AI Animation</span>
            </>
          )}
        </button>

        {gen.isError && (
          <button className="btn-ghost w-full py-1.5" onClick={() => gen.mutate()}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Try again</span>
          </button>
        )}

        {/* Live Preview Feedback Banner */}
        {last && !kept && (
          <div className="rounded-lg border border-brand-400/40 bg-brand-500/10 p-3 text-xs space-y-2 animate-in fade-in">
            <div className="flex items-center justify-between font-medium text-white">
              <span className="flex items-center gap-1.5 text-brand-300">
                <Play className="h-3.5 w-3.5" />
                Previewing Motion
              </span>
              <span className="text-[10px] font-mono text-mist-400">{dur}s segment</span>
            </div>

            <p className="text-[11px] text-mist-300">
              Motion curves applied to timeline. Keep this animation or tweak?
            </p>

            <div className="flex gap-1.5">
              <button
                className="btn-primary !py-1 flex-1 text-xs flex items-center justify-center gap-1"
                onClick={() => {
                  setKept(true);
                  toast.success('Kept animation. Fine-tune in the Animate tab.');
                }}
              >
                <Check className="h-3 w-3" />
                <span>Keep</span>
              </button>
              <button
                className="btn-ghost !py-1 flex-1 text-xs flex items-center justify-center gap-1 border border-ink-700"
                onClick={async () => {
                  await discard();
                  gen.mutate();
                }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>Regenerate</span>
              </button>
              <button
                className="btn-ghost !py-1 text-xs text-bad hover:bg-bad/10"
                onClick={discard}
              >
                Discard
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. GENERATION HISTORY */}
      <Section
        title="Generation History"
        right={<History className="h-3.5 w-3.5 text-mist-500" />}
      >
        {!hist.data?.length ? (
          <p className="text-[11px] text-mist-500">
            No animations generated for this project yet. Enter a prompt above to start.
          </p>
        ) : (
          <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {hist.data.map((r) => (
              <li
                key={r.id}
                className="rounded-lg border border-ink-800 bg-ink-950 p-2 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                  <span className="text-[10px] text-mist-500">{timeAgo(r.requested_at)}</span>
                </div>
                <p className="text-[11px] text-mist-300 line-clamp-2">{r.prompt}</p>
                {r.error_message && <p className="text-bad text-[10px]">{r.error_message}</p>}
                <button
                  type="button"
                  className="text-[10px] text-brand-300 hover:text-brand-200 underline block pt-0.5"
                  onClick={() => {
                    setPrompt(r.prompt);
                    if (r.animation_type) setType(r.animation_type as any);
                    if (r.motion_style) setStyle(r.motion_style as any);
                  }}
                >
                  Reuse Prompt & Parameters
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
