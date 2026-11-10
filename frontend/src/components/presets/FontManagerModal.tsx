'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Type, Search, Upload, Trash2, Check, Sparkles, Filter, ToggleLeft, ToggleRight, X, ExternalLink
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, Spinner } from '../ui';
import type { FontAssetItem } from '@/lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  onSelectFont?: (family: string) => void;
}

const CATEGORIES = [
  { id: 'all', label: 'All Categories' },
  { id: 'sans-serif', label: 'Sans-Serif' },
  { id: 'serif', label: 'Serif' },
  { id: 'display', label: 'Display' },
  { id: 'handwritten', label: 'Handwritten' },
  { id: 'monospace', label: 'Monospace' },
  { id: 'decorative', label: 'Decorative' },
  { id: 'variable', label: 'Variable' },
  { id: 'custom', label: 'Custom Uploaded' },
];

export function FontManagerModal({ open, onClose, onSelectFont }: Props) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [previewText, setPreviewText] = useState('The quick brown fox jumps over the lazy dog');
  const [previewSize, setPreviewSize] = useState(24);
  const [uploadTab, setUploadTab] = useState(false);

  // Upload Form state
  const [familyName, setFamilyName] = useState('');
  const [fontCategory, setFontCategory] = useState<'sans-serif' | 'serif' | 'display' | 'handwritten' | 'monospace' | 'decorative' | 'variable' | 'custom'>('custom');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [webFontUrl, setWebFontUrl] = useState('');
  const [uploading, setUploading] = useState(false);

  // Fetch fonts
  const { data: fonts = [], isLoading, refetch } = useQuery<FontAssetItem[]>({
    queryKey: ['presets', 'fonts', selectedCategory, search],
    queryFn: () => api.presets.fonts.list({
      category: selectedCategory !== 'all' ? selectedCategory : undefined,
      search: search.trim() || undefined,
    }),
    enabled: open,
  });

  // Toggle font mutation
  const toggleMutation = useMutation({
    mutationFn: (id: string) => api.presets.fonts.toggle(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'fonts'] });
      toast.success('Font status toggled');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to toggle font'),
  });

  // Delete font mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.presets.fonts.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'fonts'] });
      toast.success('Custom font deleted');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete font'),
  });

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!familyName.trim()) {
      toast.error('Font family name is required');
      return;
    }
    if (!selectedFile && !webFontUrl.trim()) {
      toast.error('Please upload a font file or enter a web font stylesheet URL');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('familyName', familyName.trim());
      formData.append('fontCategory', fontCategory);
      if (selectedFile) {
        formData.append('fontFile', selectedFile);
      }
      if (webFontUrl.trim()) {
        formData.append('webFontUrl', webFontUrl.trim());
      }

      await api.presets.fonts.upload(formData);
      toast.success(`Font "${familyName}" added successfully!`);
      setFamilyName('');
      setSelectedFile(null);
      setWebFontUrl('');
      setUploadTab(false);
      qc.invalidateQueries({ queryKey: ['presets', 'fonts'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to upload font');
    } finally {
      setUploading(false);
    }
  }

  const filteredFonts = fonts.filter((f) => {
    if (selectedCategory === 'all') return true;
    if (selectedCategory === 'custom') return !f.is_system;
    return f.font_category === selectedCategory;
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Typography Library & Font Manager"
    >
      <div className="space-y-4 max-w-4xl text-sm text-mist-200">
        {/* Top Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-800 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUploadTab(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                !uploadTab
                  ? 'bg-brand-500 text-white'
                  : 'bg-ink-850 text-mist-400 hover:text-mist-200'
              }`}
            >
              Browse Fonts ({filteredFonts.length})
            </button>
            <button
              type="button"
              onClick={() => setUploadTab(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                uploadTab
                  ? 'bg-brand-500 text-white'
                  : 'bg-ink-850 text-mist-400 hover:text-mist-200'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Font
            </button>
          </div>

          {!uploadTab && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search font families..."
                className="field text-xs py-1.5 px-3 w-56"
              />
            </div>
          )}
        </div>

        {uploadTab ? (
          /* Upload Form */
          <form onSubmit={handleUpload} className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-mist-300 mb-1">
                  Font Family Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Satoshi, Cabinet Grotesk"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  className="field w-full text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-mist-300 mb-1">
                  Font Category
                </label>
                <select
                  value={fontCategory}
                  onChange={(e: any) => setFontCategory(e.target.value)}
                  className="field w-full text-xs"
                >
                  <option value="sans-serif">Sans-Serif</option>
                  <option value="serif">Serif</option>
                  <option value="display">Display</option>
                  <option value="handwritten">Handwritten</option>
                  <option value="monospace">Monospace</option>
                  <option value="decorative">Decorative</option>
                  <option value="variable">Variable Font</option>
                  <option value="custom">Custom / Other</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-ink-700 bg-ink-900/60 p-5 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-brand-500/10 text-brand-400 mb-2">
                <Upload className="h-5 w-5" />
              </div>
              <p className="text-xs font-medium text-mist-200">
                Upload Font Binary (WOFF2, WOFF, TTF, OTF)
              </p>
              <p className="text-[11px] text-mist-500 mt-0.5">
                Files are validated, encrypted, and isolated to your workspace
              </p>
              <input
                type="file"
                accept=".woff,.woff2,.ttf,.otf"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setSelectedFile(e.target.files[0]);
                    if (!familyName) {
                      setFamilyName(e.target.files[0].name.replace(/\.[^/.]+$/, ''));
                    }
                  }
                }}
                className="mt-3 text-xs text-mist-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-brand-500 file:text-white file:text-xs file:font-semibold cursor-pointer"
              />
              {selectedFile && (
                <div className="mt-2 text-xs text-emerald-400 font-medium">
                  Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-mist-300 mb-1">
                Or Google / Web Font CSS URL
              </label>
              <input
                type="url"
                placeholder="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans..."
                value={webFontUrl}
                onChange={(e) => setWebFontUrl(e.target.value)}
                className="field w-full text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setUploadTab(false)}
                className="btn-ghost py-2 px-4 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="btn-primary py-2 px-5 text-xs inline-flex items-center gap-1.5"
              >
                {uploading ? <Spinner /> : <Check className="h-3.5 w-3.5" />}
                Save Font Asset
              </button>
            </div>
          </form>
        ) : (
          /* Browse & Preview List */
          <div className="space-y-4">
            {/* Category Pills */}
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                    selectedCategory === cat.id
                      ? 'bg-brand-500/20 text-brand-300 border border-brand-500/40 font-semibold'
                      : 'bg-ink-850 text-mist-400 hover:text-mist-200 border border-ink-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Live Interactive Preview Input & Size Slider */}
            <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-ink-850/80 border border-ink-800">
              <input
                type="text"
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                placeholder="Type custom preview text..."
                className="field flex-1 min-w-[200px] text-xs py-1.5 px-3"
              />
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-mist-400 shrink-0">Size: {previewSize}px</span>
                <input
                  type="range"
                  min="14"
                  max="56"
                  value={previewSize}
                  onChange={(e) => setPreviewSize(Number(e.target.value))}
                  className="w-24 accent-brand-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Font Grid / List */}
            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-mist-400 gap-2">
                <Spinner /> Loading typography assets...
              </div>
            ) : filteredFonts.length === 0 ? (
              <div className="text-center py-10 text-mist-400 text-xs">
                No fonts matching the selected filter.
              </div>
            ) : (
              <div className="max-h-[380px] overflow-y-auto space-y-2.5 pr-1 scrollbar-thin scrollbar-thumb-ink-700">
                {filteredFonts.map((font) => (
                  <div
                    key={font.id}
                    className="p-3.5 rounded-xl bg-ink-850/60 border border-ink-800 hover:border-ink-700 transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-mist-100 text-xs">{font.family_name}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-ink-800 text-mist-400 uppercase font-mono">
                          {font.font_category}
                        </span>
                        {font.is_system && (
                          <span className="px-1.5 py-0.2 text-[9px] rounded bg-brand-500/10 text-brand-400 border border-brand-500/20">
                            System
                          </span>
                        )}
                        {!font.is_enabled && (
                          <span className="px-1.5 py-0.2 text-[9px] rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
                            Disabled
                          </span>
                        )}
                      </div>

                      {/* Live rendered text preview */}
                      <div
                        className="mt-2 text-mist-100 truncate select-none"
                        style={{
                          fontFamily: font.family_name,
                          fontSize: `${previewSize}px`,
                          lineHeight: 1.25,
                        }}
                      >
                        {previewText || font.family_name}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {onSelectFont && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectFont(font.family_name);
                            toast.success(`Selected "${font.family_name}"`);
                            onClose();
                          }}
                          className="btn-primary py-1.5 px-3 text-xs"
                        >
                          Use Font
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleMutation.mutate(font.id)}
                        title={font.is_enabled ? 'Disable font' : 'Enable font'}
                        className="p-1.5 rounded-lg bg-ink-800 text-mist-400 hover:text-mist-100 hover:bg-ink-750 transition"
                      >
                        {font.is_enabled ? (
                          <ToggleRight className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <ToggleLeft className="h-4 w-4 text-mist-500" />
                        )}
                      </button>

                      {!font.is_system && (
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Delete custom font "${font.family_name}"?`)) {
                              deleteMutation.mutate(font.id);
                            }
                          }}
                          title="Delete font"
                          className="p-1.5 rounded-lg bg-ink-800 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
