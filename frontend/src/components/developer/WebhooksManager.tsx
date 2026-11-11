'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Webhook, Plus, RefreshCw, Send, CheckCircle2,
  XCircle, Clock, Trash2, Edit3, Shield, RotateCw,
  Copy, Check
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, Field, PageLoader, Empty, errMsg, Badge, Spinner } from '@/components/ui';
import { fmtDate, cn } from '@/lib/utils';
import type { WebhookItem, WebhookDeliveryItem } from '@/lib/types';

export function WebhooksManager() {
  const qc = useQueryClient();

  // Active view: 'endpoints' | 'deliveries'
  const [activeTab, setActiveTab] = useState<'endpoints' | 'deliveries'>('endpoints');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<WebhookItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WebhookItem | null>(null);
  const [inspectDelivery, setInspectDelivery] = useState<WebhookDeliveryItem | null>(null);
  const [copiedSecretId, setCopiedSecretId] = useState<string | null>(null);

  // Form state
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [retryLimit, setRetryLimit] = useState(5);
  const [timeoutSeconds, setTimeoutSeconds] = useState(15);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'project.created',
    'render.completed',
    'ai.generation.completed',
  ]);

  // Queries
  const statsQuery = useQuery({
    queryKey: ['developer', 'webhooks', 'stats'],
    queryFn: () => api.developer.getWebhookStats(),
  });

  const webhooksQuery = useQuery({
    queryKey: ['developer', 'webhooks', 'list'],
    queryFn: () => api.developer.listWebhooks(),
  });

  const eventsQuery = useQuery({
    queryKey: ['developer', 'webhooks', 'events'],
    queryFn: () => api.developer.getEvents(),
  });

  const deliveriesQuery = useQuery({
    queryKey: ['developer', 'webhooks', 'deliveries', { status: statusFilter }],
    queryFn: () =>
      api.developer.listDeliveries({
        status: statusFilter !== 'all' ? statusFilter : undefined,
        limit: 50,
      }),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: any) => api.developer.createWebhook(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['developer', 'webhooks'] });
      setCreateModalOpen(false);
      setUrl('');
      setDescription('');
      toast.success('Webhook endpoint registered successfully!');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      api.developer.updateWebhook(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['developer', 'webhooks'] });
      setEditTarget(null);
      toast.success('Webhook endpoint updated.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const testMutation = useMutation({
    mutationFn: ({ id, eventType }: { id: string; eventType?: string }) =>
      api.developer.testWebhook(id, eventType),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['developer', 'webhooks'] });
      if (res.delivery.status === 'delivered') {
        toast.success(`Test delivery succeeded! HTTP ${res.delivery.response_status} (${res.latencyMs}ms)`);
      } else {
        toast.error(`Test delivery failed: HTTP ${res.delivery.response_status} (${res.delivery.error_message || 'Timeout'})`);
      }
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const rotateSecretMutation = useMutation({
    mutationFn: (id: string) => api.developer.rotateWebhookSecret(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['developer', 'webhooks'] });
      toast.success('Signing secret rotated successfully.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.developer.deleteWebhook(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['developer', 'webhooks'] });
      setDeleteTarget(null);
      toast.success('Webhook endpoint removed.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const retryMutation = useMutation({
    mutationFn: (deliveryId: string) => api.developer.retryDelivery(deliveryId),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['developer', 'webhooks'] });
      if (inspectDelivery?.id === updated.id) {
        setInspectDelivery(updated);
      }
      toast.success(`Delivery retried: HTTP ${updated.response_status} (${updated.status})`);
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const webhooks = webhooksQuery.data || [];
  const eventsList = eventsQuery.data || [];
  const deliveries = deliveriesQuery.data?.deliveries || [];

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSecretId(id);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopiedSecretId(null), 2000);
  };

  const toggleEvent = (ev: string) => {
    setSelectedEvents((prev) =>
      prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev]
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP METRICS CARDS */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-mist-400">
            <span>Configured Endpoints</span>
            <Webhook className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {stats?.totalEndpoints ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-mist-500">
            {stats?.activeEndpoints ?? 0} active listeners
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>Successful Deliveries</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-300 tracking-tight">
            {stats?.successfulDeliveries?.toLocaleString() ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-emerald-400/70">
            {stats?.avgLatencyMs ?? 0}ms average response
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
          <div className="flex items-center justify-between text-xs text-rose-300">
            <span>Failed Deliveries</span>
            <XCircle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-300 tracking-tight">
            {stats?.failedDeliveries ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-rose-400/70">With automated backoff retry</div>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-mist-400">
            <span>Security Standard</span>
            <Shield className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            HMAC-SHA256
          </div>
          <div className="mt-1 text-[11px] text-mist-500">Timestamped & replayed safe</div>
        </div>
      </div>

      {/* 2. SUB-NAVIGATION & ACTION BAR */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-ink-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('endpoints')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-semibold transition',
              activeTab === 'endpoints'
                ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
                : 'text-mist-400 hover:text-white'
            )}
          >
            Registered Endpoints ({webhooks.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('deliveries')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-semibold transition',
              activeTab === 'deliveries'
                ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
                : 'text-mist-400 hover:text-white'
            )}
          >
            Live Delivery Logs ({deliveries.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'deliveries' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input w-36 text-xs"
            >
              <option value="all">All Deliveries</option>
              <option value="delivered">Delivered (2xx)</option>
              <option value="failed">Failed (4xx/5xx)</option>
            </select>
          )}

          <button
            type="button"
            onClick={() => qc.invalidateQueries({ queryKey: ['developer', 'webhooks'] })}
            className="btn-ghost flex items-center gap-1.5 text-xs text-mist-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="btn-primary flex items-center gap-1.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Add Webhook Endpoint</span>
          </button>
        </div>
      </div>

      {/* 3. ENDPOINTS LIST TAB */}
      {activeTab === 'endpoints' && (
        <>
          {webhooksQuery.isLoading ? (
            <PageLoader />
          ) : webhooks.length === 0 ? (
            <Empty
              icon={<Webhook className="h-8 w-8" />}
              title="No webhook endpoints configured"
              body="Register an HTTP/HTTPS endpoint to receive real-time notifications when animation scenes render, projects finish, or AI generates keyframes."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {webhooks.map((wh) => (
                <div
                  key={wh.id}
                  className="rounded-xl border border-ink-800 bg-ink-950 p-5 shadow-sm transition hover:border-ink-750"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-white break-all">
                          {wh.url}
                        </span>
                        {wh.is_active ? (
                          <Badge tone="good">Active</Badge>
                        ) : (
                          <Badge tone="warn">Disabled</Badge>
                        )}
                      </div>
                      {wh.description && (
                        <p className="mt-1 text-xs text-mist-400">{wh.description}</p>
                      )}

                      {/* Signing Secret Bar */}
                      <div className="mt-3 flex items-center gap-2 text-xs">
                        <span className="text-mist-500">Signing Secret:</span>
                        <code className="rounded bg-ink-900 border border-ink-800 px-2 py-0.5 font-mono text-[11px] text-emerald-400">
                          {wh.signing_secret || 'whsec_••••••••••••••••'}
                        </code>
                        {wh.signing_secret && (
                          <button
                            type="button"
                            onClick={() => handleCopy(wh.signing_secret!, wh.id)}
                            title="Copy Signing Secret"
                            className="text-mist-500 hover:text-white"
                          >
                            {copiedSecretId === wh.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => rotateSecretMutation.mutate(wh.id)}
                          disabled={rotateSecretMutation.isPending}
                          title="Rotate Secret"
                          className="text-mist-500 hover:text-amber-300 ml-1"
                        >
                          <RotateCw className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={testMutation.isPending}
                        onClick={() => testMutation.mutate({ id: wh.id })}
                        className="btn-ghost flex items-center gap-1.5 text-xs text-amber-300 hover:bg-amber-500/10"
                      >
                        {testMutation.isPending ? <Spinner /> : <Send className="h-3.5 w-3.5" />}
                        <span>Send Test Ping</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditTarget(wh)}
                        className="rounded p-1.5 text-mist-400 hover:bg-ink-850 hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(wh)}
                        className="rounded p-1.5 text-mist-400 hover:bg-rose-500/20 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Event Subscriptions Pill Badges */}
                  <div className="mt-4 pt-3 border-t border-ink-850 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[11px] text-mist-500 font-semibold uppercase mr-1">
                      Subscribed Events:
                    </span>
                    {wh.event_types.map((ev) => (
                      <span
                        key={ev}
                        className="rounded bg-brand-500/10 border border-brand-500/20 px-2 py-0.5 font-mono text-[10px] text-brand-300"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* 4. LIVE DELIVERY LOGS TAB */}
      {activeTab === 'deliveries' && (
        <>
          {deliveriesQuery.isLoading ? (
            <PageLoader />
          ) : deliveries.length === 0 ? (
            <Empty
              icon={<Clock className="h-8 w-8" />}
              title="No delivery logs found"
              body="Deliveries will appear here as AnimatePro triggers events to your registered endpoints."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-950 shadow-sm">
              <table className="w-full text-left text-xs text-mist-300">
                <thead className="border-b border-ink-800 bg-ink-900/60 text-[11px] font-semibold uppercase text-mist-400">
                  <tr>
                    <th className="px-4 py-3">Event Type</th>
                    <th className="px-3 py-3">Status / Response</th>
                    <th className="px-3 py-3">Destination Endpoint</th>
                    <th className="px-3 py-3">Attempts</th>
                    <th className="px-3 py-3">Latency</th>
                    <th className="px-3 py-3">Timestamp</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-850">
                  {deliveries.map((del) => {
                    const isSuccess = del.status === 'delivered';
                    return (
                      <tr key={del.id} className="hover:bg-ink-900/40 transition">
                        <td className="px-4 py-3">
                          <span className="rounded bg-ink-850 px-2 py-0.5 font-mono text-[11px] text-brand-300 border border-ink-800 font-semibold">
                            {del.event_type}
                          </span>
                        </td>

                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5 font-mono font-bold">
                            {isSuccess ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-rose-400" />
                            )}
                            <span className={isSuccess ? 'text-emerald-400' : 'text-rose-400'}>
                              {del.response_status || '504'}
                            </span>
                          </div>
                        </td>

                        <td className="px-3 py-3 font-mono text-[11px] text-mist-400 max-w-xs truncate">
                          {del.webhook_url}
                        </td>

                        <td className="px-3 py-3 text-mist-400">
                          {del.attempt_count} / {del.max_attempts}
                        </td>

                        <td className="px-3 py-3 font-mono text-mist-400">
                          {del.latency_ms}ms
                        </td>

                        <td className="px-3 py-3 text-mist-400">
                          {fmtDate(del.created_at)}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectDelivery(del)}
                              className="rounded px-2 py-1 text-xs text-mist-300 hover:bg-ink-850 hover:text-white"
                            >
                              Inspect
                            </button>
                            <button
                              type="button"
                              disabled={retryMutation.isPending}
                              onClick={() => retryMutation.mutate(del.id)}
                              className="rounded px-2 py-1 text-xs text-amber-300 hover:bg-amber-500/10"
                            >
                              Retry
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* 5. CREATE WEBHOOK MODAL */}
      {createModalOpen && (
        <Modal
          open={true}
          title="Register Webhook Endpoint"
          onClose={() => setCreateModalOpen(false)}
          wide
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (selectedEvents.length === 0) {
                toast.error('Select at least one event type.');
                return;
              }
              createMutation.mutate({
                url,
                description,
                eventTypes: selectedEvents,
                retryLimit: Number(retryLimit),
                timeoutSeconds: Number(timeoutSeconds),
              });
            }}
            className="space-y-4 text-xs"
          >
            <Field label="Destination Endpoint URL (HTTPS Required)">
              <input
                type="url"
                placeholder="https://api.yourstudio.com/v1/webhooks/animatepro"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
                className="input w-full font-mono"
              />
            </Field>

            <Field label="Description (Optional)">
              <input
                type="text"
                placeholder="Production rendering listener, CI/CD pipeline hook"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="input w-full"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Max Automated Retries">
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={retryLimit}
                  onChange={(e) => setRetryLimit(Number(e.target.value))}
                  className="input w-full"
                />
              </Field>
              <Field label="Timeout (Seconds)">
                <input
                  type="number"
                  min={3}
                  max={60}
                  value={timeoutSeconds}
                  onChange={(e) => setTimeoutSeconds(Number(e.target.value))}
                  className="input w-full"
                />
              </Field>
            </div>

            {/* Event Registry Checkboxes */}
            <div>
              <span className="font-bold text-mist-200 block mb-2">
                Subscribed Event Types:
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-52 overflow-y-auto pr-1">
                {eventsList.map((ev) => {
                  const isChecked = selectedEvents.includes(ev.event);
                  return (
                    <label
                      key={ev.event}
                      className={cn(
                        'flex items-start gap-2.5 rounded-lg border p-2 cursor-pointer transition',
                        isChecked
                          ? 'border-brand-500/40 bg-brand-500/10 text-mist-100'
                          : 'border-ink-800 bg-ink-900/40 text-mist-400 hover:border-ink-750'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleEvent(ev.event)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-ink-800 bg-ink-900 text-brand-500 focus:ring-0"
                      />
                      <div>
                        <div className="font-mono font-semibold text-[11px] text-brand-400">
                          {ev.event}
                        </div>
                        <div className="text-[10px] text-mist-400 leading-snug">
                          {ev.description}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Registering...' : 'Register Endpoint'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* 6. EDIT WEBHOOK MODAL */}
      {editTarget && (
        <Modal
          open={true}
          title="Configure Webhook Endpoint"
          onClose={() => setEditTarget(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              updateMutation.mutate({
                id: editTarget.id,
                data: {
                  url: fd.get('url'),
                  description: fd.get('description'),
                  retryLimit: Number(fd.get('retryLimit')),
                  timeoutSeconds: Number(fd.get('timeoutSeconds')),
                  isActive: fd.get('isActive') === 'on',
                },
              });
            }}
            className="space-y-4 text-xs"
          >
            <Field label="Endpoint URL">
              <input
                name="url"
                defaultValue={editTarget.url}
                required
                className="input w-full font-mono"
              />
            </Field>

            <Field label="Description">
              <input
                name="description"
                defaultValue={editTarget.description || ''}
                className="input w-full"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Max Retries">
                <input
                  name="retryLimit"
                  type="number"
                  defaultValue={editTarget.retry_limit}
                  className="input w-full"
                />
              </Field>
              <Field label="Timeout (s)">
                <input
                  name="timeoutSeconds"
                  type="number"
                  defaultValue={editTarget.timeout_seconds}
                  className="input w-full"
                />
              </Field>
            </div>

            <label className="flex items-center gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={editTarget.is_active}
                className="h-3.5 w-3.5 rounded border-ink-800 bg-ink-900 text-brand-500 focus:ring-0"
              />
              <span className="font-semibold text-mist-200">Active Listener Enabled</span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="btn-primary"
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* 7. DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <Modal
          open={true}
          title="Delete Webhook Endpoint"
          onClose={() => setDeleteTarget(null)}
        >
          <div className="space-y-4 text-xs">
            <p className="text-mist-300">
              Are you sure you want to delete the endpoint <code className="text-rose-400 font-mono break-all">{deleteTarget.url}</code>? All event dispatching to this destination will cease immediately.
            </p>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 font-semibold text-white hover:bg-rose-500 transition disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 8. INSPECT DELIVERY MODAL */}
      {inspectDelivery && (
        <Modal
          open={true}
          title="Webhook Delivery Inspector"
          onClose={() => setInspectDelivery(null)}
          wide
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-ink-800 bg-ink-950 p-3">
              <div>
                <span className="text-mist-500">Event:</span>
                <div className="font-mono font-bold text-brand-400">{inspectDelivery.event_type}</div>
              </div>
              <div>
                <span className="text-mist-500">HTTP Status:</span>
                <div className="font-mono font-bold text-mist-100">{inspectDelivery.response_status || '504'}</div>
              </div>
              <div>
                <span className="text-mist-500">Latency:</span>
                <div className="font-mono text-mist-200">{inspectDelivery.latency_ms}ms</div>
              </div>
              <div>
                <span className="text-mist-500">Attempts:</span>
                <div className="text-mist-200">{inspectDelivery.attempt_count} of {inspectDelivery.max_attempts}</div>
              </div>
            </div>

            {inspectDelivery.error_message && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-300 text-xs">
                <strong>Delivery Error: </strong> {inspectDelivery.error_message}
              </div>
            )}

            <div>
              <span className="font-bold text-mist-200 block mb-1">Signed JSON Payload:</span>
              <pre className="rounded-xl border border-ink-800 bg-ink-950 p-3 font-mono text-[11px] text-emerald-400 overflow-x-auto max-h-56">
                {JSON.stringify(inspectDelivery.payload, null, 2)}
              </pre>
            </div>

            {inspectDelivery.response_body && (
              <div>
                <span className="font-bold text-mist-200 block mb-1">Server Response Body:</span>
                <pre className="rounded-xl border border-ink-800 bg-ink-950 p-3 font-mono text-[11px] text-mist-300 overflow-x-auto max-h-36">
                  {inspectDelivery.response_body}
                </pre>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button
                type="button"
                disabled={retryMutation.isPending}
                onClick={() => retryMutation.mutate(inspectDelivery.id)}
                className="btn-primary"
              >
                {retryMutation.isPending ? 'Retrying...' : 'Re-send Delivery Now'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
