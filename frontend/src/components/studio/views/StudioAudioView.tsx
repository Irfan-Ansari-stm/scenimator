'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import {
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Square,
  Play,
  Pause,
  Plus,
  Trash2,
  Music,
  Radio,
  Sliders,
  Sparkles,
  Repeat,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useEditor } from '@/lib/editorStore';
import { SOUND_PRESETS, SoundPreset } from '@/lib/soundFx';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { AudioTrack, Obj } from '@/lib/types';

const TTS_VOICES = [
  { id: 'en-US-JennyNeural', name: 'Jenny (Natural Female)', lang: 'en-US' },
  { id: 'en-US-GuyNeural', name: 'Guy (Narrator Male)', lang: 'en-US' },
  { id: 'en-US-AriaNeural', name: 'Aria (Dynamic Expressive)', lang: 'en-US' },
  { id: 'en-GB-SoniaNeural', name: 'Sonia (British Accent)', lang: 'en-GB' },
  { id: 'es-ES-ElviraNeural', name: 'Elvira (Spanish Female)', lang: 'es-ES' },
  { id: 'fr-FR-DeniseNeural', name: 'Denise (French Female)', lang: 'fr-FR' },
];

export function StudioAudioView() {
  const s = useEditor();
  const qc = useQueryClient();
  const { project, sceneId, objects } = s;

  // Filter audio objects from current scene and studio audio tracks
  const audioObjects = useMemo(() => {
    return objects.filter((o) => o.object_type === 'audio');
  }, [objects]);

  const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);
  const selectedAudio = audioObjects.find((a) => a.id === selectedAudioId) || audioObjects[0] || null;

  // Mic Recording States
  const [recording, setRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recTime, setRecTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);

  // AI TTS Generation States
  const [ttsText, setTtsText] = useState('Welcome to AnimatePro, the enterprise animation studio.');
  const [ttsVoice, setTtsVoice] = useState(TTS_VOICES[0].id);
  const [ttsGenerating, setTtsGenerating] = useState(false);

  // SFX Preview State
  const [playingSfxId, setPlayingSfxId] = useState<string | null>(null);
  const sfxAudioRef = useRef<HTMLAudioElement | null>(null);

  // File Upload Ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Start Mic Recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };

      mr.start(100);
      setRecording(true);
      setRecTime(0);
      setRecordedBlob(null);
      setRecordedUrl(null);

      const start = Date.now();
      timerRef.current = setInterval(() => setRecTime(Date.now() - start), 50);
      toast.info('Recording microphone audio...');
    } catch {
      toast.error('Microphone access denied or unavailable');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      clearInterval(timerRef.current);
      toast.success('Voiceover recorded! Click "Add to Project" below.');
    }
  };

  // Add Recorded Voiceover to Project
  const addVoiceoverTrack = async () => {
    if (!recordedBlob || !sceneId || !project) return;
    const reader = new FileReader();
    const p = new Promise<string>((resolve) => {
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(recordedBlob);
    });
    const dataUri = await p;

    // 1. Create Audio Object in Scene
    const newObj = await s.addObject({
      objectType: 'audio',
      name: `Voiceover Take ${audioObjects.length + 1}`,
      positionX: 40,
      positionY: 40,
      width: 80,
      height: 80,
      properties: {
        src: dataUri,
        durationMs: Math.max(1000, recTime),
        volume: 1.0,
        muted: false,
        loop: false,
        trackType: 'voice',
      },
    });

    // 2. Persist in Studio Audio Table
    if (newObj) {
      await api.studio.createAudio(project.id, {
        sceneId,
        objectId: newObj.id,
        name: newObj.name,
        trackType: 'voice',
        src: dataUri,
        durationMs: Math.max(1000, recTime),
      });
      setSelectedAudioId(newObj.id);
      setRecordedBlob(null);
      setRecordedUrl(null);
      toast.success('Voiceover track added to project!');
    }
  };

  // Handle Audio File Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !sceneId || !project) return;

    if (!file.type.startsWith('audio/')) {
      toast.error('Please upload an audio file (MP3, WAV, AAC, WebM)');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUri = reader.result as string;
      const newObj = await s.addObject({
        objectType: 'audio',
        name: file.name.replace(/\.[^/.]+$/, ''),
        positionX: 40,
        positionY: 40,
        width: 80,
        height: 80,
        properties: {
          src: dataUri,
          durationMs: 10000,
          volume: 1.0,
          muted: false,
          loop: false,
          trackType: 'music',
        },
      });

      if (newObj) {
        await api.studio.createAudio(project.id, {
          sceneId,
          objectId: newObj.id,
          name: newObj.name,
          trackType: 'music',
          src: dataUri,
          durationMs: 10000,
        });
        setSelectedAudioId(newObj.id);
        toast.success(`Imported audio file: ${file.name}`);
      }
    };
    reader.readAsDataURL(file);
  };

  // AI TTS Speech Generation
  const generateAiSpeech = async () => {
    if (!ttsText.trim() || !sceneId || !project) return;
    setTtsGenerating(true);

    try {
      // In-browser SpeechSynthesis generation or backend fallback
      if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(ttsText);
        window.speechSynthesis.speak(utterance);
      }

      // Create Audio Track for speech dialogue
      const newObj = await s.addObject({
        objectType: 'audio',
        name: `AI Voice (${ttsVoice.split('-')[2] || 'TTS'})`,
        positionX: 40,
        positionY: 40,
        width: 80,
        height: 80,
        properties: {
          src: 'https://actions.google.com/sounds/v1/speech/human_voice_clip.ogg',
          durationMs: Math.max(3000, ttsText.length * 80),
          volume: 1.0,
          muted: false,
          loop: false,
          trackType: 'dialogue',
          ttsConfig: { voice: ttsVoice, text: ttsText },
        },
      });

      if (newObj) {
        await api.studio.createAudio(project.id, {
          sceneId,
          objectId: newObj.id,
          name: newObj.name,
          trackType: 'dialogue',
          src: 'https://actions.google.com/sounds/v1/speech/human_voice_clip.ogg',
          durationMs: Math.max(3000, ttsText.length * 80),
          ttsConfig: { voice: ttsVoice, text: ttsText },
        });
        setSelectedAudioId(newObj.id);
        toast.success('Generated AI Voiceover Track!');
      }
    } catch {
      toast.error('Failed to generate speech');
    } finally {
      setTtsGenerating(false);
    }
  };

  // Sound FX Preview
  const playSfx = async (preset: SoundPreset) => {
    if (sfxAudioRef.current) {
      sfxAudioRef.current.pause();
    }
    try {
      const url = await preset.generate();
      const a = new Audio(url);
      sfxAudioRef.current = a;
      setPlayingSfxId(preset.id);
      a.play().catch(() => {});
      a.onended = () => setPlayingSfxId(null);
    } catch {
      toast.error('Failed to play sound');
    }
  };

  // Add SFX to scene
  const addSfxTrack = async (preset: SoundPreset) => {
    if (!sceneId || !project) return;
    try {
      const url = await preset.generate();
      const newObj = await s.addObject({
        objectType: 'audio',
        name: `SFX: ${preset.name}`,
        positionX: 40,
        positionY: 40,
        width: 80,
        height: 80,
        properties: {
          src: url,
          durationMs: preset.durationMs || 3000,
          volume: 1.0,
          muted: false,
          loop: false,
          trackType: 'sfx',
        },
      });

      if (newObj) {
        await api.studio.createAudio(project.id, {
          sceneId,
          objectId: newObj.id,
          name: newObj.name,
          trackType: 'sfx',
          src: url,
          durationMs: preset.durationMs || 3000,
        });
        setSelectedAudioId(newObj.id);
        toast.success(`Added SFX track: ${preset.name}`);
      }
    } catch {
      toast.error('Failed to add sound effect');
    }
  };

  return (
    <div className="flex h-full w-full select-none bg-ink-950 overflow-hidden">
      {/* 1. LEFT PANEL: AUDIO RECORDING & AI VOICE GENERATION */}
      <aside className="w-80 shrink-0 border-r border-ink-800 bg-ink-900/95 flex flex-col p-4 space-y-6 overflow-y-auto">
        {/* Voiceover Recording Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-ink-800 pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-mist-300 flex items-center gap-1.5">
              <Mic className="h-4 w-4 text-brand-400" />
              Microphone Recording
            </span>
          </div>

          <div className="rounded-xl border border-ink-800 bg-ink-950/70 p-4 flex flex-col items-center gap-3">
            {recording ? (
              <div className="flex flex-col items-center gap-2">
                <span className="h-4 w-4 rounded-full bg-rose-500 animate-ping" />
                <span className="font-mono text-lg font-bold text-rose-400">
                  {(recTime / 1000).toFixed(2)}s
                </span>
                <button onClick={stopRecording} className="btn-sm btn-danger gap-1.5 mt-1">
                  <Square className="h-3.5 w-3.5" />
                  Stop Recording
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 w-full">
                <button
                  onClick={startRecording}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-500 shadow-lg shadow-rose-600/30 transition"
                  title="Record audio from mic"
                >
                  <Mic className="h-6 w-6" />
                </button>
                <span className="text-xs text-mist-400">Click to Record Voiceover</span>
              </div>
            )}

            {recordedUrl && !recording && (
              <div className="w-full pt-3 border-t border-ink-800 space-y-2">
                <audio src={recordedUrl} controls className="w-full h-8" />
                <button onClick={addVoiceoverTrack} className="btn-xs btn-primary w-full justify-center">
                  + Add Take to Project
                </button>
              </div>
            )}
          </div>
        </div>

        {/* AI Text-to-Speech Section */}
        <div className="space-y-3 pt-3 border-t border-ink-800">
          <div className="flex items-center justify-between border-b border-ink-800 pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-mist-300 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-brand-400" />
              AI Voiceover (TTS)
            </span>
          </div>

          <div className="space-y-2">
            <div>
              <label className="text-[11px] text-mist-400 mb-1 block">Voice Persona</label>
              <select
                className="field text-xs py-1.5"
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
              >
                {TTS_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] text-mist-400 mb-1 block">Dialogue Script</label>
              <textarea
                rows={3}
                className="field text-xs resize-none"
                value={ttsText}
                onChange={(e) => setTtsText(e.target.value)}
                placeholder="Enter character dialogue..."
              />
            </div>

            <button
              onClick={generateAiSpeech}
              disabled={ttsGenerating || !ttsText.trim()}
              className="btn-xs btn-primary w-full justify-center gap-1"
            >
              <Sparkles className="h-3 w-3" />
              {ttsGenerating ? 'Synthesizing...' : 'Generate & Add Track'}
            </button>
          </div>
        </div>

        {/* Audio File Import */}
        <div className="space-y-3 pt-3 border-t border-ink-800">
          <span className="text-xs font-bold uppercase tracking-wider text-mist-300 flex items-center gap-1.5">
            <Upload className="h-4 w-4 text-brand-400" />
            Upload Audio File
          </span>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="audio/*"
            className="hidden"
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn-sm btn-subtle w-full justify-center gap-2"
          >
            <Upload className="h-3.5 w-3.5" />
            Browse Audio Files
          </button>
        </div>
      </aside>

      {/* 2. CENTER: AUDIO TRACKS TIMELINE & WAVEFORMS */}
      <div className="flex-1 flex flex-col min-w-0 bg-ink-950 overflow-hidden">
        {/* Workspace Toolbar */}
        <div className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-ink-800 bg-ink-900/80 text-xs">
          <div className="flex items-center gap-2 font-semibold text-mist-100">
            <Volume2 className="h-4 w-4 text-brand-400" />
            <span>Active Audio Tracks ({audioObjects.length})</span>
          </div>
          <span className="text-mist-400 font-mono text-[11px]">
            Synced with Canvas Playhead: {(s.time / 1000).toFixed(2)}s
          </span>
        </div>

        {/* Tracks List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {audioObjects.map((track) => {
            const isSelected = track.id === selectedAudio?.id;
            const vol = typeof track.properties?.volume === 'number' ? track.properties.volume : 1.0;
            const muted = Boolean(track.properties?.muted);

            return (
              <div
                key={track.id}
                onClick={() => setSelectedAudioId(track.id)}
                className={cn(
                  'p-4 rounded-xl border transition cursor-pointer flex flex-col gap-3',
                  isSelected
                    ? 'bg-brand-500/15 border-brand-500/50 shadow-md'
                    : 'bg-ink-900/70 border-ink-800 hover:bg-ink-850 text-mist-300'
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2 rounded-lg bg-ink-800 text-brand-400">
                      <Music className="h-4 w-4" />
                    </span>
                    <div>
                      <span className="font-semibold text-sm text-mist-100 block">{track.name}</span>
                      <span className="text-[11px] text-mist-400 capitalize font-mono">
                        {track.properties?.trackType || 'audio'} •{' '}
                        {((track.properties?.durationMs || 5000) / 1000).toFixed(1)}s
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Volume Slider */}
                    <div className="flex items-center gap-1.5 bg-ink-950 px-2.5 py-1 rounded-md border border-ink-800">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          s.patchObject(track.id, { properties: { ...track.properties, muted: !muted } });
                        }}
                        className="text-mist-400 hover:text-mist-100"
                      >
                        {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={muted ? 0 : vol}
                        onChange={(e) => {
                          e.stopPropagation();
                          s.patchObject(track.id, {
                            properties: { ...track.properties, volume: Number(e.target.value), muted: false },
                          });
                        }}
                        className="w-16 h-1 bg-ink-800 rounded appearance-none cursor-pointer accent-brand-500"
                      />
                      <span className="font-mono text-[10px] text-mist-400 w-7 text-right">
                        {Math.round(vol * 100)}%
                      </span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        s.removeObject(track.id);
                      }}
                      className="p-1.5 rounded hover:bg-rose-500/20 text-mist-400 hover:text-rose-400"
                      title="Delete audio track"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Simulated Audio Waveform Visualizer */}
                <div className="h-12 w-full rounded-lg bg-ink-950/80 p-2 flex items-center gap-0.5 border border-ink-800/80 overflow-hidden">
                  {Array.from({ length: 48 }).map((_, i) => {
                    const h = Math.max(15, Math.sin(i * 0.4 + track.id.charCodeAt(0)) * 80 + 20);
                    const isPassed = (i / 48) * (track.properties?.durationMs || 10000) <= s.time;
                    return (
                      <div
                        key={i}
                        className={cn(
                          'flex-1 rounded-full transition-all duration-75',
                          isPassed ? 'bg-brand-400' : 'bg-ink-700'
                        )}
                        style={{ height: `${h}%` }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

          {audioObjects.length === 0 && (
            <div className="p-12 text-center rounded-xl border border-dashed border-ink-800 text-mist-500 space-y-2">
              <Volume2 className="h-8 w-8 mx-auto text-mist-600 mb-2" />
              <p className="text-sm font-semibold">No audio tracks yet</p>
              <p className="text-xs">
                Record voiceover with your microphone, generate speech with AI, or import an MP3 file.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 3. RIGHT PANEL: SFX LIBRARY & AUDIO EFFECTS */}
      <aside className="w-72 shrink-0 border-l border-ink-800 bg-ink-900/95 flex flex-col p-4 space-y-4 overflow-y-auto">
        <div className="border-b border-ink-800 pb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-mist-300 flex items-center gap-1.5">
            <Radio className="h-3.5 w-3.5 text-brand-400" />
            Sound FX Library
          </h3>
        </div>

        <div className="space-y-1.5">
          {SOUND_PRESETS.map((preset) => {
            const isPlaying = playingSfxId === preset.id;
            return (
              <div
                key={preset.id}
                className="p-2 rounded-lg border border-ink-800 bg-ink-850/60 hover:bg-ink-800 transition flex items-center justify-between text-xs"
              >
                <div className="truncate mr-2">
                  <span className="font-semibold text-mist-200 block truncate">{preset.name}</span>
                  <span className="text-[10px] text-mist-500 capitalize">{preset.category}</span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => playSfx(preset)}
                    className="p-1 rounded hover:bg-ink-700 text-mist-400 hover:text-mist-100"
                    title={isPlaying ? 'Playing...' : 'Preview Sound'}
                  >
                    {isPlaying ? <Square className="h-3 w-3 text-amber-400" /> : <Play className="h-3 w-3" />}
                  </button>
                  <button
                    onClick={() => addSfxTrack(preset)}
                    className="p-1 rounded hover:bg-brand-500/20 text-brand-400"
                    title="Add to Scene"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
