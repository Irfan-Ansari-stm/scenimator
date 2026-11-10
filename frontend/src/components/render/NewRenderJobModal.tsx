'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Film, Sliders, CheckCircle2, AlertCircle, X, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import type { ExportPresetItem } from '@/lib/types';

interface NewRenderJobModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function NewRenderJobModal({ open, onClose, onSuccess }: NewRenderJobModalProps) {
  const qc = useQueryClient();

  const [projectId, setProjectId] = useState<string>('');
  const [presetId, setPresetId] = useState<string>('');
  const [format, setFormat] = useState<string>('mp4');
  const [resolutionWidth, setResolutionWidth] = useState<number>(1920);
  const [resolutionHeight, setResolutionHeight] = useState<number>(1080);
  const [fps, setFps] = useState<number>(30);
  const [quality, setQuality] = useState<string>('high');
  const [videoCodec, setVideoCodec] = useState<string>('h264');
  const [audioCodec, setAudioCodec] = useState<string>('aac');
  const [priority, setPriority] = useState<number>(5);

  // Fetch projects list
  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['projects', 'list'],
    queryFn: () => api.projects.list(),
    enabled: open,
  });

  // Fetch export presets
  const { data: presets = [], isLoading: loadingPresets } = useQuery({
    queryKey: ['render', 'presets', 'all'],
    queryFn: () => api.render.presets.list(),
    enabled: open,
  });

  // When preset changes, prefill config
  const handlePresetSelect = (pid: string) => {
    setPresetId(pid);
    const p = presets.find((x) => x.id === pid);
    if (p) {
      setFormat(p.format);
      setResolutionWidth(p.resolution_width);
      setResolutionHeight(p.resolution_height);
      setFps(Number(p.fps));
      setQuality(p.quality);
      if (p.video_codec) setVideoCodec(p.video_codec);
      if (p.audio_codec) setAudioCodec(p.audio_codec);
    }
  };

  const createJob = useMutation({
    mutationFn: (body: any) => api.render.jobs.create(body),
    onSuccess: (data) => {
      toast.success('Render job queued successfully!', {
        description: `Job ID: ${data.id.substring(0, 8)}... (${format.toUpperCase()})`,
      });
      qc.invalidateQueries({ queryKey: ['render'] });
      onClose();
      if (onSuccess) onSuccess();
    },
    onError: (err: any) => {
      toast.error('Failed to submit render job', {
        description: err.message || 'Unknown error occurred',
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      toast.error('Please select an animation project to render');
      return;
    }

    createJob.mutate({
      projectId,
      presetId: presetId || undefined,
      format,
      resolutionWidth,
      resolutionHeight,
      fps,
      quality,
      videoCodec,
      audioCodec,
      priority,
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-ink-900 border border-ink-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-ink-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink-100">Queue New Render Job</h2>
              <p className="text-xs text-ink-400">Dispatch an animation project to the render farm pipeline</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-ink-400 hover:text-ink-200 hover:bg-ink-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Project Selection */}
          <div>
            <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
              Source Animation Project *
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              required
            >
              <option value="">-- Choose Project --</option>
              {projects.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.canvas_width}x{p.canvas_height} @ {p.fps || 30}fps)
                </option>
              ))}
            </select>
          </div>

          {/* Export Preset Selection */}
          <div>
            <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
              Encoding Profile / Export Preset
            </label>
            <select
              value={presetId}
              onChange={(e) => handlePresetSelect(e.target.value)}
              className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
            >
              <option value="">-- Custom Manual Configuration --</option>
              {presets.map((pr: ExportPresetItem) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name} ({pr.resolution_width}x{pr.resolution_height} {pr.format.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {/* Format & Codec Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Output Container
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value="mp4">MP4 Video (.mp4)</option>
                <option value="webm">WebM Video (.webm)</option>
                <option value="mov">QuickTime MOV (.mov)</option>
                <option value="gif">Animated GIF (.gif)</option>
                <option value="png_sequence">PNG Snapshot (.png)</option>
                <option value="wav">WAV Audio (.wav)</option>
                <option value="mp3">MP3 Audio (.mp3)</option>
                <option value="svg">Vector SVG (.svg)</option>
                <option value="project_file">Project JSON (.json)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Video Codec
              </label>
              <select
                value={videoCodec}
                onChange={(e) => setVideoCodec(e.target.value)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value="h264">H.264 (libx264)</option>
                <option value="hevc">H.265 / HEVC</option>
                <option value="vp9">VP9 (Google WebM)</option>
                <option value="prores">Apple ProRes 422</option>
                <option value="none">None / Bypass</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Audio Codec
              </label>
              <select
                value={audioCodec}
                onChange={(e) => setAudioCodec(e.target.value)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value="aac">AAC Stereo</option>
                <option value="opus">Opus</option>
                <option value="mp3">MP3</option>
                <option value="pcm">PCM Uncompressed</option>
                <option value="none">None / Mute</option>
              </select>
            </div>
          </div>

          {/* Resolution & FPS Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Width (px)
              </label>
              <input
                type="number"
                value={resolutionWidth}
                onChange={(e) => setResolutionWidth(parseInt(e.target.value) || 1920)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Height (px)
              </label>
              <input
                type="number"
                value={resolutionHeight}
                onChange={(e) => setResolutionHeight(parseInt(e.target.value) || 1080)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Frame Rate (FPS)
              </label>
              <select
                value={fps}
                onChange={(e) => setFps(parseInt(e.target.value) || 30)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value={24}>24 fps (Cinematic)</option>
                <option value={30}>30 fps (Standard)</option>
                <option value={60}>60 fps (High Motion)</option>
              </select>
            </div>
          </div>

          {/* Quality & Priority */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Quality Tier
              </label>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value="draft">Draft (Fastest Render)</option>
                <option value="medium">Medium (Standard Balance)</option>
                <option value="high">High (Production Quality)</option>
                <option value="lossless">Lossless (Archival Master)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Queue Priority (1 - 10)
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={priority}
                onChange={(e) => setPriority(parseInt(e.target.value) || 5)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-ink-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-ink-300 hover:text-ink-100 hover:bg-ink-800 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createJob.isPending}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-brand-500 hover:bg-brand-600 active:scale-95 rounded-xl shadow-lg shadow-brand-500/20 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {createJob.isPending ? 'Queuing Render...' : 'Start Render Job'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
