'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { HardDrive, X, CheckCircle2, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';

interface AddStorageProviderModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function AddStorageProviderModal({ open, onClose, onSuccess }: AddStorageProviderModalProps) {
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [providerType, setProviderType] = useState<'local' | 's3' | 'r2' | 's3_compatible'>('r2');
  const [endpoint, setEndpoint] = useState('https://<account-id>.r2.cloudflarestorage.com');
  const [bucketName, setBucketName] = useState('animatepro-exports');
  const [region, setRegion] = useState('auto');
  const [cdnDomain, setCdnDomain] = useState('https://cdn.animatepro.com');
  const [isDefault, setIsDefault] = useState(false);

  const mutation = useMutation({
    mutationFn: (body: any) => api.render.storage.createProvider(body),
    onSuccess: () => {
      toast.success('Storage Provider Added Successfully');
      qc.invalidateQueries({ queryKey: ['render', 'storage'] });
      onClose();
      if (onSuccess) onSuccess();
    },
    onError: (err: any) => {
      toast.error('Failed to configure storage provider', { description: err.message });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Provider name is required');
      return;
    }
    mutation.mutate({
      name,
      providerType,
      endpoint,
      bucketName,
      region,
      cdnDomain,
      isDefault,
      settings: {
        accessKeyId: '***MASKED_ON_SERVER***',
        useSsl: true,
      },
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-ink-900 border border-ink-800 rounded-2xl w-full max-w-xl shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-ink-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink-100">Add Storage / CDN Provider</h2>
              <p className="text-xs text-ink-400">Configure Amazon S3, Cloudflare R2, or Edge Storage</p>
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
          <div>
            <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
              Provider Display Name *
            </label>
            <input
              type="text"
              placeholder="e.g. Cloudflare R2 Production Bucket"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Storage Architecture
              </label>
              <select
                value={providerType}
                onChange={(e) => setProviderType(e.target.value as any)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              >
                <option value="r2">Cloudflare R2 (Zero Egress)</option>
                <option value="s3">Amazon S3</option>
                <option value="s3_compatible">MinIO / S3 Compatible</option>
                <option value="local">Local Filesystem Storage</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Bucket / Vault Name
              </label>
              <input
                type="text"
                value={bucketName}
                onChange={(e) => setBucketName(e.target.value)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
              S3 API Endpoint URL
            </label>
            <input
              type="text"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
              CDN Delivery Domain / Edge URL
            </label>
            <input
              type="text"
              placeholder="https://cdn.yourdomain.com"
              value={cdnDomain}
              onChange={(e) => setCdnDomain(e.target.value)}
              className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="flex items-center gap-2 p-3 bg-ink-950 border border-ink-800 rounded-xl">
            <input
              type="checkbox"
              id="isDefault"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="rounded border-ink-700 text-brand-500 focus:ring-brand-500"
            />
            <label htmlFor="isDefault" className="text-xs text-ink-300 cursor-pointer">
              Set as primary default destination for all future render outputs
            </label>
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
              {mutation.isPending ? 'Connecting...' : 'Save Storage Provider'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
