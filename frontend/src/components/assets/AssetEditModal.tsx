'use client';

import { useState, useEffect } from 'react';
import { Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { CreativeAsset, AssetFolder } from '@/lib/types';

interface AssetEditModalProps {
  asset: CreativeAsset | null;
  folders?: AssetFolder[];
  onClose: () => void;
  onSuccess?: () => void;
}

export function AssetEditModal({ asset, folders = [], onClose, onSuccess }: AssetEditModalProps) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [tags, setTags] = useState('');
  const [folderId, setFolderId] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (asset) {
      setName(asset.name || '');
      setDescription(asset.description || '');
      setCategory(asset.category || '');
      setSubcategory(asset.subcategory || '');
      setTags((asset.tags || []).join(', '));
      setFolderId(asset.folder_id || '');
      setIsFeatured(Boolean(asset.isFeatured));
    }
  }, [asset]);

  if (!asset) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.assets.update(asset.id, {
        name: name.trim(),
        description: description.trim() || undefined,
        category: category || undefined,
        subcategory: subcategory.trim() || undefined,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        folderId: folderId || undefined,
        isFeatured
      });
      toast.success('Asset metadata updated successfully');
      qc.invalidateQueries({ queryKey: ['assets'] });
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title="Edit Asset Metadata"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ghost text-xs">
            Cancel
          </button>
          <button
            type="submit"
            form="edit-asset-form"
            disabled={busy || !name.trim()}
            className="btn-primary text-xs"
          >
            {busy && <Spinner />}
            Save Changes
          </button>
        </>
      }
    >
      <form id="edit-asset-form" onSubmit={handleSubmit} className="space-y-4">
        <Field label="Asset Name">
          <input
            className="field"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Hero Character Vector"
          />
        </Field>

        <Field label="Description (Optional)">
          <textarea
            className="field h-20 resize-none"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the asset, artistic style, or animation guidance..."
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <select
              className="field"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="character">Character</option>
              <option value="background">Background</option>
              <option value="prop">Prop</option>
              <option value="audio">Audio</option>
              <option value="animation">Animation / Lottie</option>
              <option value="photo">Photo</option>
              <option value="video">Video</option>
              <option value="illustration">Illustration</option>
            </select>
          </Field>

          <Field label="Subcategory">
            <input
              className="field"
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              placeholder="e.g. rigged_avatars, nature"
            />
          </Field>
        </div>

        {folders.length > 0 && (
          <Field label="Organize into Folder">
            <select
              className="field"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
            >
              <option value="">None (Root Library)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  📁 {f.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Tags" hint="Comma-separated tags for search indexing">
          <input
            className="field"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="vector, character, walk_cycle"
          />
        </Field>

        <label className="flex items-center gap-2 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={isFeatured}
            onChange={(e) => setIsFeatured(e.target.checked)}
            className="rounded border-ink-700 bg-ink-800 text-brand-500 focus:ring-brand-500/30"
          />
          <span className="text-xs text-mist-300 font-medium">Pin as Featured Catalog Asset</span>
        </label>
      </form>
    </Modal>
  );
}
