'use client';

import React, { useState } from 'react';
import { 
  Mail, Plus, Search, RefreshCw, XCircle, Copy, Check, Clock, 
  Send, Users, Shield, Calendar, ArrowRight, CheckCircle2, AlertTriangle, Building2
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import { Badge, Modal, Spinner, errMsg } from '@/components/ui';
import type { InvitationStats, UserInvitationItem } from '@/lib/types';

export function InvitationsManager() {
  const { orgId, user } = useAuth();
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const limit = 15;

  // Modals state
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [newInviteLink, setNewInviteLink] = useState<{ email: string; token: string; link: string }[] | null>(null);

  // Form state
  const [emailsInput, setEmailsInput] = useState('');
  const [roleInput, setRoleInput] = useState<'viewer' | 'editor' | 'admin' | 'owner'>('editor');
  const [expiresDays, setExpiresDays] = useState(7);
  const [welcomeMessage, setWelcomeMessage] = useState('');

  // 1. Fetch Stats
  const { data: stats, isLoading: statsLoading } = useQuery<InvitationStats>({
    queryKey: ['users', 'invitations', 'stats'],
    queryFn: () => api.users.invitationStats(),
  });

  // 2. Fetch Invitations List
  const { data: invitationsData, isLoading: listLoading, refetch } = useQuery<{ invitations: UserInvitationItem[]; total: number; page: number; totalPages: number }>({
    queryKey: ['users', 'invitations', 'list', search, statusFilter, page],
    queryFn: () => api.users.listInvitations({
      search: search || undefined,
      status: statusFilter === 'all' ? undefined : statusFilter,
      page,
      limit,
    }),
  });

  // Create Invitation Mutation
  const inviteMutation = useMutation({
    mutationFn: () => {
      const emailList = emailsInput
        .split(/[\n,]+/)
        .map((e) => e.trim())
        .filter((e) => e.length > 0 && e.includes('@'));

      if (emailList.length === 0) throw new Error('Please enter at least one valid email address.');

      return api.users.createInvitation({
        emails: emailList.length === 1 ? emailList[0] : emailList,
        orgId: orgId || undefined,
        role: roleInput,
        expiresDays,
        welcomeMessage: welcomeMessage.trim() || undefined,
      });
    },
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['users', 'invitations'] });
      setEmailsInput('');
      setWelcomeMessage('');
      setInviteModalOpen(false);

      if (res.invitations && res.invitations.length > 0) {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const links = res.invitations.map((inv: any) => ({
          email: inv.email,
          token: inv.rawToken,
          link: `${origin}/invite/${inv.rawToken}`,
        }));
        setNewInviteLink(links);
        toast.success(`Successfully generated ${res.invitations.length} invitation(s).`);
      } else {
        toast.success('Invitation dispatched successfully.');
      }
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Resend Mutation
  const resendMutation = useMutation({
    mutationFn: (id: string) => api.users.resendInvitation(id),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['users', 'invitations'] });
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      if (res.rawToken) {
        setNewInviteLink([{
          email: res.email,
          token: res.rawToken,
          link: `${origin}/invite/${res.rawToken}`,
        }]);
      }
      toast.success('Invitation refreshed and 7-day token reissued.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Revoke Mutation
  const revokeMutation = useMutation({
    mutationFn: (id: string) => api.users.revokeInvitation(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users', 'invitations'] });
      toast.success('Invitation revoked immediately.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedToken(key);
    toast.success('Copied invitation link to clipboard');
    setTimeout(() => setCopiedToken(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* 1. METRICS ROW */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400 text-xs font-medium">
            <span>Total Invitations</span>
            <Mail className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {stats?.totalInvitations ?? (stats as any)?.total ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-mist-500">All-time dispatched</div>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <div className="flex items-center justify-between text-amber-300 text-xs font-medium">
            <span>Pending Onboarding</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300 tracking-tight">
            {stats?.pendingInvitations ?? (stats as any)?.pending ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-amber-400/70">Awaiting user acceptance</div>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between text-emerald-300 text-xs font-medium">
            <span>Accepted & Joined</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-300 tracking-tight">
            {stats?.acceptedInvitations ?? (stats as any)?.accepted ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-emerald-400/70">Onboarded workspace members</div>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
          <div className="flex items-center justify-between text-rose-300 text-xs font-medium">
            <span>Expired / Revoked</span>
            <XCircle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-300 tracking-tight">
            {((stats?.expiredInvitations ?? (stats as any)?.expired ?? 0) + (stats?.revokedInvitations ?? (stats as any)?.revoked ?? 0))}
          </div>
          <div className="mt-1 text-[11px] text-rose-400/70">{stats?.expiredInvitations ?? (stats as any)?.expired ?? 0} expired, {stats?.revokedInvitations ?? (stats as any)?.revoked ?? 0} revoked</div>
        </div>
      </div>

      {/* 2. ACTIONS & FILTER BAR */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-mist-500" />
            <input
              type="text"
              placeholder="Search by email..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-ink-700 bg-ink-900/90 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1 rounded-lg border border-ink-800 bg-ink-900/90 p-0.5 text-xs">
            {(['all', 'pending', 'accepted', 'expired', 'revoked'] as const).map((s) => (
              <button
                key={s}
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
                className={cn(
                  'rounded px-2.5 py-1 capitalize transition',
                  statusFilter === s
                    ? 'bg-brand-500/20 text-brand-300 font-semibold'
                    : 'text-mist-400 hover:text-mist-200'
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => setInviteModalOpen(true)}
          className="btn-primary inline-flex items-center justify-center gap-1.5 text-xs py-1.5 px-3 shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Invite Members
        </button>
      </div>

      {/* 3. INVITATIONS TABLE */}
      <div className="overflow-hidden rounded-xl border border-ink-800 bg-ink-900/40">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 bg-ink-900/80 text-mist-400 font-medium">
              <tr>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Assigned Role</th>
                <th className="px-4 py-3">Invited By</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Sent / Expires</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-mist-200">
              {listLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-mist-400">
                    <Spinner className="mx-auto mb-2" />
                    Loading invitations...
                  </td>
                </tr>
              ) : !invitationsData?.invitations || invitationsData.invitations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-mist-400">
                    <Mail className="mx-auto mb-2 h-7 w-7 text-ink-600" />
                    <p className="font-medium text-mist-300">No invitations found</p>
                    <p className="text-[11px] text-mist-500 mt-0.5">
                      {search || statusFilter !== 'all' ? 'Try adjusting your filters' : 'Invite your first team members to get started'}
                    </p>
                  </td>
                </tr>
              ) : (
                invitationsData.invitations.map((inv) => {
                  const expDateStr = (inv as any).expires_at || inv.expiresAt;
                  const isPending = inv.status === 'pending';
                  const isExpired = inv.status === 'expired' || (isPending && Boolean(expDateStr) && new Date(expDateStr) < new Date());
                  const isAccepted = inv.status === 'accepted';
                  const isRevoked = inv.status === 'revoked';

                  return (
                    <tr key={inv.id} className="hover:bg-ink-850/40 transition">
                      {/* Recipient */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-ink-800 flex items-center justify-center font-medium text-mist-300">
                            {inv.email.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-semibold text-white block truncate max-w-[200px]">{inv.email}</span>
                            {((inv as any).welcome_message || inv.welcomeMessage) && (
                              <span className="text-[10px] text-mist-400 block truncate max-w-[180px] italic">
                                "{((inv as any).welcome_message || inv.welcomeMessage)}"
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Assigned Role */}
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded bg-ink-800 px-2 py-0.5 text-[11px] font-mono text-mist-200 capitalize">
                          <Shield className="h-3 w-3 text-mist-400" />
                          {inv.role}
                        </span>
                      </td>

                      {/* Invited By */}
                      <td className="px-4 py-3 text-mist-300">
                        <span className="block truncate max-w-[140px]">{((inv as any).invited_by_name || inv.invitedByName || 'System Admin')}</span>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        {isAccepted ? (
                          <Badge tone="good">Accepted</Badge>
                        ) : isRevoked ? (
                          <Badge tone="bad">Revoked</Badge>
                        ) : isExpired ? (
                          <Badge tone="warn">Expired</Badge>
                        ) : (
                          <Badge tone="brand">Pending</Badge>
                        )}
                      </td>

                      {/* Timestamps */}
                      <td className="px-4 py-3 text-[11px] text-mist-400">
                        <div>Sent: {fmtDate((inv as any).created_at || inv.createdAt)}</div>
                        <div className="text-[10px] text-mist-500">Expires: {expDateStr ? fmtDate(expDateStr) : 'N/A'}</div>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPending && !isExpired && (
                            <>
                              <button
                                onClick={() => resendMutation.mutate(inv.id)}
                                disabled={resendMutation.isPending}
                                title="Resend invitation & refresh link"
                                className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-brand-300 transition"
                              >
                                <RefreshCw className={cn("h-3.5 w-3.5", resendMutation.isPending && "animate-spin")} />
                              </button>
                              <button
                                onClick={() => revokeMutation.mutate(inv.id)}
                                disabled={revokeMutation.isPending}
                                title="Revoke invitation immediately"
                                className="rounded p-1.5 text-mist-400 hover:bg-rose-500/10 hover:text-rose-300 transition"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          {isExpired && (
                            <button
                              onClick={() => resendMutation.mutate(inv.id)}
                              disabled={resendMutation.isPending}
                              className="inline-flex items-center gap-1 rounded bg-ink-800 px-2 py-1 text-[10px] text-mist-300 hover:text-white transition"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Re-invite
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {invitationsData && invitationsData.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-ink-800 px-4 py-2.5 text-xs text-mist-400 bg-ink-900/60">
            <span>
              Showing {(page - 1) * limit + 1} to {Math.min(page * limit, invitationsData.total)} of {invitationsData.total}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded px-2.5 py-1 text-xs hover:bg-ink-800 disabled:opacity-30"
              >
                Previous
              </button>
              <span className="px-2 font-mono text-mist-200">{page} / {invitationsData.totalPages}</span>
              <button
                disabled={page >= invitationsData.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded px-2.5 py-1 text-xs hover:bg-ink-800 disabled:opacity-30"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. INVITE MODAL */}
      <Modal open={inviteModalOpen} onClose={() => setInviteModalOpen(false)} title="Invite Team Members">
        <div className="space-y-4">
          <p className="text-xs text-mist-400">
            Add team members to your organization. Multiple email addresses can be separated by commas or newlines.
          </p>

          <div>
            <label className="block text-xs font-medium text-mist-200 mb-1">Email Addresses</label>
            <textarea
              rows={3}
              value={emailsInput}
              onChange={(e) => setEmailsInput(e.target.value)}
              placeholder="sarah@studio.com, alex@animators.org"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 p-2.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-mist-200 mb-1">Assigned Role</label>
              <select
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value as any)}
                className="w-full rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100 focus:border-brand-500 outline-none"
              >
                <option value="viewer">Viewer (Read Only)</option>
                <option value="editor">Editor (Can create & animate)</option>
                <option value="admin">Admin (Manage members & projects)</option>
                <option value="owner">Owner (Full administrative rights)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-mist-200 mb-1">Expires After</label>
              <select
                value={expiresDays}
                onChange={(e) => setExpiresDays(Number(e.target.value))}
                className="w-full rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100 focus:border-brand-500 outline-none"
              >
                <option value={3}>3 Days</option>
                <option value={7}>7 Days (Standard)</option>
                <option value={14}>14 Days</option>
                <option value={30}>30 Days</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-mist-200 mb-1">Personal Welcome Note (Optional)</label>
            <input
              type="text"
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              placeholder="e.g. Welcome to the character design squad!"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-ink-800">
            <button
              type="button"
              onClick={() => setInviteModalOpen(false)}
              className="btn-ghost text-xs"
            >
              Cancel
            </button>
            <button
              onClick={() => inviteMutation.mutate()}
              disabled={inviteMutation.isPending || !emailsInput.trim()}
              className="btn-primary text-xs flex items-center gap-1.5"
            >
              {inviteMutation.isPending ? <Spinner className="h-3 w-3" /> : <Send className="h-3.5 w-3.5" />}
              Send Invitations
            </button>
          </div>
        </div>
      </Modal>

      {/* 5. GENERATED INVITATION LINK MODAL */}
      <Modal open={Boolean(newInviteLink)} onClose={() => setNewInviteLink(null)} title="Invitation Link Created">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Invitation created successfully. Direct links generated below:</span>
          </div>

          <div className="space-y-3 max-h-60 overflow-y-auto">
            {newInviteLink?.map((item) => (
              <div key={item.email} className="rounded-lg border border-ink-800 bg-ink-900 p-3 text-xs">
                <div className="font-semibold text-mist-200 mb-1">{item.email}</div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={item.link}
                    className="w-full rounded bg-ink-950 px-2.5 py-1.5 font-mono text-[11px] text-brand-300 border border-ink-800"
                  />
                  <button
                    onClick={() => copyToClipboard(item.link, item.email)}
                    className="btn-primary text-xs py-1.5 px-3 shrink-0 flex items-center gap-1"
                  >
                    {copiedToken === item.email ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2 border-t border-ink-800">
            <button
              onClick={() => setNewInviteLink(null)}
              className="btn-ghost text-xs"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
