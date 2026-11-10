'use client';

import React, { useState } from 'react';
import { 
  ShieldCheck, ShieldAlert, Lock, Database, HardDrive, Cpu, 
  Layers, RefreshCw, CheckCircle2, AlertTriangle, Play, FileCode, Check 
} from 'lucide-react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { PageLoader, Spinner, Badge } from '@/components/ui';
import type { TenantIsolationReport } from '@/lib/types';

interface TenantIsolationCockpitProps {
  orgId: string;
  admin: boolean;
}

export function TenantIsolationCockpit({ orgId, admin }: TenantIsolationCockpitProps) {
  const [testResults, setTestResults] = useState<{ test: string; status: string; detail: string }[] | null>(null);

  const { data: report, isLoading, refetch, isRefetching } = useQuery<TenantIsolationReport>({
    queryKey: ['tenant-isolation', orgId],
    queryFn: () => api.orgs.getIsolation(orgId),
    enabled: Boolean(orgId)
  });

  const testMutation = useMutation({
    mutationFn: () => api.orgs.testIsolation(orgId),
    onSuccess: (data: any) => {
      setTestResults(data.results || data.auditResults || []);
      toast.success('Cross-tenant security verification completed.');
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to execute cross-tenant security test.');
    }
  });

  if (isLoading || !report) {
    return <PageLoader />;
  }

  const { tenant, isolation } = report;

  return (
    <div className="space-y-8">
      {/* Top Banner: Verification Status */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/40 via-ink-900 to-ink-950 p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold tracking-tight text-white">Multi-Tenant Cryptographic Isolation</h2>
                <Badge tone="good">RLS Active</Badge>
                <Badge tone="brand">{tenant.data_residency?.toUpperCase() || 'US'} Region</Badge>
              </div>
              <p className="mt-1 text-sm text-mist-300 max-w-2xl">
                All data, studio projects, keyframe timelines, asset blobs, and AI inference queues are bound strictly to Tenant ID <span className="font-mono text-emerald-300 font-semibold">{tenant.id}</span> with PostgreSQL Row-Level Security policies.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => refetch()}
              disabled={isRefetching}
              className="btn-ghost text-xs flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {admin && (
              <button
                onClick={() => testMutation.mutate()}
                disabled={testMutation.isPending}
                className="btn-primary text-xs flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/40"
              >
                {testMutation.isPending ? <Spinner /> : <Play className="h-3.5 w-3.5 fill-current" />}
                Run Security Boundary Audit
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Isolation Architecture & Scopes Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="panel p-5 bg-ink-900/60 border border-ink-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Database Engine</span>
            <Database className="h-4 w-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            {isolation.isolationMetrics?.projects || 0}
          </div>
          <p className="text-[11px] text-mist-400">
            Isolated project schemas protected by PostgreSQL RLS
          </p>
        </div>

        <div className="panel p-5 bg-ink-900/60 border border-ink-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Asset Storage</span>
            <HardDrive className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            {isolation.isolationMetrics?.assets || 0}
          </div>
          <p className="text-[11px] text-mist-400">
            Encrypted blobs in tenant dedicated S3 namespace
          </p>
        </div>

        <div className="panel p-5 bg-ink-900/60 border border-ink-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">AI Inference Ledger</span>
            <Cpu className="h-4 w-4 text-purple-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            {isolation.isolationMetrics?.aiGenerations || 0}
          </div>
          <p className="text-[11px] text-mist-400">
            Cryptographically sealed credit quota and prompts
          </p>
        </div>

        <div className="panel p-5 bg-ink-900/60 border border-ink-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Render Farm Queue</span>
            <Layers className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            {isolation.isolationMetrics?.renderJobs || 0}
          </div>
          <p className="text-[11px] text-mist-400">
            Strictly scoped worker execution partitions
          </p>
        </div>
      </div>

      {/* Namespace Partitions Details */}
      <div className="panel p-6 bg-ink-900/50 border border-ink-800 rounded-xl space-y-5">
        <h3 className="text-base font-semibold text-white flex items-center gap-2">
          <Lock className="h-4 w-4 text-brand-400" />
          Partition Namespaces & Boundary Configurations
        </h3>

        <div className="space-y-3 font-mono text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-ink-950/80 border border-ink-800/80">
            <span className="text-mist-400">Primary Tenant UUID</span>
            <span className="text-brand-300 font-semibold select-all">{tenant.id}</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-ink-950/80 border border-ink-800/80">
            <span className="text-mist-400">Tenant Slug Identifier</span>
            <span className="text-mist-200 font-semibold">{tenant.slug}</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-ink-950/80 border border-ink-800/80">
            <span className="text-mist-400">Encrypted Blob S3 Path</span>
            <span className="text-emerald-300 truncate max-w-md">{isolation.storageNamespace}</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-ink-950/80 border border-ink-800/80">
            <span className="text-mist-400">Render Queue Partition Key</span>
            <span className="text-amber-300 truncate max-w-md">{isolation.renderNamespace}</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-ink-950/80 border border-ink-800/80">
            <span className="text-mist-400">AI Credit Metering Ledger Key</span>
            <span className="text-purple-300 truncate max-w-md">{isolation.aiCreditsNamespace}</span>
          </div>
        </div>
      </div>

      {/* Security Boundary Audit Results */}
      {testResults && (
        <div className="panel p-6 bg-ink-900/60 border border-ink-800 rounded-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <h3 className="text-base font-semibold text-white">Live Boundary Audit Execution Results</h3>
            </div>
            <span className="text-xs text-mist-400">
              {testResults.filter(t => t.status === 'PASSED').length} of {testResults.length} assertions passed
            </span>
          </div>

          <div className="divide-y divide-ink-800/80 rounded-lg border border-ink-800 bg-ink-950/60">
            {testResults.map((res, idx) => (
              <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-white">{res.test}</span>
                    <Badge tone={res.status === 'PASSED' ? 'good' : 'bad'}>{res.status}</Badge>
                  </div>
                  <p className="text-xs text-mist-400">{res.detail}</p>
                </div>
                <div className="text-right">
                  {res.status === 'PASSED' ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                      <Check className="h-3.5 w-3.5" /> Isolated
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-rose-400 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" /> Leak Detected
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
