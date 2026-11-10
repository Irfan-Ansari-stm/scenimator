'use client';

import { 
  Building2, 
  FolderKanban, 
  Users, 
  Layers, 
  ShieldCheck, 
  Activity, 
  Clock, 
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Mail,
  Film
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Spinner, Badge } from '@/components/ui';
import { fmtDateTime } from '@/lib/utils';
import type { OrgStats } from '@/lib/types';

interface OrgCockpitProps {
  orgId: string;
}

export function OrgCockpit({ orgId }: OrgCockpitProps) {
  const { data, isLoading } = useQuery<OrgStats>({
    queryKey: ['org-stats', orgId],
    queryFn: () => api.orgs.stats(orgId),
    refetchInterval: 15000,
  });

  const m = data?.metrics;

  return (
    <div className="space-y-6">
      {/* Top High-Level Metrics Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Organizations & Workspaces */}
        <div className="rounded-2xl border border-ink-800 bg-ink-900/80 p-4 shadow-sm transition hover:border-ink-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-mist-400">Tenant Workspaces</span>
            <div className="rounded-lg bg-brand-500/10 p-2 text-brand-400">
              <FolderKanban className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-mist-100">
              {isLoading ? <Spinner /> : m?.total_workspaces ?? 0}
            </span>
            <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-0.5">
              <CheckCircle2 className="h-3 w-3" />
              {m?.active_workspaces ?? 0} active
            </span>
          </div>
          <p className="mt-1 text-[11px] text-mist-500">
            {m?.total_orgs ?? 1} organization(s) registered
          </p>
        </div>

        {/* Members & Seats */}
        <div className="rounded-2xl border border-ink-800 bg-ink-900/80 p-4 shadow-sm transition hover:border-ink-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-mist-400">Workspace Members</span>
            <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-mist-100">
              {isLoading ? <Spinner /> : m?.total_members ?? 0}
            </span>
            <span className="text-[11px] font-medium text-brand-400">
              {m?.admin_members ?? 0} admins
            </span>
          </div>
          <p className="mt-1 text-[11px] text-mist-500 flex items-center gap-1">
            <Mail className="h-3 w-3" />
            {m?.pending_invitations ?? 0} pending invitations
          </p>
        </div>

        {/* Departments & Teams */}
        <div className="rounded-2xl border border-ink-800 bg-ink-900/80 p-4 shadow-sm transition hover:border-ink-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-mist-400">Hierarchy & Teams</span>
            <div className="rounded-lg bg-key-500/10 p-2 text-key-400">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-mist-100">
              {isLoading ? <Spinner /> : m?.total_teams ?? 0}
            </span>
            <span className="text-[11px] font-medium text-mist-400">
              in {m?.total_departments ?? 0} depts
            </span>
          </div>
          <p className="mt-1 text-[11px] text-mist-500">
            Multi-unit studio workflow structure
          </p>
        </div>

        {/* Tenant Projects & Security */}
        <div className="rounded-2xl border border-ink-800 bg-ink-900/80 p-4 shadow-sm transition hover:border-ink-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-mist-400">Tenant Projects</span>
            <div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-400">
              <Film className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-mist-100">
              {isLoading ? <Spinner /> : m?.total_projects ?? 0}
            </span>
            <Badge tone="ok" className="text-[10px]">RLS Enforced</Badge>
          </div>
          <p className="mt-1 text-[11px] text-mist-500 flex items-center gap-1">
            <ShieldCheck className="h-3 w-3 text-emerald-400" />
            100% cryptographic isolation
          </p>
        </div>
      </div>

      {/* Live Recent Organization Activity Feed */}
      {data?.recentActivity && data.recentActivity.length > 0 && (
        <div className="rounded-2xl border border-ink-800 bg-ink-900/50 p-4">
          <div className="flex items-center justify-between border-b border-ink-800 pb-3 mb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand-400" />
              <h3 className="text-xs font-semibold text-mist-200 uppercase tracking-wider">
                Recent Organization Audit Trail
              </h3>
            </div>
            <span className="text-[11px] text-mist-500">Live PostgreSQL Events</span>
          </div>

          <div className="divide-y divide-ink-850">
            {data.recentActivity.slice(0, 5).map((act) => (
              <div key={act.id} className="flex items-center justify-between py-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="h-2 w-2 rounded-full bg-brand-400 shrink-0" />
                  <span className="font-mono text-mist-300 font-semibold">{act.action}</span>
                  <span className="text-mist-500 truncate max-w-xs sm:max-w-md">
                    {act.target_type && `${act.target_type}: `}
                    {act.target_id || ''}
                  </span>
                </div>
                <span className="text-[11px] text-mist-500 shrink-0 ml-3">
                  {fmtDateTime(act.created_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
