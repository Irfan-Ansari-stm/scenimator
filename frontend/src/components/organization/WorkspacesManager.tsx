'use client';

import { useState } from 'react';
import { 
  FolderKanban, 
  Plus, 
  Search, 
  Settings, 
  Users, 
  Film, 
  Shield, 
  Trash2, 
  CheckCircle2, 
  UserCheck, 
  ExternalLink,
  Crown,
  Palette
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth, isAdminRole } from '@/lib/auth';
import { Modal, Field, PageLoader, Spinner, Badge, errMsg } from '@/components/ui';
import { fmtDate, cn } from '@/lib/utils';
import type { Workspace, Member } from '@/lib/types';

interface WorkspacesManagerProps {
  orgId: string;
}

export function WorkspacesManager({ orgId }: WorkspacesManagerProps) {
  const qc = useQueryClient();
  const { role, user } = useAuth();
  const admin = isAdminRole(role());
  const isOwner = role() === 'owner';

  const [search, setSearch] = useState('');
  const [createModal, setCreateModal] = useState(false);
  const [editWorkspace, setEditWorkspace] = useState<Workspace | null>(null);
  const [transferWs, setTransferWs] = useState<Workspace | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [brandColor, setBrandColor] = useState('#6E56FF');
  const [newOwnerId, setNewOwnerId] = useState('');

  // Fetch workspaces
  const { data: workspaces = [], isLoading } = useQuery<Workspace[]>({
    queryKey: ['org-workspaces', orgId],
    queryFn: () => api.orgs.workspaces(orgId),
  });

  // Fetch org members for ownership transfer
  const { data: members = [] } = useQuery<Member[]>({
    queryKey: ['members', orgId],
    queryFn: () => api.orgs.members(orgId),
    enabled: Boolean(transferWs),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['org-workspaces', orgId] });
    qc.invalidateQueries({ queryKey: ['org-stats', orgId] });
  };

  // Create Workspace Mutation
  const createMutation = useMutation({
    mutationFn: () => api.orgs.createWorkspace(orgId, { name, description, brandColor }),
    onSuccess: (newWs) => {
      toast.success(`Workspace "${newWs.name}" created successfully`);
      setCreateModal(false);
      setName('');
      setDescription('');
      setBrandColor('#6E56FF');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Update Workspace Mutation
  const updateMutation = useMutation({
    mutationFn: (ws: Workspace) =>
      api.orgs.updateWorkspace(orgId, ws.id, {
        name: ws.name,
        description: ws.description || undefined,
        brandColor: ws.brand_color,
        status: ws.status,
      }),
    onSuccess: () => {
      toast.success('Workspace updated successfully');
      setEditWorkspace(null);
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Delete Workspace Mutation
  const deleteMutation = useMutation({
    mutationFn: (wsId: string) => api.orgs.deleteWorkspace(orgId, wsId),
    onSuccess: () => {
      toast.success('Workspace archived');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Transfer Ownership Mutation
  const transferMutation = useMutation({
    mutationFn: () => {
      if (!transferWs || !newOwnerId) throw new Error('Select a member to transfer ownership');
      return api.orgs.transferOwnership(orgId, transferWs.id, newOwnerId);
    },
    onSuccess: () => {
      toast.success('Workspace ownership transferred successfully');
      setTransferWs(null);
      setNewOwnerId('');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const filteredWorkspaces = workspaces.filter(
    (w) =>
      w.name.toLowerCase().includes(search.toLowerCase()) ||
      (w.description && w.description.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-mist-100 flex items-center gap-2">
            <FolderKanban className="h-5 w-5 text-brand-400" />
            Tenant Workspaces
          </h2>
          <p className="text-xs text-mist-400">
            Partition your organization into dedicated production workspaces, studios, and units.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-mist-500" />
            <input
              type="text"
              placeholder="Filter workspaces..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-ink-700 bg-ink-900/90 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          {admin && (
            <button
              type="button"
              onClick={() => setCreateModal(true)}
              className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1.5 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Workspace</span>
            </button>
          )}
        </div>
      </div>

      {/* Workspaces Grid */}
      {isLoading ? (
        <PageLoader />
      ) : filteredWorkspaces.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-800 p-8 text-center text-xs text-mist-500">
          No workspaces found. Click &quot;New Workspace&quot; to initialize a workspace for this organization.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredWorkspaces.map((ws) => (
            <div
              key={ws.id}
              className="group relative flex flex-col justify-between rounded-2xl border border-ink-800 bg-ink-900/90 p-5 shadow-sm transition hover:border-ink-700 hover:shadow-md"
            >
              <div>
                {/* Top Row: Color Pip + Default Badge */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0 border border-ink-700 shadow-inner"
                      style={{ backgroundColor: ws.brand_color || '#6E56FF' }}
                    />
                    <span className="text-[11px] font-mono text-mist-500 truncate max-w-[130px]">
                      /{ws.slug}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {ws.is_default && (
                      <Badge tone="brand" className="text-[10px]">
                        Primary Studio
                      </Badge>
                    )}
                    <Badge tone={ws.status === 'active' ? 'ok' : 'neutral'} className="text-[10px] capitalize">
                      {ws.status}
                    </Badge>
                  </div>
                </div>

                <h3 className="font-display text-base font-bold text-mist-100 truncate group-hover:text-brand-300 transition-colors">
                  {ws.name}
                </h3>
                <p className="mt-1 text-xs text-mist-400 line-clamp-2 min-h-[32px]">
                  {ws.description || 'No description provided for this studio workspace.'}
                </p>

                {/* Metrics Pill Grid */}
                <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-ink-950/60 border border-ink-850 p-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-mist-400" />
                    <span className="text-mist-300 font-medium">{ws.member_count ?? 1} Members</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Film className="h-3.5 w-3.5 text-mist-400" />
                    <span className="text-mist-300 font-medium">{ws.project_count ?? 0} Projects</span>
                  </div>
                </div>

                {/* Owner info */}
                {ws.owner_name && (
                  <p className="mt-3 text-[11px] text-mist-500 flex items-center gap-1.5">
                    <Crown className="h-3 w-3 text-amber-400" />
                    <span className="truncate">Owner: {ws.owner_name}</span>
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-5 flex items-center justify-between border-t border-ink-800/80 pt-3 text-xs">
                <span className="text-[10px] text-mist-500">
                  Created {fmtDate(ws.created_at)}
                </span>

                <div className="flex items-center gap-1.5">
                  {admin && (
                    <button
                      type="button"
                      onClick={() => setEditWorkspace(ws)}
                      className="p-1.5 text-mist-400 hover:text-mist-100 rounded-md hover:bg-ink-800 transition"
                      title="Workspace Settings"
                    >
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setTransferWs(ws)}
                      className="p-1.5 text-mist-400 hover:text-amber-300 rounded-md hover:bg-ink-800 transition"
                      title="Transfer Ownership"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {admin && !ws.is_default && (
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Archive workspace "${ws.name}"?`)) {
                          deleteMutation.mutate(ws.id);
                        }
                      }}
                      className="p-1.5 text-mist-400 hover:text-rose-400 rounded-md hover:bg-ink-800 transition"
                      title="Archive Workspace"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE WORKSPACE MODAL */}
      <Modal
        open={createModal}
        onClose={() => setCreateModal(false)}
        title="Create New Workspace"
        footer={
          <>
            <button type="button" className="btn-ghost text-xs" onClick={() => setCreateModal(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary text-xs"
              disabled={!name.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending && <Spinner />}
              <span>Create Workspace</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Workspace Name">
            <input
              type="text"
              placeholder="e.g. Feature Film Unit"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
              required
            />
          </Field>

          <Field label="Description (optional)">
            <textarea
              placeholder="Describe the workflows, team assignments, or projects for this workspace..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="field min-h-[70px]"
            />
          </Field>

          <Field label="Theme Accent Color">
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value.toUpperCase())}
                className="h-9 w-14 cursor-pointer rounded-lg border border-ink-700 bg-ink-900"
              />
              <span className="font-mono text-xs text-mist-300">{brandColor}</span>
            </div>
          </Field>
        </div>
      </Modal>

      {/* EDIT WORKSPACE MODAL */}
      {editWorkspace && (
        <Modal
          open
          onClose={() => setEditWorkspace(null)}
          title={`Edit "${editWorkspace.name}"`}
          footer={
            <>
              <button type="button" className="btn-ghost text-xs" onClick={() => setEditWorkspace(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary text-xs"
                disabled={!editWorkspace.name.trim() || updateMutation.isPending}
                onClick={() => updateMutation.mutate(editWorkspace)}
              >
                {updateMutation.isPending && <Spinner />}
                <span>Save Changes</span>
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <Field label="Workspace Name">
              <input
                type="text"
                value={editWorkspace.name}
                onChange={(e) => setEditWorkspace({ ...editWorkspace, name: e.target.value })}
                className="field"
                required
              />
            </Field>

            <Field label="Description">
              <textarea
                value={editWorkspace.description || ''}
                onChange={(e) => setEditWorkspace({ ...editWorkspace, description: e.target.value })}
                className="field min-h-[70px]"
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Status">
                <select
                  value={editWorkspace.status}
                  onChange={(e) => setEditWorkspace({ ...editWorkspace, status: e.target.value as any })}
                  className="field"
                >
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </Field>

              <Field label="Accent Color">
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="color"
                    value={editWorkspace.brand_color || '#6E56FF'}
                    onChange={(e) => setEditWorkspace({ ...editWorkspace, brand_color: e.target.value.toUpperCase() })}
                    className="h-8 w-12 cursor-pointer rounded-lg border border-ink-700 bg-ink-900"
                  />
                  <span className="font-mono text-xs text-mist-300">{editWorkspace.brand_color}</span>
                </div>
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {/* TRANSFER OWNERSHIP MODAL */}
      {transferWs && (
        <Modal
          open
          onClose={() => setTransferWs(null)}
          title={`Transfer Ownership of "${transferWs.name}"`}
          footer={
            <>
              <button type="button" className="btn-ghost text-xs" onClick={() => setTransferWs(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary text-xs !bg-amber-600 hover:!bg-amber-500"
                disabled={!newOwnerId || transferMutation.isPending}
                onClick={() => transferMutation.mutate()}
              >
                {transferMutation.isPending && <Spinner />}
                <span>Confirm Transfer</span>
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-xs text-mist-400">
              Transferring workspace ownership grants the selected member administrative authority over all projects,
              timelines, and asset libraries within this workspace.
            </p>

            <Field label="Select New Owner">
              <select
                value={newOwnerId}
                onChange={(e) => setNewOwnerId(e.target.value)}
                className="field"
              >
                <option value="">Choose a member...</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.display_name} ({m.email}) - {m.role}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
