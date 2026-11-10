'use client';

import { useState } from 'react';
import { 
  Users, 
  Plus, 
  Search, 
  ShieldCheck, 
  Mail, 
  Trash2, 
  Clock, 
  CheckCircle2, 
  X, 
  UserPlus, 
  Filter,
  UserCheck,
  Send,
  Building2,
  Layers
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth, isAdminRole } from '@/lib/auth';
import { Modal, Field, PageLoader, Spinner, Badge, errMsg } from '@/components/ui';
import { fmtDate, cn } from '@/lib/utils';
import type { Member, Workspace, OrgInvitation, Role } from '@/lib/types';

interface MembersManagerProps {
  orgId: string;
}

const ROLES: Array<{ id: Role | 'manager' | 'contributor'; label: string; desc: string }> = [
  { id: 'owner', label: 'Owner', desc: 'Full billing, tenant settings, and deletion authority' },
  { id: 'admin', label: 'Admin', desc: 'Manage workspaces, teams, invitations, and SSO' },
  { id: 'manager', label: 'Manager', desc: 'Oversees departments, schedules renders, and approves assets' },
  { id: 'editor', label: 'Editor', desc: 'Create and edit scenes, characters, and keyframes' },
  { id: 'contributor', label: 'Contributor', desc: 'Upload media, add audio tracks, and comment' },
  { id: 'viewer', label: 'Viewer', desc: 'Read-only studio preview and render playback' },
];

