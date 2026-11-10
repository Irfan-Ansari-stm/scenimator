'use client';

import { useState } from 'react';
import { Trash2, Tag, Folder, Layers, CheckSquare, X, ChevronDown } from 'lucide-react';
import { Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { AssetFolder } from '@/lib/types';

interface BulkActionBarProps {
  selectedIds: string[];
  totalCount: number;
  onClearSelection: () => void;
  onSelectAll?: () => void;
  folders?: AssetFolder[];
  onSuccess?: () => void;
}

export function BulkActionBar({
  selectedIds,
  totalCount,
  onClearSelection,
  onSelectAll,
  folders = [],
  onSuccess
}: BulkActionBarProps) {
  const qc = useQueryClient();
  const [modalType, setModalType] = useState<'delete' | 'tag' | 'categorize' | 'folder' | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('character');
  const [folderInput, setFolderInput] = useState('');
  const [busy, setBusy] = useState(false);

  if (selectedIds.length === 0) return null;

  const handleBulkAction = async () => {
    setBusy(true);
    try {
      if (modalType === 'delete') {
        await api.assets.bulkActions({ action: 'delete', assetIds: selectedIds });
        toast.success(`${selectedIds.length} assets moved to trash`);
      } else if (modalType === 'tag') {
        const tags = tagInput.split(',').map((t) => t.trim()).filter(Boolean);
        await api.assets.bulkActions({ action: 'tag', assetIds: selectedIds, data: { tags } });
        toast.success(`Tags added to ${selectedIds.length} assets`);
      } else if (modalType === 'categorize') {
        await api.assets.bulkActions({ action: 'categorize', assetIds: selectedIds, data: { category: categoryInput } });
        toast.success(`Category updated for ${selectedIds.length} assets`);
      } else if (modalType === 'folder') {
        await api.assets.bulkActions({ action: 'move_folder', assetIds: selectedIds, data: { folderId: folderInput || null } });
        toast.success(`${selectedIds.length} assets organized into folder`);
      }

      qc.invalidateQueries({ queryKey: ['assets'] });
      qc.invalidateQueries({ queryKey: ['assetStats'] });
      onClearSelection();
      setModalType(null);
      onSuccess?.();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="fixed bottom-6 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-ink-700 bg-ink-950/95 px-5 py-3 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-2 border-r border-ink-800 pr-3">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-500/20 text-brand-300 font-mono text-xs font-bold">
              {selectedIds.length}
            </span>
            <span className="text-xs font-medium text-mist-200">Selected</span>
            {onSelectAll && selectedIds.length < totalCount && (
              <button
                onClick={onSelectAll}
                className="text-[11px] text-brand-400 hover:text-brand-300 font-medium ml-1"
              >
                (Select all {totalCount})
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setModalType('tag')}
              className="btn-ghost py-1.5 px-2.5 text-xs gap-1.5 hover:bg-ink-800"
            >
              <Tag className="h-3.5 w-3.5 text-mist-400" />
              Add Tags
            </button>
            <button
              onClick={() => setModalType('categorize')}
              className="btn-ghost py-1.5 px-2.5 text-xs gap-1.5 hover:bg-ink-800"
            >
              <Layers className="h-3.5 w-3.5 text-mist-400" />
              Categorize
            </button>
            {folders.length > 0 && (
              <button
                onClick={() => setModalType('folder')}
                className="btn-ghost py-1.5 px-2.5 text-xs gap-1.5 hover:bg-ink-800"
              >
                <Folder className="h-3.5 w-3.5 text-mist-400" />
                Move to Folder
              </button>
            )}
            <button
              onClick={() => setModalType('delete')}
              className="btn-ghost py-1.5 px-2.5 text-xs gap-1.5 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>

          <button
            onClick={onClearSelection}
            className="rounded-full p-1 text-mist-500 hover:bg-ink-800 hover:text-mist-200 ml-1"
            title="Clear Selection"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Confirmation & Action Modals */}
      <Modal
        open={Boolean(modalType)}
        onClose={() => setModalType(null)}
        title={
          modalType === 'delete'
            ? `Delete ${selectedIds.length} Assets?`
            : modalType === 'tag'
            ? `Add Tags to ${selectedIds.length} Assets`
            : modalType === 'categorize'
            ? `Change Category for ${selectedIds.length} Assets`
            : `Move ${selectedIds.length} Assets to Folder`
        }
        footer={
          <>
            <button onClick={() => setModalType(null)} className="btn-ghost text-xs">
              Cancel
            </button>
            <button
              onClick={handleBulkAction}
              disabled={busy}
              className={`btn-primary text-xs ${modalType === 'delete' ? 'bg-rose-600 hover:bg-rose-500' : ''}`}
            >
              {busy && <Spinner />}
              {modalType === 'delete' ? 'Confirm Deletion' : 'Apply Changes'}
            </button>
          </>
        }
      >
        {modalType === 'delete' && (
          <p className="text-xs text-mist-300 leading-relaxed">
            Are you sure you want to delete these {selectedIds.length} assets? They will be removed from your catalog and active scene pickers.
          </p>
        )}

        {modalType === 'tag' && (
          <Field label="Tags (Comma separated)" hint="e.g. hero, anime, background_scenery">
            <input
              className="field"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="character, scifi, neon"
              autoFocus
            />
          </Field>
        )}

        {modalType === 'categorize' && (
          <Field label="New Category">
            <select
              className="field"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value)}
            >
              <option value="character">Character</option>
              <option value="background">Background</option>
              <option value="prop">Prop</option>
              <option value="audio">Audio</option>
              <option value="animation">Animation / Lottie</option>
              <option value="photo">Photo</option>
              <option value="video">Video</option>
            </select>
          </Field>
        )}

        {modalType === 'folder' && (
          <Field label="Target Folder">
            <select
              className="field"
              value={folderInput}
              onChange={(e) => setFolderInput(e.target.value)}
            >
              <option value="">Root Library (No Folder)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  📁 {f.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </Modal>
    </>
  );
}
