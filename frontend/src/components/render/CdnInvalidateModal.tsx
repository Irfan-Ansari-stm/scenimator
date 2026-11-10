'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Globe, RefreshCw, X, Check } from 'lucide-react';
import { api } from '@/lib/api';

interface CdnInvalidateModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CdnInvalidateModal({ open, onClose, onSuccess }: CdnInvalidateModalProps) {
  const qc = useQueryClient();
  const [paths, setPaths] = useState('/*');

  const mutation = useMutation({
    mutationFn: (body: any) => api.render.cdn.invalidate(body),
    onSuccess: (data) => {
      toast.success('CDN Cache Invalidation Submitted', {
        description: `Batch ID: ${data.invalidationId} (${data.paths.join(', ')})`,
      });
      qc.invalidateQueries({ queryKey: ['render', 'cdn'] });
      onClose();
      if (onSuccess) onSuccess();
    },
    onError: (err: any) => {
      toast.error('Purge Failed', { description: err.message });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const splitPaths = paths
      .split('\n')
      .map((p) => p.trim())
      .filter(Boolean);

    mutation.mutate({ paths: splitPaths.length ? splitPaths : ['/*'] });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-ink-900 border border-ink-800 rounded-2xl w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-ink-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink-100">Purge CDN Edge Cache</h2>
              <p className="text-xs text-ink-400">Invalidate cached render outputs across global edge locations</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-ink-400 hover:text-ink-200 hover:bg-ink-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
              Paths to Invalidate (one per line)
            </label>
            <textarea
              rows={4}
              value={paths}
              onChange={(e) => setPaths(e.target.value)}
              placeholder="/*&#10;/exports/promo_*.mp4&#10;/exports/latest.json"
              className="w-full bg-ink-950 border border-ink-800 rounded-xl p-3 font-mono text-xs text-ink-100 focus:outline-none focus:border-brand-500"
            />
            <span className="text-[11px] text-ink-400 mt-1 block">
              Enter <code>/*</code> to invalidate all assets or specify glob patterns.
            </span>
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
              {mutation.isPending ? 'Submitting...' : 'Submit Invalidation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
