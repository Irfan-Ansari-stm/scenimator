'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Sliders, Terminal, X, Check, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import type { ExportPresetItem } from '@/lib/types';

interface CreatePresetModalProps {
  preset?: ExportPresetItem | null;
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CreatePresetModal({ preset, open, onClose, onSuccess }: CreatePresetModalProps) {
  const qc = useQueryClient();

  const [name, setName] = useState(preset?.name || '');
  const [description, setDescription] = useState(preset?.description || '');
  const [category, setCategory] = useState<'social' | 'web' | 'broadcast' | 'archive' | 'transparent' | 'audio' | 'custom'>(preset?.category || 'social');
  const [format, setFormat] = useState(preset?.format || 'mp4');
  const [container, setContainer] = useState(preset?.container || 'mp4');
  const [videoCodec, setVideoCodec] = useState(preset?.video_codec || 'h264');
  const [audioCodec, setAudioCodec] = useState(preset?.audio_codec || 'aac');
  const [resolutionWidth, setResolutionWidth] = useState(preset?.resolution_width || 1920);
  const [resolutionHeight, setResolutionHeight] = useState(preset?.resolution_height || 1080);
  const [fps, setFps] = useState(preset?.fps || 30);
  const [videoBitrateKbps, setVideoBitrateKbps] = useState(preset?.video_bitrate_kbps || 8000);
  const [audioBitrateKbps, setAudioBitrateKbps] = useState(preset?.audio_bitrate_kbps || 256);
  const [quality, setQuality] = useState<'draft' | 'medium' | 'high' | 'lossless'>(preset?.quality || 'high');
  const [presetSpeed, setPresetSpeed] = useState(preset?.preset_speed || 'fast');
  const [crf, setCrf] = useState(preset?.crf || 20);

  // Compute live FFmpeg command preview string
  const vEncoder = videoCodec === 'hevc' ? 'libx265' : videoCodec === 'vp9' ? 'libvpx-vp9' : videoCodec === 'prores' ? 'prores_ks' : 'libx264';
  const aEncoder = audioCodec === 'opus' ? 'libopus' : audioCodec === 'mp3' ? 'libmp3lame' : audioCodec === 'pcm' ? 'pcm_s16le' : 'aac';
  const previewCmd = `ffmpeg -i input.raw -s ${resolutionWidth}x${resolutionHeight} -r ${fps} -c:v ${vEncoder} -b:v ${videoBitrateKbps}k -preset ${presetSpeed} -crf ${crf} -c:a ${aEncoder} -b:a ${audioBitrateKbps}k output.${container}`;

  const mutation = useMutation({
    mutationFn: (body: any) =>
      preset ? api.render.presets.update(preset.id, body) : api.render.presets.create(body),
    onSuccess: () => {
      toast.success(preset ? 'Preset Updated' : 'Export Preset Created');
      qc.invalidateQueries({ queryKey: ['render', 'presets'] });
      onClose();
      if (onSuccess) onSuccess();
    },
    onError: (err: any) => {
      toast.error('Failed to save preset', { description: err.message });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Preset name is required');
      return;
    }
    mutation.mutate({
      name,
      description,
      category,
      format,
      container,
      videoCodec,
      audioCodec,
      resolutionWidth,
      resolutionHeight,
      aspectRatio: `${resolutionWidth}:${resolutionHeight}`,
      fps,
      videoBitrateKbps,
      audioBitrateKbps,
      quality,
      presetSpeed,
      crf,
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-ink-900 border border-ink-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-ink-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink-100">
                {preset ? 'Edit Export Preset' : 'Create Custom Export Preset'}
              </h2>
              <p className="text-xs text-ink-400">Configure reusable encoding parameters and hardware profiles</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-ink-400 hover:text-ink-200 hover:bg-ink-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Preset Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Master Archival 4K"
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value="social">Social Media</option>
                <option value="web">Web Optimized</option>
                <option value="broadcast">Broadcast / Master</option>
                <option value="archive">Archival</option>
                <option value="transparent">Transparent / Alpha</option>
                <option value="audio">Audio Only</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Recommended usage and target platforms..."
              className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
            />
          </div>

          {/* Formats & Codecs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Container
              </label>
              <select
                value={container}
                onChange={(e) => {
                  setContainer(e.target.value);
                  setFormat(e.target.value);
                }}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value="mp4">MP4 (.mp4)</option>
                <option value="webm">WebM (.webm)</option>
                <option value="mov">QuickTime MOV (.mov)</option>
                <option value="gif">Animated GIF (.gif)</option>
                <option value="wav">WAV (.wav)</option>
                <option value="mp3">MP3 (.mp3)</option>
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
                <option value="h264">H.264 (AVC)</option>
                <option value="hevc">H.265 (HEVC)</option>
                <option value="vp9">VP9</option>
                <option value="prores">Apple ProRes 422</option>
                <option value="none">None (Audio / GIF)</option>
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
                <option value="pcm">PCM Linear</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          {/* Resolution & Bitrate */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Width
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
                Height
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
                Video Bitrate (kbps)
              </label>
              <input
                type="number"
                value={videoBitrateKbps}
                onChange={(e) => setVideoBitrateKbps(parseInt(e.target.value) || 6000)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Frame Rate
              </label>
              <select
                value={fps}
                onChange={(e) => setFps(parseInt(e.target.value) || 30)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </div>
          </div>

          {/* Live FFmpeg CLI Command Preview */}
          <div>
            <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-brand-400" />
              Generated FFmpeg Encoding Command
            </label>
            <div className="bg-black/90 border border-ink-800 rounded-xl p-3 font-mono text-xs text-ink-300 break-all select-all">
              {previewCmd}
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
              disabled={mutation.isPending}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-brand-500 hover:bg-brand-600 active:scale-95 rounded-xl shadow-lg shadow-brand-500/20 transition-all disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving...' : preset ? 'Update Preset' : 'Save Preset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
