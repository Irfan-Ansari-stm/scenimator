'use client';

import { useState } from 'react';
import { 
  Layers, 
  Plus, 
  Search, 
  Users, 
  Crown, 
  Trash2, 
  Settings, 
  Building2, 
  ChevronRight, 
  FolderPlus,
  UserPlus,
  X
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth, isAdminRole } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Modal, Field, PageLoader, Spinner, Badge, errMsg } from '@/components/ui';
import type { Department, Team, TeamMember, Member } from '@/lib/types';

interface DepartmentsTeamsManagerProps {
  orgId: string;
}

export function DepartmentsTeamsManager({ orgId }: DepartmentsTeamsManagerProps) {
  const qc = useQueryClient();
  const { role } = useAuth();
  const admin = isAdminRole(role());

  const [activeDeptId, setActiveDeptId] = useState<string | null>(null);
  const [createDeptModal, setCreateDeptModal] = useState(false);
  const [createTeamModal, setCreateTeamModal] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);

  // Forms
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptManagerId, setDeptManagerId] = useState('');

  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [teamLeaderId, setTeamLeaderId] = useState('');
  const [teamParentDeptId, setTeamParentDeptId] = useState('');

  // Add Member to Team modal
  const [memberUserId, setMemberUserId] = useState('');
  const [memberRole, setMemberRole] = useState<'lead' | 'member'>('member');

  // Queries
  const { data: departments = [], isLoading: deptsLoading } = useQuery<Department[]>({
    queryKey: ['org-departments', orgId],
    queryFn: () => api.orgs.departments(orgId),
  });

  const { data: teams = [], isLoading: teamsLoading } = useQuery<Team[]>({
    queryKey: ['org-teams', orgId, activeDeptId],
    queryFn: () => api.orgs.teams(orgId, activeDeptId || undefined),
  });

  const { data: members = [] } = useQuery<Member[]>({
    queryKey: ['members', orgId],
    queryFn: () => api.orgs.members(orgId),
  });

  const { data: teamMembers = [], isLoading: teamMembersLoading } = useQuery<TeamMember[]>({
    queryKey: ['team-members', selectedTeam?.id],
    queryFn: () => api.orgs.teamMembers(orgId, selectedTeam!.id),
    enabled: Boolean(selectedTeam),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['org-departments', orgId] });
    qc.invalidateQueries({ queryKey: ['org-teams', orgId] });
    qc.invalidateQueries({ queryKey: ['team-members', selectedTeam?.id] });
    qc.invalidateQueries({ queryKey: ['org-stats', orgId] });
  };

  // Create Department Mutation
  const createDeptMutation = useMutation({
    mutationFn: () =>
      api.orgs.createDepartment(orgId, {
        name: deptName,
        description: deptDesc,
        managerId: deptManagerId || undefined,
      }),
    onSuccess: (d) => {
      toast.success(`Department "${d.name}" created`);
      setCreateDeptModal(false);
      setDeptName('');
      setDeptDesc('');
      setDeptManagerId('');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Delete Department Mutation
  const deleteDeptMutation = useMutation({
    mutationFn: (deptId: string) => api.orgs.deleteDepartment(orgId, deptId),
    onSuccess: () => {
      toast.success('Department deleted');
      if (activeDeptId) setActiveDeptId(null);
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Create Team Mutation
  const createTeamMutation = useMutation({
    mutationFn: () =>
      api.orgs.createTeam(orgId, {
        name: teamName,
        description: teamDesc,
        departmentId: teamParentDeptId || undefined,
        leaderId: teamLeaderId || undefined,
      }),
    onSuccess: (t) => {
      toast.success(`Team "${t.name}" created`);
      setCreateTeamModal(false);
      setTeamName('');
      setTeamDesc('');
      setTeamLeaderId('');
      setTeamParentDeptId('');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Delete Team Mutation
  const deleteTeamMutation = useMutation({
    mutationFn: (teamId: string) => api.orgs.deleteTeam(orgId, teamId),
    onSuccess: () => {
      toast.success('Team deleted');
      if (selectedTeam) setSelectedTeam(null);
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Add Member to Team
  const addTeamMemberMutation = useMutation({
    mutationFn: () => {
      if (!selectedTeam || !memberUserId) throw new Error('Select a member');
      return api.orgs.addTeamMember(orgId, selectedTeam.id, { memberUserId, role: memberRole });
    },
    onSuccess: () => {
      toast.success('Member assigned to team');
      setMemberUserId('');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Remove Member from Team
  const removeTeamMemberMutation = useMutation({
    mutationFn: (userId: string) => {
      if (!selectedTeam) throw new Error('No team selected');
      return api.orgs.removeTeamMember(orgId, selectedTeam.id, userId);
    },
    onSuccess: () => {
      toast.success('Member removed from team');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  return (
    <div className="space-y-6">
      {/* Top Bar Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-mist-100 flex items-center gap-2">
            <Layers className="h-5 w-5 text-brand-400" />
            Departments & Teams Hierarchy
          </h2>
          <p className="text-xs text-mist-400">
            Structure your organization into functional departments, production squads, and assigned team leads.
          </p>
        </div>

        {admin && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCreateDeptModal(true)}
              className="btn-ghost !py-1.5 !px-3 text-xs flex items-center gap-1.5 border border-ink-700"
            >
              <FolderPlus className="h-3.5 w-3.5 text-brand-400" />
              <span>New Department</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateTeamModal(true)}
              className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Team</span>
            </button>
          </div>
        )}
      </div>

      {/* Organizational Hierarchy Layout (2 Columns: Departments on Left, Teams on Right) */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Departments List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-mist-300 uppercase tracking-wider">
              Departments ({departments.length})
            </span>
            {activeDeptId && (
              <button
                type="button"
                onClick={() => setActiveDeptId(null)}
                className="text-[11px] text-brand-400 hover:underline"
              >
                Clear Filter
              </button>
            )}
          </div>

          {deptsLoading ? (
            <PageLoader />
          ) : departments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ink-800 p-6 text-center text-xs text-mist-500">
              No departments defined yet. Click &quot;New Department&quot; above.
            </div>
          ) : (
            <div className="space-y-2.5">
              {departments.map((d) => {
                const isSelected = activeDeptId === d.id;
                return (
                  <div
                    key={d.id}
                    onClick={() => setActiveDeptId(isSelected ? null : d.id)}
                    className={cn(
                      'cursor-pointer rounded-2xl border p-4 transition-all shadow-sm',
                      isSelected
                        ? 'border-brand-500/60 bg-brand-500/10 shadow-brand-500/10'
                        : 'border-ink-800 bg-ink-900/80 hover:border-ink-700 hover:bg-ink-900'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-ink-800 text-brand-400 font-bold text-xs">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="font-semibold text-mist-100 text-xs truncate">{d.name}</h4>
                          <span className="text-[10px] text-mist-500">
                            Manager: {d.manager_name || 'Unassigned'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded bg-ink-800 px-2 py-0.5 text-[10px] text-mist-300">
                          {d.team_count ?? 0} Teams
                        </span>
                        {admin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(`Delete department "${d.name}"?`)) {
                                deleteDeptMutation.mutate(d.id);
                              }
                            }}
                            className="p-1 text-mist-500 hover:text-rose-400 rounded transition"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                        <ChevronRight className="h-4 w-4 text-mist-500" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Teams Grid & Member Drawer */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-mist-300 uppercase tracking-wider">
              Teams & Production Units ({teams.length})
            </span>
            {activeDeptId && (
              <span className="text-[11px] text-mist-400">
                Filtered by selected department
              </span>
            )}
          </div>

          {teamsLoading ? (
            <PageLoader />
          ) : teams.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ink-800 p-8 text-center text-xs text-mist-500">
              No teams found in this selection.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {teams.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-ink-800 bg-ink-900/90 p-4 shadow-sm transition hover:border-ink-700 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="rounded bg-brand-500/10 px-2 py-0.5 text-[10px] font-medium text-brand-400 truncate max-w-[130px]">
                        {t.department_name || 'Organization'}
                      </span>
                      {admin && (
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Delete team "${t.name}"?`)) {
                              deleteTeamMutation.mutate(t.id);
                            }
                          }}
                          className="p-1 text-mist-500 hover:text-rose-400 rounded transition"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <h4 className="font-semibold text-xs text-mist-100">{t.name}</h4>
                    <p className="mt-1 text-[11px] text-mist-400 line-clamp-2 min-h-[28px]">
                      {t.description || 'Dedicated production squad.'}
                    </p>

                    <div className="mt-3 flex items-center justify-between text-[11px] text-mist-500 pt-2 border-t border-ink-850">
                      <span className="flex items-center gap-1 truncate max-w-[130px]">
                        <Crown className="h-3 w-3 text-amber-400 shrink-0" />
                        {t.leader_name || 'No Lead'}
                      </span>
                      <span className="font-medium text-mist-300">
                        {t.member_count ?? 0} Members
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedTeam(t)}
                    className="mt-3 w-full rounded-xl bg-ink-800 hover:bg-ink-750 py-1.5 text-[11px] font-semibold text-mist-200 transition text-center"
                  >
                    Manage Team Roster
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* CREATE DEPARTMENT MODAL */}
      <Modal
        open={createDeptModal}
        onClose={() => setCreateDeptModal(false)}
        title="Create Department"
        footer={
          <>
            <button type="button" className="btn-ghost text-xs" onClick={() => setCreateDeptModal(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary text-xs"
              disabled={!deptName.trim() || createDeptMutation.isPending}
              onClick={() => createDeptMutation.mutate()}
            >
              {createDeptMutation.isPending && <Spinner />}
              <span>Create Department</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Department Name">
            <input
              type="text"
              placeholder="e.g. Creative Animation & Storyboarding"
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              className="field"
              required
            />
          </Field>

          <Field label="Description">
            <textarea
              placeholder="Roles and responsibilities of this department..."
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.target.value)}
              className="field min-h-[70px]"
            />
          </Field>

          <Field label="Department Manager (optional)">
            <select
              value={deptManagerId}
              onChange={(e) => setDeptManagerId(e.target.value)}
              className="field"
            >
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.display_name} ({m.email})
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Modal>

      {/* CREATE TEAM MODAL */}
      <Modal
        open={createTeamModal}
        onClose={() => setCreateTeamModal(false)}
        title="Create Team"
        footer={
          <>
            <button type="button" className="btn-ghost text-xs" onClick={() => setCreateTeamModal(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary text-xs"
              disabled={!teamName.trim() || createTeamMutation.isPending}
              onClick={() => createTeamMutation.mutate()}
            >
              {createTeamMutation.isPending && <Spinner />}
              <span>Create Team</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Team Name">
            <input
              type="text"
              placeholder="e.g. Character Rigging Squad"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="field"
              required
            />
          </Field>

          <Field label="Parent Department (optional)">
            <select
              value={teamParentDeptId}
              onChange={(e) => setTeamParentDeptId(e.target.value)}
              className="field"
            >
              <option value="">None (Standalone Studio Team)</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Team Leader (optional)">
            <select
              value={teamLeaderId}
              onChange={(e) => setTeamLeaderId(e.target.value)}
              className="field"
            >
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.display_name} ({m.email})
                </option>
              ))}
            </select>
          </Field>

          <Field label="Description">
            <textarea
              placeholder="Team scope and animation goals..."
              value={teamDesc}
              onChange={(e) => setTeamDesc(e.target.value)}
              className="field min-h-[60px]"
            />
          </Field>
        </div>
      </Modal>

      {/* TEAM ROSTER MANAGEMENT MODAL */}
      {selectedTeam && (
        <Modal
          open
          onClose={() => setSelectedTeam(null)}
          title={`Team Roster: ${selectedTeam.name}`}
          wide
          footer={
            <button type="button" className="btn-primary text-xs" onClick={() => setSelectedTeam(null)}>
              Done
            </button>
          }
        >
          <div className="space-y-5">
            {/* Add member form */}
            {admin && (
              <div className="flex flex-col sm:flex-row items-end gap-3 rounded-xl bg-ink-950 p-3.5 border border-ink-800">
                <div className="flex-1 w-full space-y-1">
                  <label className="text-[11px] font-semibold text-mist-300">Assign Member</label>
                  <select
                    value={memberUserId}
                    onChange={(e) => setMemberUserId(e.target.value)}
                    className="field-sm w-full text-xs"
                  >
                    <option value="">Select workspace member...</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.display_name} ({m.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="w-full sm:w-36 space-y-1">
                  <label className="text-[11px] font-semibold text-mist-300">Role in Team</label>
                  <select
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value as any)}
                    className="field-sm w-full text-xs"
                  >
                    <option value="member">Member</option>
                    <option value="lead">Team Lead</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!memberUserId || addTeamMemberMutation.isPending}
                  onClick={() => addTeamMemberMutation.mutate()}
                  className="btn-primary !py-2 !px-4 text-xs font-semibold shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Assign</span>
                </button>
              </div>
            )}

            {/* Members in Team */}
            {teamMembersLoading ? (
              <PageLoader />
            ) : teamMembers.length === 0 ? (
              <p className="text-center py-6 text-xs text-mist-500">
                No members currently assigned to this team.
              </p>
            ) : (
              <div className="divide-y divide-ink-850 rounded-xl border border-ink-800 bg-ink-900/60 overflow-hidden">
                {teamMembers.map((tm) => (
                  <div key={tm.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="h-7 w-7 rounded-full bg-brand-500/20 text-brand-300 font-bold flex items-center justify-center uppercase text-[11px]">
                        {tm.display_name.charAt(0)}
                      </div>
                      <div>
                        <p className="font-semibold text-mist-200">{tm.display_name}</p>
                        <p className="text-[10px] text-mist-500">{tm.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Badge tone={tm.role === 'lead' ? 'brand' : 'neutral'} className="text-[10px] capitalize">
                        {tm.role}
                      </Badge>
                      {admin && (
                        <button
                          type="button"
                          onClick={() => removeTeamMemberMutation.mutate(tm.user_id)}
                          className="p-1 text-mist-500 hover:text-rose-400 transition"
                          title="Remove from Team"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