export function MembersManager({ orgId }: MembersManagerProps) {
  const qc = useQueryClient();
  const { user, role } = useAuth();
  const admin = isAdminRole(role());

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [inviteModal, setInviteModal] = useState(false);

  // Invite Form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('editor');
  const [inviteWorkspaceId, setInviteWorkspaceId] = useState('');

  // Fetch organization members
  const { data: members = [], isLoading: membersLoading } = useQuery<Member[]>({
    queryKey: ['members', orgId],
    queryFn: () => api.orgs.members(orgId),
  });

  // Fetch pending invitations
  const { data: invitations = [] } = useQuery<OrgInvitation[]>({
    queryKey: ['org-invitations', orgId],
    queryFn: () => api.orgs.invitations(orgId),
    enabled: admin,
  });

  // Fetch workspaces for invite selector
  const { data: workspaces = [] } = useQuery<Workspace[]>({
    queryKey: ['org-workspaces', orgId],
    queryFn: () => api.orgs.workspaces(orgId),
    enabled: inviteModal,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['members', orgId] });
    qc.invalidateQueries({ queryKey: ['org-invitations', orgId] });
    qc.invalidateQueries({ queryKey: ['org-stats', orgId] });
  };

  // Invite Member Mutation
  const inviteMutation = useMutation({
    mutationFn: () =>
      api.orgs.invite(orgId, {
        email: inviteEmail.trim(),
        role: inviteRole,
        workspaceId: inviteWorkspaceId || undefined,
      }),
    onSuccess: (res) => {
      toast.success(`Enrolled / invited ${inviteEmail}`);
      setInviteModal(false);
      setInviteEmail('');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Update Role Mutation
  const roleMutation = useMutation({
    mutationFn: (v: { id: string; role: Role }) => api.orgs.setRole(orgId, v.id, v.role),
    onSuccess: () => {
      toast.success('Member role updated successfully');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Remove Member Mutation
  const removeMutation = useMutation({
    mutationFn: (id: string) => api.orgs.removeMember(orgId, id),
    onSuccess: () => {
      toast.success('Member removed from organization');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Revoke Invitation Mutation
  const revokeMutation = useMutation({
    mutationFn: (invId: string) => api.orgs.revokeInvitation(orgId, invId),
    onSuccess: () => {
      toast.success('Invitation revoked');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const filteredMembers = members.filter((m) => {
    const matchesSearch =
      m.display_name.toLowerCase().includes(search.toLowerCase()) ||
      m.email.toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === 'all' || m.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-mist-100 flex items-center gap-2">
            <Users className="h-5 w-5 text-brand-400" />
            Workspace Members & Collaborators
          </h2>
          <p className="text-xs text-mist-400">
            Control member seats, role authorizations, workspace assignments, and pending invitations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-mist-500" />
            <input
              type="text"
              placeholder="Search member name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-ink-700 bg-ink-900/90 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="field-sm !py-1.5 text-xs"
          >
            <option value="all">All Roles</option>
            <option value="owner">Owners</option>
            <option value="admin">Admins</option>
            <option value="editor">Editors</option>
            <option value="viewer">Viewers</option>
          </select>

          {admin && (
            <button
              type="button"
              onClick={() => setInviteModal(true)}
              className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1.5 shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Invite Member</span>
            </button>
          )}
        </div>
      </div>

      {/* Members Table */}
      {membersLoading ? (
        <PageLoader />
      ) : filteredMembers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-800 p-8 text-center text-xs text-mist-500">
          No members matched your search criteria.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink-800 bg-ink-900/90 shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 bg-ink-950/50 text-[11px] font-semibold text-mist-400 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Assigned Teams</th>
                <th className="px-4 py-3">Workspace Role</th>
                <th className="px-4 py-3">Joined Date</th>
                {admin && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-850">
              {filteredMembers.map((m) => {
                const isMe = m.user_id === user?.id;
                return (
                  <tr key={m.id} className="transition-colors hover:bg-ink-850/30">
                    {/* User Profile Cell */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-500/20 text-brand-300 font-bold text-xs uppercase shrink-0 border border-brand-500/30">
                          {m.display_name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-mist-100 truncate flex items-center gap-1.5">
                            {m.display_name}
                            {isMe && (
                              <span className="rounded bg-brand-500/20 text-brand-300 px-1.5 py-0.2 text-[9px] font-mono">
                                YOU
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-mist-500 truncate">{m.email}</p>
                        </div>
                      </div>
                    </td>

                    {/* Teams / Hierarchy Cell */}
                    <td className="px-4 py-3">
                      {m.teams && m.teams.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {m.teams.map((t) => (
                            <span key={t} className="rounded bg-ink-800 px-2 py-0.5 text-[10px] text-mist-300">
                              {t}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-mist-500 italic">Unassigned</span>
                      )}
                    </td>

                    {/* Role Cell */}
                    <td className="px-4 py-3">
                      {admin && !isMe ? (
                        <select
                          value={m.role}
                          onChange={(e) => roleMutation.mutate({ id: m.id, role: e.target.value as Role })}
                          className="field-sm w-28 !py-1 text-xs font-medium"
                        >
                          <option value="owner">Owner</option>
                          <option value="admin">Admin</option>
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      ) : (
                        <Badge
                          tone={
                            m.role === 'owner' ? 'brand' : m.role === 'admin' ? 'key' : 'neutral'
                          }
                          className="text-[10px] capitalize"
                        >
                          {m.role}
                        </Badge>
                      )}
                    </td>

                    {/* Joined Date */}
                    <td className="px-4 py-3 text-mist-500 text-[11px]">
                      {fmtDate(m.joined_at || m.invited_at)}
                    </td>

                    {/* Actions */}
                    {admin && (
                      <td className="px-4 py-3 text-right">
                        {!isMe && m.role !== 'owner' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Remove member "${m.display_name}" from organization?`)) {
                                removeMutation.mutate(m.id);
                              }
                            }}
                            className="p-1.5 text-mist-400 hover:text-rose-400 rounded-md hover:bg-ink-800 transition"
                            title="Remove Member"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pending Invitations Section */}
      {admin && invitations.length > 0 && (
        <div className="rounded-2xl border border-ink-800 bg-ink-900/60 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-ink-800 pb-3">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-key-400" />
              <h3 className="text-xs font-semibold text-mist-200 uppercase tracking-wider">
                Pending Workspace Invitations ({invitations.filter((i) => i.status === 'pending').length})
              </h3>
            </div>
            <span className="text-[11px] text-mist-500">Encrypted 7-day token expiration</span>
          </div>

          <div className="divide-y divide-ink-850">
            {invitations.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <p className="font-semibold text-mist-200">{inv.email}</p>
                  <p className="text-[11px] text-mist-500">
                    Role: <span className="capitalize font-medium text-mist-300">{inv.role}</span>
                    {inv.workspace_name && ` · Workspace: ${inv.workspace_name}`}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <Badge tone={inv.status === 'pending' ? 'key' : 'neutral'} className="text-[10px] capitalize">
                    {inv.status}
                  </Badge>
                  <span className="text-[11px] text-mist-500">
                    Expires {fmtDate(inv.expires_at)}
                  </span>
                  {inv.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => revokeMutation.mutate(inv.id)}
                      className="text-xs text-rose-400 hover:underline"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* INVITE MEMBER MODAL */}
      <Modal
        open={inviteModal}
        onClose={() => setInviteModal(false)}
        title="Invite Member to Workspace"
        footer={
          <>
            <button type="button" className="btn-ghost text-xs" onClick={() => setInviteModal(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary text-xs"
              disabled={!inviteEmail.trim() || inviteMutation.isPending}
              onClick={() => inviteMutation.mutate()}
            >
              {inviteMutation.isPending && <Spinner />}
              <span>Send Invitation</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Member Email Address">
            <input
              type="email"
              placeholder="animator@studio.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="field"
              required
            />
          </Field>

          <Field label="Assigned Workspace (optional)">
            <select
              value={inviteWorkspaceId}
              onChange={(e) => setInviteWorkspaceId(e.target.value)}
              className="field"
            >
              <option value="">Default Primary Studio</option>
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} {w.is_default ? '(Default)' : ''}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Permission Role">
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Role)}
              className="field"
            >
              {ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label} — {r.desc}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
