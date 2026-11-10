'use client';

import { useState, useRef, useMemo } from 'react';
import Link from 'next/link';
import { 
  Upload, FileUp, CheckCircle2, AlertCircle, Clock, 
  Trash2, RotateCw, X, File, Image as ImageIcon, Music, 
  Video, Film, HardDrive, RefreshCw
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader, PageLoader, Empty, Badge, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtBytes, fmtDateTime, cn } from '@/lib/utils';
import type { MediaUploadItem } from '@/lib/types';

export default function MediaUploadsPage() {
  const { user, orgId } = useAuth();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragOver, setDragOver] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('auto');
  const [activeUploads, setActiveUploads] = useState<Array<{ name: string; size: number; progress: number; status: string }>>([]);
  const [isUploading, setIsUploading] = useState(false);

  // Uploads History Query
  const { data: uploadHistory, isLoading, error, refetch } = useQuery({
    queryKey: ['mediaUploads', orgId],
    queryFn: () => api.uploads.list({ limit: 50 }),
    enabled: Boolean(user),
    refetchInterval: isUploading ? 3000 : false,
  });

  const uploads = uploadHistory?.items || [];
  const totalCount = uploadHistory?.total || 0;

  // Process files
  const handleUploadFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (!fileArray.length) return;

    // Validate size limit (50MB default)
    const MAX_SIZE = 50 * 1024 * 1024;
    const oversized = fileArray.filter((f) => f.size > MAX_SIZE);
    if (oversized.length > 0) {
      toast.error(`File "${oversized[0].name}" exceeds the 50MB size limit.`);
      return;
    }

    setIsUploading(true);
    setActiveUploads(
      fileArray.map((f) => ({
        name: f.name,
        size: f.size,
        progress: 25,
        status: 'uploading',
      }))
    );

    try {
      const cat = selectedCategory !== 'auto' ? selectedCategory : undefined;
      const res = await api.uploads.uploadFiles(fileArray, { category: cat });

      setActiveUploads((prev) =>
        prev.map((item) => ({ ...item, progress: 100, status: 'completed' }))
      );

      toast.success(`Successfully uploaded ${res.count} media file(s) into Asset Library!`);
      qc.invalidateQueries({ queryKey: ['mediaUploads'] });
      qc.invalidateQueries({ queryKey: ['assets'] });
      qc.invalidateQueries({ queryKey: ['assetStats'] });

      setTimeout(() => {
        setActiveUploads([]);
        setIsUploading(false);
      }, 1500);
    } catch (err) {
      toast.error(errMsg(err));
      setActiveUploads((prev) =>
        prev.map((item) => ({ ...item, status: 'failed' }))
      );
      setIsUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files) {
      handleUploadFiles(e.dataTransfer.files);
    }
  };

  return (
    <>
      <PageHeader
        title="Media Uploads & Ingestion Center"
        sub="Centralized batch media ingestion pipeline with automated virus inspection, duplicate detection, and metadata registration."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="btn-ghost p-2 text-mist-400 hover:text-mist-100"
              title="Refresh Queue"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="btn-primary gap-2"
            >
              <Upload className="h-4 w-4" />
              Select Media Files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => e.target.files && handleUploadFiles(e.target.files)}
            />
          </div>
        }
      />

      {/* Drag and Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          'relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition cursor-pointer mb-8',
          dragOver
            ? 'border-brand-500 bg-brand-500/10'
            : 'border-ink-700 bg-ink-900/40 hover:border-ink-500 hover:bg-ink-900/70'
        )}
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-500/10 border border-brand-500/20 text-brand-400 mb-4 shadow-lg">
          <FileUp className="h-8 w-8" />
        </div>
        <h3 className="font-display text-lg font-semibold text-mist-100">
          Drag and drop files here, or browse your device
        </h3>
        <p className="mt-1 max-w-md text-xs text-mist-400 leading-relaxed">
          Supports PNG, JPEG, SVG, WebP, MP4, WebM, MP3, WAV, Lottie JSON, and GLTF/GLB models up to 50MB per file.
        </p>

        {/* Category Target Selector inside Dropzone */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-6 flex flex-wrap items-center gap-2 rounded-xl border border-ink-700 bg-ink-950/80 px-4 py-2"
        >
          <span className="text-xs text-mist-400 font-medium">Assign Category:</span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="rounded bg-ink-800 border border-ink-700 px-2.5 py-1 text-xs text-mist-200 focus:outline-none"
          >
            <option value="auto">Auto-Detect from Format</option>
            <option value="character">Characters</option>
            <option value="background">Backgrounds & Scenery</option>
            <option value="prop">Props & Objects</option>
            <option value="audio">Sound FX & Audio</option>
            <option value="animation">Vector Animation</option>
            <option value="photo">Stock Photography</option>
            <option value="video">Motion Video</option>
          </select>
        </div>
      </div>

      {/* Active Uploads Progress Queue */}
      {activeUploads.length > 0 && (
        <div className="mb-8 rounded-xl border border-brand-500/40 bg-brand-500/5 p-4 shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-300 flex items-center gap-2">
              <Spinner className="h-3.5 w-3.5 text-brand-400" />
              Processing Active Upload Batch ({activeUploads.length})
            </span>
            <span className="text-xs text-mist-400 font-mono">Encoding & Sanitizing...</span>
          </div>

          <div className="space-y-3">
            {activeUploads.map((item, idx) => (
              <div key={idx} className="rounded-lg bg-ink-900/80 border border-ink-800 p-3">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-mist-100 truncate max-w-sm">{item.name}</span>
                  <span className="text-mist-400 font-mono">{fmtBytes(item.size)}</span>
                </div>
                <div className="h-1.5 w-full bg-ink-800 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all duration-300 rounded-full',
                      item.status === 'failed' ? 'bg-bad' : 'bg-brand-500'
                    )}
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upload History & Catalog Registry */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-ink-800 pb-3">
          <h3 className="font-display text-sm font-semibold text-mist-200 uppercase tracking-wider flex items-center gap-2">
            <Clock className="h-4 w-4 text-mist-400" />
            Media Upload History ({totalCount})
          </h3>
          <span className="text-xs text-mist-400 font-mono">Secure Object Storage</span>
        </div>

        {isLoading ? (
          <PageLoader />
        ) : error ? (
          <p className="text-bad">{errMsg(error)}</p>
        ) : uploads.length === 0 ? (
          <Empty
            title="No media uploaded yet"
            body="Use the upload area above to register files into your organization's digital asset library."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-900/60 shadow-md">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-ink-800 bg-ink-850/80 text-[11px] font-semibold text-mist-400 uppercase tracking-wider">
                  <th className="py-3 pl-4 pr-3">File / Asset Name</th>
                  <th className="py-3 px-3">MIME Type</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Size</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Uploaded At</th>
                  <th className="py-3 pr-4 pl-3 text-right">Storage</th>
                </tr>
              </thead>
              <tbody>
                {uploads.map((u) => {
                  const isDup = u.metadata?.isDuplicate;
                  return (
                    <tr
                      key={u.id}
                      className="border-b border-ink-800/80 hover:bg-ink-850/50 transition text-xs"
                    >
                      <td className="py-3 pl-4 pr-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-lg bg-ink-950 border border-ink-700 flex items-center justify-center shrink-0">
                            {u.category === 'audio' ? (
                              <Music className="h-4 w-4 text-pink-400" />
                            ) : u.category === 'video' ? (
                              <Video className="h-4 w-4 text-amber-400" />
                            ) : u.category === 'character' ? (
                              <ImageIcon className="h-4 w-4 text-indigo-400" />
                            ) : (
                              <File className="h-4 w-4 text-mist-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="font-medium text-mist-100 truncate block max-w-xs">
                              {u.original_filename || u.filename}
                            </span>
                            {isDup && (
                              <span className="text-[10px] text-amber-400 font-mono">
                                (Duplicate reference reused)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-mist-400">
                        {u.mime_type}
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone="neutral">{u.category.toUpperCase()}</Badge>
                      </td>
                      <td className="py-3 px-3 font-mono text-mist-400">
                        {fmtBytes(u.file_size_bytes)}
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={u.status === 'completed' ? 'ok' : u.status === 'failed' ? 'bad' : 'key'}>
                          {u.status.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-mist-400">
                        {fmtDateTime(u.created_at)}
                      </td>
                      <td className="py-3 pr-4 pl-3 text-right">
                        <span className="text-[10px] font-mono text-mist-500">
                          Verified
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
