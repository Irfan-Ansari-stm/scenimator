'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Server, Copy, Check, X, ShieldAlert } from 'lucide-react';
import { api } from '@/lib/api';

interface RegisterWorkerModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function RegisterWorkerModal({ open, onClose, onSuccess }: RegisterWorkerModalProps) {
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [hostname, setHostname] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [maxConcurrency, setMaxConcurrency] = useState(4);
  const [registeredKey, setRegisteredKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const registerMutation = useMutation({
    mutationFn: (body: any) => api.render.workers.register(body),
    onSuccess: (data) => {
      setRegisteredKey(data.worker_key);
      toast.success('Worker Node Registered', {
        description: 'Save the secret worker authentication key. It will not be shown again.',
      });
      qc.invalidateQueries({ queryKey: ['render', 'workers'] });
      if (onSuccess) onSuccess();
    },
    onError: (err: any) => {
      toast.error('Registration Failed', { description: err.message });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Please specify a worker name');
      return;
    }
    registerMutation.mutate({
      name,
      hostname: hostname.trim() || 'worker-node.internal',
      ipAddress: ipAddress.trim() || '127.0.0.1',
      maxConcurrency,
      capabilities: ['mp4', 'webm', 'gif', 'mov', 'wav', 'mp3', 'h264', 'hevc', 'vp9'],
    });
  };

  const copyKey = () => {
    if (!registeredKey) return;
    navigator.clipboard.writeText(registeredKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('Worker key copied to clipboard');
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-ink-900 border border-ink-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between p-6 border-b border-ink-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink-100">Register Render Farm Node</h2>
              <p className="text-xs text-ink-400">Connect a dedicated rendering server or GPU cluster</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-ink-400 hover:text-ink-200 hover:bg-ink-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {registeredKey ? (
          <div className="p-6 space-y-5">
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-sm">
              <div className="flex items-center gap-2 font-semibold mb-1">
                <Check className="w-4 h-4" /> Node Registered Successfully
              </div>
              <p className="text-xs text-emerald-300/80">
                Configure your worker daemon with this secret key in the <code>X-Worker-Key</code> authentication header.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Secret Worker Key
              </label>
              <div className="flex items-center gap-2 bg-ink-950 border border-ink-800 rounded-xl p-3">
                <span className="font-mono text-xs text-brand-300 flex-1 break-all select-all">
                  {registeredKey}
                </span>
                <button
                  type="button"
                  onClick={copyKey}
                  className="p-2 bg-ink-800 hover:bg-ink-700 text-ink-200 rounded-lg transition-colors shrink-0"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="bg-ink-950 border border-ink-800 rounded-xl p-4 text-xs font-mono text-ink-400">
              <span className="text-ink-200 font-bold block mb-1">CLI Worker Agent Command:</span>
              <code>
                animatepro-worker --endpoint http://localhost:4000/api/render --key {registeredKey}
              </code>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-brand-500 hover:bg-brand-600 rounded-xl transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Worker Node Name *
              </label>
              <input
                type="text"
                placeholder="e.g. AWS Render Node C6i.4xlarge"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-4 py-2.5 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                  Hostname / FQDN
                </label>
                <input
                  type="text"
                  placeholder="node-03.render.internal"
                  value={hostname}
                  onChange={(e) => setHostname(e.target.value)}
                  className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                  IP Address
                </label>
                <input
                  type="text"
                  placeholder="10.0.4.15"
                  value={ipAddress}
                  onChange={(e) => setIpAddress(e.target.value)}
                  className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-300 uppercase tracking-wider mb-2">
                Max Concurrent Render Jobs
              </label>
              <input
                type="number"
                min={1}
                max={32}
                value={maxConcurrency}
                onChange={(e) => setMaxConcurrency(parseInt(e.target.value) || 4)}
                className="w-full bg-ink-950 border border-ink-800 rounded-xl px-3 py-2 text-sm text-ink-100 focus:outline-none focus:border-brand-500"
              />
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
                disabled={registerMutation.isPending}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-brand-500 hover:bg-brand-600 active:scale-95 rounded-xl shadow-lg shadow-brand-500/20 transition-all disabled:opacity-50"
              >
                {registerMutation.isPending ? 'Registering...' : 'Register Worker'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
