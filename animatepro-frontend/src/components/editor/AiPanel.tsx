'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Sparkles, Check, History } from 'lucide-react';
import { toast } from 'sonner';
import { Section } from './Inputs';
import { Badge, Spinner, statusTone } from '../ui';
import { api, ApiError } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { cn, timeAgo } from '@/lib/utils';
import type { AiRequest } from '@/lib/types';

const SUGGEST: Record<string, string[]> = {
  character: ['Make the character walk forward', 'Make the character wave hand', 'Make the character jump with excitement'],
  camera: ['Slowly zoom in on the camera', 'Pan the camera across the scene', 'Zoom out to reveal the whole scene'],
  object: ['Bounce the object up and down', 'Slide the object in from the left', 'Add subtle floating motion'],
};
export function AiPanel() {
  const s = useEditor(); const qc = useQueryClient(); const o = s.objects.find((x) => x.id === s.selectedId); const pid = s.project!.id;
  const isChar = o?.object_type === 'character_part'; const isCam = o?.object_type === 'camera';
  const [prompt, setPrompt] = useState(''); const [type, setType] = useState<'character_motion' | 'camera_motion' | 'object_motion'>('object_motion'); const [style, setStyle] = useState<'natural' | 'bouncy' | 'robotic' | 'elastic'>('natural');
  const [intensity, setIntensity] = useState(70); const [dur, setDur] = useState(5); const [keep, setKeep] = useState(true); const [loop, setLoop] = useState(false); const [auto, setAuto] = useState(true); const [last, setLast] = useState<AiRequest | null>(null); const [kept, setKept] = useState(true);
  const effType = isChar ? 'character_motion' : isCam ? 'camera_motion' : type;
  const hist = useQuery({ queryKey: ['ai', pid], queryFn: () => api.ai.list(pid, { limit: 10 }) });
  const gen = useMutation({
    mutationFn: () => api.ai.generate(pid, { prompt, objectId: auto ? o?.id : undefined, animationType: effType, motionStyle: style, motionIntensity: intensity, durationMs: dur * 1000, preserveProportions: keep, loopRequested: loop }),
    onSuccess: async (r) => { setLast(r); setKept(false); await s.reloadAnim(); qc.invalidateQueries({ queryKey: ['ai', pid] }); qc.invalidateQueries({ queryKey: ['usage'] }); qc.invalidateQueries({ queryKey: ['notifications'] }); s.setTime(0); s.setPlaying(true); toast.success('Animation generated. Previewing now.'); },
    onError: (e) => toast.error(e instanceof ApiError && e.status === 429 ? `${e.message}` : e instanceof Error ? e.message : 'Generation failed'),
  });
  const discard = async () => {
    if (!last?.result_payload?.trackId) return setLast(null);
    const t = Object.values(s.tracks).flat().find((x) => x.id === last.result_payload.trackId); if (t) await s.removeTrack(t.id); setLast(null); setKept(true); toast('Generated keyframes removed');
  };
  const sug = SUGGEST[isChar ? 'character' : isCam ? 'camera' : 'object'];
  const noTarget = auto && !o && effType !== 'camera_motion';
  return (
    <div>
      <Section title="Describe the motion" right={<span className="text-[11px] text-mist-700">{prompt.length}/2000</span>}>
        <textarea className="field-sm" rows={4} maxLength={2000} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g. Make the character walk forward naturally" aria-label="Animation prompt" />
        <div className="mt-2 flex flex-wrap gap-1">{sug.map((x) => <button key={x} className="rounded-full border border-ink-600 px-2 py-0.5 text-[11px] text-mist-300 hover:bg-ink-700" onClick={() => setPrompt(x)}>{x}</button>)}</div>
      </Section>
      <Section title="Controls">
        <div className="space-y-3 text-xs">
          <label className="block"><span className="label">Animation type</span><select className="field-sm" value={effType} disabled={isChar || isCam} onChange={(e) => setType(e.target.value as any)}><option value="character_motion">Character motion</option><option value="camera_motion">Camera motion</option><option value="object_motion">Object motion</option></select></label>
          <div><span className="label">Motion style</span><div className="grid grid-cols-4 gap-1">{(['natural', 'bouncy', 'robotic', 'elastic'] as const).map((k) => <button key={k} onClick={() => setStyle(k)} className={cn('rounded border py-1 capitalize', style === k ? 'border-brand-400 bg-brand-500/15' : 'border-ink-600')}>{k}</button>)}</div></div>
          <label className="block"><span className="label flex justify-between"><span>Motion intensity</span><span>{intensity}</span></span><input type="range" className="w-full" min={0} max={100} value={intensity} onChange={(e) => setIntensity(+e.target.value)} /></label>
          <label className="block"><span className="label flex justify-between"><span>Duration</span><span>{dur}s</span></span><input type="range" className="w-full" min={1} max={30} value={dur} onChange={(e) => setDur(+e.target.value)} /></label>
          {[['Auto-generate keyframes on selected object', auto, setAuto], ['Preserve character proportions', keep, setKeep], ['Loop animation', loop, setLoop]].map(([l, v, f]: any) => <label key={l} className="flex items-center justify-between"><span>{l}</span><input type="checkbox" className="accent-brand-500" checked={v} onChange={(e) => f(e.target.checked)} /></label>)}
        </div>
      </Section>
      <div className="space-y-2 px-3 py-3">
        {noTarget && <p className="text-[11px] text-key-400">Select an object first, or turn off auto-generate to only record the request.</p>}
        <button className="btn-primary w-full" disabled={!prompt.trim() || gen.isPending} onClick={() => gen.mutate()}>{gen.isPending ? <><Spinner />Generating…</> : <><Sparkles className="h-4 w-4" />Generate animation</>}</button>
        {gen.isError && <button className="btn-ghost w-full" onClick={() => gen.mutate()}><RotateCcw className="h-4 w-4" />Try again</button>}
        {last && !kept && (
          <div className="rounded-lg border border-brand-400/40 bg-brand-500/10 p-3 text-xs"><p className="mb-2 font-medium">Preview ready. Keep this motion?</p>
            <div className="flex gap-2"><button className="btn-primary !py-1 flex-1" onClick={() => { setKept(true); toast.success('Kept. Edit it in the Animate tab.'); }}><Check className="h-3.5 w-3.5" />Keep</button><button className="btn-ghost !py-1 flex-1" onClick={async () => { await discard(); gen.mutate(); }}><RotateCcw className="h-3.5 w-3.5" />Regenerate</button><button className="btn-ghost !py-1" onClick={discard}>Discard</button></div></div>)}
      </div>
      <Section title="Recent generations" right={<History className="h-3.5 w-3.5 text-mist-500" />}>
        {!hist.data?.length ? <p className="text-xs text-mist-500">Nothing generated for this project yet.</p> : <ul className="space-y-1.5">{hist.data.map((r) => <li key={r.id} className="rounded border border-ink-700 p-2 text-xs"><div className="flex items-center justify-between"><Badge tone={statusTone(r.status)}>{r.status}</Badge><span className="text-mist-700">{timeAgo(r.requested_at)}</span></div><p className="mt-1 line-clamp-2">{r.prompt}</p>{r.error_message && <p className="text-bad">{r.error_message}</p>}<button className="mt-1 text-brand-300 underline" onClick={() => setPrompt(r.prompt)}>Reuse prompt</button></li>)}</ul>}
      </Section>
    </div>
  );
}
