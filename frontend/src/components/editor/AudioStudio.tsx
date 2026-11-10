'use client';

import { useEffect, useRef, useState } from 'react';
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
  Repeat
} from 'lucide-react';
import { toast } from 'sonner';
import { useEditor, valueAt } from '@/lib/editorStore';
import { useUI } from '@/lib/uiStore';
import { SOUND_PRESETS, SoundPreset } from '@/lib/soundFx';
import { cn } from '@/lib/utils';
import type { Obj } from '@/lib/types';

export function AudioStudio() {
  const s = useEditor();
  const ui = useUI();
  const { objects, selectedId, time } = s;

  // Filter audio objects in current scene
  const audioTracks = objects.filter((o) => o.object_type === 'audio');

  // Mic Recording States
  const [recording, setRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recTime, setRecTime] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Sound FX previewing
  const [playingSfxId, setPlayingSfxId] = useState<string | null>(null);
  const sfxAudioRef = useRef<HTMLAudioElement | null>(null);

  // Start Voiceover Recording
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
        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedUrl(url);
        // Stop all mic tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      mr.start(100);
      setRecording(true);
      setRecTime(0);
      setRecordedUrl(null);
      setRecordedBlob(null);

      const startTime = Date.now();
      timerRef.current = setInterval(() => {
        setRecTime(Date.now() - startTime);
      }, 50);

      toast.info('Recording voiceover... Speak into microphone');
    } catch (err) {
      toast.error('Microphone access denied or not available');
    }
  };

  // Stop Recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      clearInterval(timerRef.current);
    }
  };

  // Toggle playback of recorded voiceover
  const togglePreviewRecorded = () => {
    if (!recordedUrl) return;
    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio(recordedUrl);
      previewAudioRef.current.onended = () => setPreviewPlaying(false);
    }
    if (previewPlaying) {
      previewAudioRef.current.pause();
      setPreviewPlaying(false);
    } else {
      previewAudioRef.current.src = recordedUrl;
      previewAudioRef.current.play();
      setPreviewPlaying(true);
    }
  };

  // Add recorded voiceover into project
  const handleAddVoiceoverToScene = async () => {
    if (!recordedBlob || !recordedUrl) return;
    const dur = Math.max(1000, recTime);

    // Convert blob to base64 Data URL so it saves persistently
    const reader = new FileReader();
    reader.readAsDataURL(recordedBlob);
    reader.onloadend = async () => {
      const dataUri = reader.result as string;
      const audioObj = await s.addObject({
        objectType: 'audio',
        name: `Voiceover ${(audioTracks.length + 1)}`,
        width: 80,
        height: 60,
        positionX: 30,
        positionY: 30,
        properties: {
          src: dataUri,
          durationMs: dur,
          volume: 1,
          muted: false,
          loop: false,
          category: 'voiceover',
        },
      });

      if (audioObj) {
        s.select(audioObj.id);
        setRecordedBlob(null);
        setRecordedUrl(null);
        setRecTime(0);
        toast.success('Voiceover track added to timeline!');
      }
    };
  };

  // Preview built-in sound effect
  const handlePreviewSfx = async (preset: SoundPreset) => {
    try {
      if (playingSfxId === preset.id && sfxAudioRef.current) {
        sfxAudioRef.current.pause();
        setPlayingSfxId(null);
        return;
      }
      setPlayingSfxId(preset.id);
      const url = await preset.generate();
      if (!sfxAudioRef.current) {
        sfxAudioRef.current = new Audio();
      }
      sfxAudioRef.current.src = url;
      sfxAudioRef.current.onended = () => setPlayingSfxId(null);
      sfxAudioRef.current.play();
    } catch {
      setPlayingSfxId(null);
    }
  };

  // Insert built-in sound effect into scene
  const handleAddSfxToScene = async (preset: SoundPreset) => {
    try {
      const url = await preset.generate();
      const audioObj = await s.addObject({
        objectType: 'audio',
        name: preset.name,
        width: 80,
        height: 60,
        positionX: 30,
        positionY: 30,
        properties: {
          src: url,
          durationMs: preset.durationMs,
          volume: 1,
          muted: false,
          loop: preset.category === 'music',
          category: preset.category,
        },
      });
      if (audioObj) {
        s.select(audioObj.id);
        toast.success(`Added "${preset.name}" to audio tracks!`);
      }
    } catch {
      toast.error('Failed to insert audio track');
    }
  };

  // Adjust volume of an audio object
  const handleVolumeChange = async (objId: string, vol: number) => {
    const obj = objects.find((o) => o.id === objId);
    if (!obj) return;
    await s.patchObject(objId, {
      properties: { ...obj.properties, volume: vol },
    });
  };

  // Toggle mute of an audio object
  const handleToggleMute = async (objId: string) => {
    const obj = objects.find((o) => o.id === objId);
    if (!obj) return;
    await s.patchObject(objId, {
      properties: { ...obj.properties, muted: !obj.properties?.muted },
    });
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto p-3 space-y-4 text-xs select-none">
      {/* Module Header */}
      <div className="flex items-center justify-between pb-2 border-b border-ink-700">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <Volume2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-semibold text-mist-100">Audio Studio</h3>
            <p className="text-[10px] text-mist-400">Voiceover & Sound FX Tracks</p>
          </div>
        </div>
        <span className="text-[10px] text-emerald-400 font-mono">
          {audioTracks.length} Active Tracks
        </span>
      </div>

      {/* 1. Live Voiceover Recorder */}
      <div className="rounded-lg border border-ink-700 bg-ink-800/80 p-3 space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-medium text-mist-200 flex items-center gap-1.5">
            <Mic className="h-3.5 w-3.5 text-emerald-400" />
            Live Voiceover Recorder
          </label>
          <span className="font-mono text-xs text-mist-300">
            {(recTime / 1000).toFixed(1)}s
          </span>
        </div>

        {/* Recording Visualizer bar */}
        <div className="h-7 w-full rounded bg-ink-950 flex items-center justify-center px-2 relative overflow-hidden">
          {recording ? (
            <div className="flex items-center gap-1 animate-pulse">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
              <span className="text-[11px] font-medium text-red-400">Recording microphone audio...</span>
            </div>
          ) : recordedUrl ? (
            <div className="flex items-center gap-2 text-emerald-400 text-[11px]">
              <Radio className="h-3.5 w-3.5" />
              <span>Voiceover take ready ({(recTime / 1000).toFixed(1)}s)</span>
            </div>
          ) : (
            <span className="text-[11px] text-mist-500">Ready to record mic audio</span>
          )}
        </div>

        {/* Recording Action Buttons */}
        <div className="flex items-center gap-2">
          {!recording ? (
            <button
              onClick={startRecording}
              className="flex-1 btn-primary !bg-red-600 hover:!bg-red-500 !py-1.5 text-[11px]"
            >
              <Mic className="h-3.5 w-3.5 mr-1" />
              Record Voiceover
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="flex-1 btn-primary !bg-amber-600 hover:!bg-amber-500 !py-1.5 text-[11px]"
            >
              <Square className="h-3 w-3 mr-1 fill-current" />
              Stop Recording
            </button>
          )}

          {recordedUrl && (
            <>
              <button
                onClick={togglePreviewRecorded}
                className="btn-ghost border border-ink-600 !p-1.5"
                title="Preview take"
              >
                {previewPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                onClick={handleAddVoiceoverToScene}
                className="btn-key !py-1.5 text-[11px]"
                title="Add to project"
              >
                <Plus className="h-3 w-3 mr-1" />
                Add to Scene
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2. Royalty-Free Sound FX & Music Library */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-medium text-mist-300 flex items-center gap-1.5">
            <Music className="h-3.5 w-3.5 text-brand-400" />
            Sound FX & Loops Library
          </label>
          <span className="text-[10px] text-mist-500">Synthesized / CC0</span>
        </div>

        <div className="space-y-1.5">
          {SOUND_PRESETS.map((preset) => {
            const isPlaying = playingSfxId === preset.id;
            return (
              <div
                key={preset.id}
                className="flex items-center justify-between rounded-lg border border-ink-700 bg-ink-800/80 p-2 hover:border-ink-600 transition-colors"
              >
                <div className="flex items-center gap-2 truncate">
                  <button
                    onClick={() => handlePreviewSfx(preset)}
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors',
                      isPlaying
                        ? 'bg-brand-500 text-white'
                        : 'bg-ink-700 text-mist-300 hover:text-white'
                    )}
                    title={isPlaying ? 'Pause' : 'Preview audio'}
                  >
                    {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 ml-0.5" />}
                  </button>
                  <div className="truncate">
                    <div className="font-medium text-mist-200 truncate">{preset.name}</div>
                    <div className="text-[9px] text-mist-500">
                      {(preset.durationMs / 1000).toFixed(1)}s · {preset.category.toUpperCase()}
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => handleAddSfxToScene(preset)}
                  className="btn-ghost !px-2 !py-1 text-[10px] text-emerald-300 hover:text-emerald-200"
                  title="Add to current scene"
                >
                  <Plus className="h-3 w-3 mr-0.5" />
                  Add
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Scene Audio Tracks & Volume Mixers */}
      <div className="space-y-2 pt-2 border-t border-ink-700">
        <label className="text-[11px] font-medium text-mist-300 flex items-center gap-1.5">
          <Sliders className="h-3.5 w-3.5 text-emerald-400" />
          Active Scene Audio Mix ({audioTracks.length})
        </label>

        {audioTracks.length > 0 ? (
          <div className="space-y-2">
            {audioTracks.map((trk) => {
              const vol = typeof trk.properties?.volume === 'number' ? trk.properties.volume : 1;
              const muted = Boolean(trk.properties?.muted);
              const loop = Boolean(trk.properties?.loop);

              return (
                <div
                  key={trk.id}
                  className="rounded-lg border border-ink-700 bg-ink-800/60 p-2 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-mist-200 truncate">{trk.name || 'Audio Track'}</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleToggleMute(trk.id)}
                        className={cn(
                          'p-1 rounded text-mist-400 hover:text-white',
                          muted && 'text-red-400 bg-red-500/10'
                        )}
                        title={muted ? 'Unmute' : 'Mute'}
                      >
                        {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        onClick={() => s.removeObject(trk.id)}
                        className="p-1 rounded text-mist-400 hover:text-bad"
                        title="Delete track"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Volume Slider */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-mist-400 w-10">Vol: {Math.round(vol * 100)}%</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={vol}
                      onChange={(e) => handleVolumeChange(trk.id, +e.target.value)}
                      className="flex-1 accent-emerald-500 cursor-pointer"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-[11px] text-mist-500 py-2 text-center">
            No audio tracks in this scene yet. Record a voiceover or add a sound effect above.
          </p>
        )}
      </div>
    </div>
  );
}
