'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Sliders,
  Plus,
  Terminal,
  CheckCircle2,
  Copy,
  Check,
  Film,
  Sparkles,
  Layers,
  Trash2,
  Edit2,
  Search,
  Filter,
  RefreshCw,
  Cpu,
  Video,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { ExportPresetItem, CodecCapabilityInfo } from '@/lib/types';
import { CreatePresetModal } from '@/components/render/CreatePresetModal';

export default function ExportCodecsPresetsPage() {
  const qc = useQueryClient();

  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [editingPreset, setEditingPreset] = useState<ExportPresetItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Probed host codecs
  const { data: codecInfo, isLoading: loadingCodecs } = useQuery<CodecCapabilityInfo>({
    queryKey: ['render', 'codecs'],
    queryFn: () => api.render.codecs.get(),
  });

  // Presets list
  const { data: presets = [], isLoading: loadingPresets, refetch } = useQuery<ExportPresetItem[]>({
    queryKey: ['render', 'presets', category],
    queryFn: () => api.render.presets.list({ category: category !== 'all' ? category : undefined }),
  });

  // Duplicate mutation
  const duplicatePreset = useMutation({
    mutationFn: (id: string) => api.render.presets.duplicate(id),
    onSuccess: () => {
      toast.success('Preset duplicated as custom copy');
      qc.invalidateQueries({ queryKey: ['render', 'presets'] });
    },
    onError: (err: any) => toast.error('Duplicate failed', { description: err.message }),
  });

  // Delete mutation
  const deletePreset = useMutation({
    mutationFn: (id: string) => api.render.presets.delete(id),
    onSuccess: () => {
      toast.success('Custom preset removed');
      qc.invalidateQueries({ queryKey: ['render', 'presets'] });
    },
    onError: (err: any) => toast.error('Delete failed', { description: err.message }),
  });

  const handleCopyCmd = (preset: ExportPresetItem) => {
    const vEncoder =
      preset.video_codec === 'hevc'
        ? 'libx265'
        : preset.video_codec === 'vp9'
        ? 'libvpx-vp9'
        : preset.video_codec === 'prores'
        ? 'prores_ks'
        : 'libx264';
    const aEncoder =
      preset.audio_codec === 'opus'
        ? 'libopus'
        : preset.audio_codec === 'mp3'
        ? 'libmp3lame'
        : preset.audio_codec === 'pcm'
        ? 'pcm_s16le'
        : 'aac';
    const cmd = `ffmpeg -i input.raw -s ${preset.resolution_width}x${preset.resolution_height} -r ${preset.fps} -c:v ${vEncoder} -b:v ${preset.video_bitrate_kbps}k -preset ${preset.preset_speed || 'fast'} -crf ${preset.crf || 20} -c:a ${aEncoder} -b:a ${preset.audio_bitrate_kbps}k output.${preset.container}`;

    navigator.clipboard.writeText(cmd);
    setCopiedId(preset.id);
    setTimeout(() => setCopiedId(null), 2000);
    toast.success('FFmpeg command copied to clipboard');
  };

  const filteredPresets = presets.filter((p) => {
    if (search.trim()) {
      const q = search.toLowerCase();
      return p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q) || p.format.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Dynamic Breadcrumbs & Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="flex items-center gap-2 text-xs text-ink-400 mb-1">
            <Link href="/dashboard" className="hover:text-ink-200 transition-colors">
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-ink-300">Render & Export Engine</span>
            <span>/</span>
            <span className="text-brand-400 font-medium">Export Codecs & Presets</span>
          </nav>
          <h1 className="text-2xl font-bold text-ink-100 flex items-center gap-2.5">
            <Sliders className="w-6 h-6 text-brand-400" />
            Export Codecs & Encoding Profiles
          </h1>
          <p className="text-sm text-ink-400 mt-0.5">
            Host FFmpeg encoder capabilities, platform presets, and custom encoding templates
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => refetch()}
            className="p-2.5 bg-ink-900 border border-ink-800 text-ink-300 hover:text-ink-100 hover:bg-ink-800 rounded-xl transition-colors"
            title="Refresh presets"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setEditingPreset(null);
              setModalOpen(true);
            }}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-brand-500 hover:bg-brand-600 active:scale-95 rounded-xl shadow-lg shadow-brand-500/20 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Export Preset
          </button>
        </div>
      </div>

      {/* Host Hardware & FFmpeg Codecs Inspector */}
      <div className="p-6 bg-ink-900 border border-ink-800 rounded-2xl shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-brand-400" />
            <h2 className="text-base font-bold text-ink-100">Host Encoding Engine & Codec Probes</h2>
          </div>
          <span className="text-xs font-mono text-ink-400">
            {codecInfo?.version || 'Probing FFmpeg...'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Video Encoders */}
          <div className="p-4 bg-ink-950 border border-ink-800 rounded-xl">
            <span className="text-xs font-semibold text-ink-400 uppercase tracking-wider block mb-3">
              Video Encoders
            </span>
            <div className="space-y-2">
              {(codecInfo?.videoCodecs || []).map((vc) => (
                <div key={vc.id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-ink-200 font-medium">{vc.name}</span>
                    <span className="font-mono text-[10px] text-ink-500">({vc.ffmpegEncoder})</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      vc.supported
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : 'bg-ink-800 text-ink-500'
                    }`}
                  >
                    {vc.supported ? 'Supported' : 'Unavailable'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Audio Encoders */}
          <div className="p-4 bg-ink-950 border border-ink-800 rounded-xl">
            <span className="text-xs font-semibold text-ink-400 uppercase tracking-wider block mb-3">
              Audio Encoders
            </span>
            <div className="space-y-2">
              {(codecInfo?.audioCodecs || []).map((ac) => (
                <div key={ac.id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-ink-200 font-medium">{ac.name}</span>
                    <span className="font-mono text-[10px] text-ink-500">({ac.ffmpegEncoder})</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      ac.supported
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : 'bg-ink-800 text-ink-500'
                    }`}
                  >
                    {ac.supported ? 'Supported' : 'Unavailable'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Supported Containers */}
          <div className="p-4 bg-ink-950 border border-ink-800 rounded-xl">
            <span className="text-xs font-semibold text-ink-400 uppercase tracking-wider block mb-3">
              Media Containers
            </span>
            <div className="space-y-2">
              {(codecInfo?.containers || []).map((c) => (
                <div key={c.id} className="flex items-center justify-between text-xs">
                  <span className="text-ink-200 font-medium">{c.name}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-brand-500/10 text-brand-400 border border-brand-500/20">
                    Active
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Categories Tabs */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {[
            { id: 'all', label: 'All Presets' },
            { id: 'social', label: 'Social & Vertical' },
            { id: 'web', label: 'Web Optimized' },
            { id: 'broadcast', label: 'Broadcast / 4K' },
            { id: 'transparent', label: 'Alpha Overlays' },
            { id: 'audio', label: 'Audio Masters' },
            { id: 'custom', label: 'Custom User' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                category === cat.id
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-ink-900 border border-ink-800 text-ink-400 hover:text-ink-200 hover:bg-ink-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-ink-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search presets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-ink-900 border border-ink-800 rounded-xl pl-9 pr-4 py-1.5 text-xs text-ink-100 placeholder:text-ink-500 focus:outline-none focus:border-brand-500"
          />
        </div>
      </div>

      {/* Presets Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {loadingPresets ? (
          <div className="col-span-full p-12 text-center text-ink-400">Loading export presets...</div>
        ) : filteredPresets.length === 0 ? (
          <div className="col-span-full p-12 bg-ink-900 border border-ink-800 rounded-2xl text-center text-ink-400">
            No presets found in this category.
          </div>
        ) : (
          filteredPresets.map((preset) => (
            <div
              key={preset.id}
              className="p-5 bg-ink-900 border border-ink-800 rounded-2xl shadow-sm hover:border-ink-700 transition-colors flex flex-col justify-between"
            >
              <div>
                {/* Header */}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-ink-100">{preset.name}</h3>
                      {preset.is_default && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400">
                          Default
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-ink-400 uppercase">
                      {preset.format} &bull; {preset.container}
                    </span>
                  </div>

                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-brand-500/10 text-brand-400 border border-brand-500/20 shrink-0">
                    {preset.category}
                  </span>
                </div>

                <p className="text-xs text-ink-400 mb-4 line-clamp-2">
                  {preset.description || 'Custom configured encoding profile for export renders.'}
                </p>

                {/* Specs Matrix */}
                <div className="grid grid-cols-2 gap-2 p-3 bg-ink-950 rounded-xl border border-ink-800 text-xs mb-4">
                  <div>
                    <span className="text-[10px] text-ink-500 block uppercase">Resolution</span>
                    <span className="text-ink-200 font-semibold">
                      {preset.resolution_width > 0 ? `${preset.resolution_width}x${preset.resolution_height}` : 'Audio Stream'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-ink-500 block uppercase">Frame Rate</span>
                    <span className="text-ink-200 font-semibold">
                      {preset.fps > 0 ? `${preset.fps} fps` : 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-ink-500 block uppercase">Codecs</span>
                    <span className="text-ink-200 font-mono text-[11px]">
                      {preset.video_codec || '—'} / {preset.audio_codec || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-ink-500 block uppercase">Video Bitrate</span>
                    <span className="text-ink-200 font-mono text-[11px]">
                      {preset.video_bitrate_kbps > 0 ? `${preset.video_bitrate_kbps} kbps` : 'Auto / Master'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-ink-800 flex items-center justify-between">
                <button
                  onClick={() => handleCopyCmd(preset)}
                  className="px-2.5 py-1.5 rounded-lg bg-ink-800 hover:bg-ink-700 text-ink-300 text-xs flex items-center gap-1.5 transition-colors"
                  title="Copy FFmpeg CLI command"
                >
                  {copiedId === preset.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Terminal className="w-3.5 h-3.5 text-brand-400" />
                  )}
                  <span>FFmpeg CLI</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => duplicatePreset.mutate(preset.id)}
                    className="p-1.5 hover:bg-ink-800 text-ink-400 hover:text-ink-200 rounded-lg transition-colors"
                    title="Duplicate preset"
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  {!preset.is_system && (
                    <>
                      <button
                        onClick={() => {
                          setEditingPreset(preset);
                          setModalOpen(true);
                        }}
                        className="p-1.5 hover:bg-ink-800 text-ink-400 hover:text-ink-200 rounded-lg transition-colors"
                        title="Edit preset"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Delete preset "${preset.name}"?`)) {
                            deletePreset.mutate(preset.id);
                          }
                        }}
                        className="p-1.5 hover:bg-red-500/20 text-ink-400 hover:text-red-400 rounded-lg transition-colors"
                        title="Delete preset"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Preset Modal */}
      <CreatePresetModal
        preset={editingPreset}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={() => refetch()}
      />
    </div>
  );
}
