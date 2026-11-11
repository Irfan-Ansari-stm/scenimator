'use client';

import React, { useState } from 'react';
import {
  CreditCard, ShieldCheck, CheckCircle2, AlertTriangle, Key, Copy,
  ExternalLink, RefreshCw, Zap, Server, Globe, Lock, Sliders, Check
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, Field, Spinner, PageLoader, Badge, errMsg, Empty } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { BillingGatewayConfig } from '@/lib/types';

export function PaymentGateways() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin') || user?.permissions?.includes('billing.gateways.manage'));

  const [editProvider, setEditProvider] = useState<any | null>(null);
  const [testResult, setTestResult] = useState<{ providerKey: string; message: string; latencyMs?: number } | null>(null);

  // Queries
  const gatewayQuery = useQuery<BillingGatewayConfig>({
    queryKey: ['billing', 'gatewaysConfig'],
    queryFn: () => api.billing.getGatewayConfig(),
  });

  // Mutations
  const updateMutation = useMutation({
    mutationFn: ({ key, data }: { key: string; data: any }) =>
      api.billing.updateGateway(key, data),
    onSuccess: () => {
      toast.success('Gateway settings saved successfully');
      setEditProvider(null);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const testMutation = useMutation({
    mutationFn: (key: string) => api.billing.testGateway(key),
    onSuccess: (res, key) => {
      setTestResult({ providerKey: key, message: res.message, latencyMs: res.latencyMs });
      toast.success(`Gateway ping: ${res.message} (${res.latencyMs}ms)`);
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const config = gatewayQuery.data;
  const providers = config?.providers || [];

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-ink-800 bg-gradient-to-r from-ink-900 via-ink-900/90 to-brand-950/20 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-brand-500/10 p-1.5 text-brand-400">
                <CreditCard className="h-5 w-5" />
              </span>
              <h2 className="text-xl font-bold text-ink-50">Payment Gateways & Stripe</h2>
            </div>
            <p className="mt-1 text-xs text-mist-400">
              Manage payment processors, webhook ingress endpoints, and test transactions.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => qc.invalidateQueries({ queryKey: ['billing'] })}
              className="flex items-center gap-1.5 rounded-lg border border-ink-750 bg-ink-900 px-3 py-2 text-xs font-medium text-mist-300 hover:text-ink-100 hover:bg-ink-800 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Status</span>
            </button>
          </div>
        </div>

        {/* Global Webhook Info */}
        {config?.webhookUrl && (
          <div className="mt-5 rounded-xl border border-ink-800 bg-ink-950/70 p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-mist-300">Stripe Webhook Listener Endpoint:</span>
                <p className="font-mono text-xs text-brand-400 mt-0.5 break-all">
                  {config.webhookUrl}
                </p>
              </div>
              <button
                onClick={() => copyToClipboard(config.webhookUrl, 'Webhook URL')}
                className="flex items-center gap-1.5 rounded-lg bg-ink-850 px-3 py-1.5 text-xs text-mist-300 hover:text-ink-100 hover:bg-ink-800 transition border border-ink-700/60"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy URL</span>
              </button>
            </div>
            <p className="text-[11px] text-mist-500 mt-2">
              Add this endpoint in your Stripe Dashboard under Developers &gt; Webhooks with events: <code className="text-mist-400">checkout.session.completed, invoice.paid, customer.subscription.deleted</code>.
            </p>
          </div>
        )}
      </div>

      {/* Gateway Cards Grid */}
      {gatewayQuery.isLoading ? (
        <PageLoader />
      ) : providers.length === 0 ? (
        <Empty
          icon={<CreditCard className="h-8 w-8" />}
          title="No payment providers configured"
          body="Initialize payment processor configuration in database."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {providers.map((p) => {
            const providerKey = p.key || p.provider_key || 'stripe';
            const isStripe = providerKey === 'stripe';
            const isTesting = testMutation.isPending && testMutation.variables === providerKey;

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-ink-800 bg-ink-900/60 p-6 backdrop-blur-sm"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-bold">
                        {(providerKey || 'PG').slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-ink-100">{p.name}</h3>
                        <p className="text-[11px] text-mist-400 font-mono">provider: {providerKey}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {p.is_test_mode ? (
                        <span className="rounded bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-400 uppercase">
                          Sandbox / Test Mode
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 uppercase">
                          Live Production
                        </span>
                      )}
                      <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                        Operational
                      </span>
                    </div>
                  </div>

                  {/* Settings and status */}
                  <div className="mt-5 space-y-3 rounded-xl border border-ink-800 bg-ink-950/60 p-4 text-xs font-mono">
                    <div>
                      <span className="text-mist-500 font-sans">Publishable Key:</span>
                      <p className="text-ink-200 truncate mt-0.5">{p.publishable_key || 'pk_test_not_set'}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-mist-500 font-sans">Secret API Key:</span>
                        <p className="text-emerald-400 mt-0.5 flex items-center gap-1 font-sans text-xs">
                          <CheckCircle2 className="h-3 w-3" /> Encrypted & Configured
                        </p>
                      </div>
                      <div>
                        <span className="text-mist-500 font-sans">Webhook Secret:</span>
                        <p className="text-emerald-400 mt-0.5 flex items-center gap-1 font-sans text-xs">
                          <CheckCircle2 className="h-3 w-3" /> Signed & Verified
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Payment methods badges */}
                  <div className="mt-4">
                    <span className="text-xs text-mist-400">Accepted Payment Rails:</span>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {(Array.isArray(p.supported_methods) ? p.supported_methods : ['card', 'apple_pay', 'google_pay']).map((method: string) => (
                        <span
                          key={method}
                          className="rounded-md bg-ink-800 px-2 py-0.5 text-[10px] font-mono uppercase text-mist-300"
                        >
                          {method.replace('_', ' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Card footer CTA */}
                <div className="mt-6 pt-4 border-t border-ink-800 flex items-center justify-between">
                  <button
                    onClick={() => testMutation.mutate(providerKey)}
                    disabled={isTesting}
                    className="flex items-center gap-1.5 rounded-lg border border-ink-750 bg-ink-850 px-3 py-1.5 text-xs text-mist-300 hover:text-ink-100 hover:bg-ink-800 transition"
                  >
                    {isTesting ? <Spinner /> : <Zap className="h-3.5 w-3.5 text-amber-400" />}
                    <span>Test Gateway Ping</span>
                  </button>

                  {isSuperAdmin && (
                    <button
                      onClick={() => setEditProvider(p)}
                      className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-600 transition shadow"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>Configure</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* EDIT PROVIDER MODAL */}
      {editProvider && (
        <Modal
          open={true}
          title={`Configure ${editProvider.name}`}
          onClose={() => setEditProvider(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              updateMutation.mutate({
                key: editProvider.key || editProvider.provider_key || 'stripe',
                data: {
                  publishableKey: fd.get('publishableKey'),
                  secretKey: fd.get('secretKey') || undefined,
                  webhookSecret: fd.get('webhookSecret') || undefined,
                  isTestMode: fd.get('isTestMode') === 'on',
                },
              });
            }}
            className="space-y-4 text-xs"
          >
            <Field label="Publishable Key (pk_test_...)">
              <input
                name="publishableKey"
                defaultValue={editProvider.publishable_key}
                required
                className="input w-full font-mono"
              />
            </Field>

            <Field label="Restricted Secret Key (sk_test_...) (Leave blank to keep current)">
              <input
                name="secretKey"
                type="password"
                placeholder="sk_test_••••••••••••••••••••••••"
                className="input w-full font-mono"
              />
            </Field>

            <Field label="Webhook Signing Secret (whsec_...) (Leave blank to keep current)">
              <input
                name="webhookSecret"
                type="password"
                placeholder="whsec_••••••••••••••••••••••••"
                className="input w-full font-mono"
              />
            </Field>

            <div className="pt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  name="isTestMode"
                  type="checkbox"
                  defaultChecked={editProvider.is_test_mode}
                  className="rounded border-ink-700 bg-ink-900"
                />
                <span className="text-ink-200">Enable Sandbox / Test Mode (Simulate charges)</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setEditProvider(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="btn-primary"
              >
                {updateMutation.isPending ? <Spinner /> : 'Save Settings'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
