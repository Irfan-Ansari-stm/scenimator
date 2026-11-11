'use client';

import React, { useState } from 'react';
import {
  ShieldCheck, Award, Users, Calendar, AlertTriangle, Plus, Search,
  RefreshCw, CheckCircle2, XCircle, RotateCcw, UserPlus, Trash2,
  DollarSign, FileCheck, Clock, ExternalLink
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, Field, Spinner, PageLoader, Badge, errMsg, Empty } from '@/components/ui';
import { fmtDate, cn } from '@/lib/utils';
import type { BillingLicenseItem, BillingLicenseStats } from '@/lib/types';

export function EnterpriseLicensing() {
  const qc = useQueryClient();
  const { user, orgId } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin') || user?.permissions?.includes('billing.licenses.manage'));

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedLicense, setSelectedLicense] = useState<BillingLicenseItem | null>(null);
  const [renewModalLicense, setRenewModalLicense] = useState<BillingLicenseItem | null>(null);
  const [revokeModalLicense, setRevokeModalLicense] = useState<BillingLicenseItem | null>(null);
  const [assignUserModalOpen, setAssignUserModalOpen] = useState(false);

  // Queries
  const statsQuery = useQuery<BillingLicenseStats>({
    queryKey: ['billing', 'licenseStats'],
    queryFn: () => api.billing.getLicenseStats(),
  });

  const licensesQuery = useQuery({
    queryKey: ['billing', 'licenses', { search, statusFilter }],
    queryFn: () => api.billing.listLicenses({
      search: search.trim() || undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
    }),
  });

  const licenseDetailQuery = useQuery<BillingLicenseItem>({
    queryKey: ['billing', 'licenseDetail', selectedLicense?.id],
    queryFn: () => api.billing.getLicense(selectedLicense!.id),
    enabled: Boolean(selectedLicense),
  });

  const usersListQuery = useQuery({
    queryKey: ['users', 'directoryForSeats'],
    queryFn: () => api.users.directory({ limit: 100 }),
    enabled: Boolean(assignUserModalOpen),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: any) => api.billing.createLicense(data),
    onSuccess: (lic) => {
      toast.success(`Enterprise license '${lic.name}' provisioned`);
      setCreateModalOpen(false);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const assignSeatMutation = useMutation({
    mutationFn: ({ licenseId, userId, seatRole }: { licenseId: string; userId: string; seatRole: string }) =>
      api.billing.assignLicenseSeat(licenseId, { userId, seatRole }),
    onSuccess: (res) => {
      toast.success(res.message || 'Seat allocated to user');
      setAssignUserModalOpen(false);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const revokeSeatMutation = useMutation({
    mutationFn: ({ licenseId, userId }: { licenseId: string; userId: string }) =>
      api.billing.revokeLicenseSeat(licenseId, userId),
    onSuccess: (res) => {
      toast.success(res.message || 'Seat revoked');
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const renewMutation = useMutation({
    mutationFn: ({ licenseId, extensionMonths, addedSeats }: { licenseId: string; extensionMonths: number; addedSeats: number }) =>
      api.billing.renewLicense(licenseId, { extensionMonths, addedSeats }),
    onSuccess: (res) => {
      toast.success(res.message || 'License extended');
      setRenewModalLicense(null);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const revokeMutation = useMutation({
    mutationFn: ({ licenseId, reason }: { licenseId: string; reason: string }) =>
      api.billing.revokeLicense(licenseId, { reason }),
    onSuccess: (res) => {
      toast.success(res.message || 'License suspended');
      setRevokeModalLicense(null);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const licenses: BillingLicenseItem[] = licensesQuery.data?.licenses || [];
  const currentDetailed = licenseDetailQuery.data || selectedLicense;

  return (
    <div className="space-y-6">
      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Annual Contract Value</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.acvFormatted : '$0.00'}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            Committed enterprise ARR
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Contracts</span>
            <Award className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.activeLicenses : 0}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            {stats ? `${stats.totalLicenses} total master agreements` : '0 active'}
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Seats Assigned</span>
            <Users className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50 font-mono">
            {stats ? `${stats.totalSeatsAssigned} / ${stats.totalSeatsCommitted}` : '0 / 0'}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            {stats ? `${stats.totalSeatsAvailable} vacant seats available` : '0 available'}
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Expiring in 30 Days</span>
            <Calendar className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.expiringIn30Days : 0}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            Upcoming renewals
          </p>
        </div>
      </div>

      {/* Control Bar: Search + Filter + Add License */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-400" />
            <input
              type="text"
              placeholder="Search contracts or companies..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-64 rounded-lg border border-ink-750 bg-ink-900 pl-8 pr-3 text-xs text-ink-100 placeholder-mist-500 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex rounded-lg border border-ink-750 bg-ink-900 p-0.5 text-xs">
            {['all', 'active', 'expired', 'suspended'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'px-3 py-1 rounded-md capitalize transition',
                  statusFilter === st ? 'bg-ink-750 text-white font-medium' : 'text-mist-400 hover:text-mist-200'
                )}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => qc.invalidateQueries({ queryKey: ['billing'] })}
            className="flex items-center gap-1.5 rounded-lg border border-ink-750 bg-ink-900 px-3 py-2 text-xs font-medium text-mist-300 hover:text-ink-100 hover:bg-ink-800 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>

          {isSuperAdmin && (
            <button
              onClick={() => setCreateModalOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-2 text-xs font-medium text-white shadow hover:bg-brand-600 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Provision Contract</span>
            </button>
          )}
        </div>
      </div>

      {/* Licenses Catalog Table */}
      {licensesQuery.isLoading ? (
        <PageLoader />
      ) : licenses.length === 0 ? (
        <Empty
          icon={<Award className="h-8 w-8" />}
          title="No enterprise contracts found"
          body="Provision custom multi-seat master license agreements for organizations."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-900/60 backdrop-blur-sm">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-ink-800 bg-ink-950/40 text-mist-400 font-semibold uppercase tracking-wider">
                <th className="px-4 py-3">Contract Name</th>
                <th className="px-4 py-3">Customer Org</th>
                <th className="px-4 py-3">Seats Allocated</th>
                <th className="px-4 py-3">Term Expiration</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Annual Value</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-ink-200">
              {licenses.map((lic) => {
                const isActive = lic.status === 'active';
                const isSuspended = lic.status === 'suspended';

                return (
                  <tr key={lic.id} className="hover:bg-ink-800/40 transition">
                    <td className="px-4 py-3 font-medium text-ink-100">
                      <div className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-brand-400 shrink-0" />
                        <div>
                          <div>{lic.name}</div>
                          <div className="text-[11px] font-mono text-mist-500">{lic.contract_number}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-ink-100">{lic.org_name || 'Enterprise Org'}</span>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <span className="text-ink-100 font-bold">{lic.assigned_seats_count || 0}</span>
                      <span className="text-mist-400"> / {lic.total_seats} seats</span>
                    </td>
                    <td className="px-4 py-3 text-mist-400">
                      {fmtDate(lic.expires_at)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                          isActive && 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
                          isSuspended && 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        )}
                      >
                        {lic.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-ink-100">
                      ${((lic.annual_value_cents || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      <span className="text-[10px] font-normal text-mist-500 ml-1 uppercase">{lic.currency}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedLicense(lic)}
                          className="rounded bg-ink-800 px-2.5 py-1 text-mist-200 hover:text-white hover:bg-ink-750 transition flex items-center gap-1"
                        >
                          <Users className="h-3 w-3" />
                          <span>Seats</span>
                        </button>

                        {isSuperAdmin && (
                          <>
                            <button
                              onClick={() => setRenewModalLicense(lic)}
                              className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-ink-100 transition"
                              title="Renew Term"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setRevokeModalLicense(lic)}
                              className="rounded p-1 text-mist-400 hover:bg-rose-500/10 hover:text-rose-400 transition"
                              title="Suspend License"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* SEATS ROSTER & ALLOCATION DRAWER / MODAL */}
      {selectedLicense && (
        <Modal
          open={true}
          title={`Seats Roster: ${selectedLicense.name}`}
          onClose={() => setSelectedLicense(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-ink-800 pb-3">
              <div>
                <span className="text-mist-400">Contract Number:</span>
                <p className="font-mono font-bold text-ink-100">{selectedLicense.contract_number}</p>
                <p className="text-mist-500">Org: {selectedLicense.org_name}</p>
              </div>
              <div className="text-right">
                <span className="text-mist-400">Capacity:</span>
                <p className="text-base font-black text-brand-400 font-mono">
                  {currentDetailed?.seats?.length || 0} / {selectedLicense.total_seats} Assigned
                </p>
              </div>
            </div>

            <div className="flex justify-between items-center">
              <h4 className="font-bold text-ink-100">Assigned Team Members</h4>
              <button
                onClick={() => setAssignUserModalOpen(true)}
                className="flex items-center gap-1 rounded bg-brand-500 px-2.5 py-1 text-white hover:bg-brand-600 transition"
              >
                <UserPlus className="h-3 w-3" />
                <span>Allocate Seat</span>
              </button>
            </div>

            {/* Seats list table */}
            <div className="rounded-lg border border-ink-800 bg-ink-950/60 overflow-hidden">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-ink-800 bg-ink-900/60 text-mist-400 text-[11px]">
                    <th className="p-2">User</th>
                    <th className="p-2">Seat Role</th>
                    <th className="p-2">Allocated Date</th>
                    <th className="p-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/40">
                  {(!currentDetailed?.seats || currentDetailed.seats.length === 0) ? (
                    <tr>
                      <td colSpan={4} className="p-4 text-center text-mist-500">
                        No team members currently assigned to this enterprise license.
                      </td>
                    </tr>
                  ) : (
                    currentDetailed.seats.map((seat) => (
                      <tr key={seat.id} className="hover:bg-ink-900/30">
                        <td className="p-2">
                          <div className="font-semibold text-ink-100">{seat.user_name}</div>
                          <div className="text-mist-500 font-mono text-[10px]">{seat.user_email}</div>
                        </td>
                        <td className="p-2">
                          <span className="rounded bg-ink-800 px-2 py-0.5 uppercase text-[10px] font-semibold text-ink-200">
                            {seat.seat_role}
                          </span>
                        </td>
                        <td className="p-2 text-mist-400">
                          {fmtDate(seat.assigned_at)}
                        </td>
                        <td className="p-2 text-right">
                          <button
                            onClick={() =>
                              revokeSeatMutation.mutate({
                                licenseId: selectedLicense.id,
                                userId: seat.user_id,
                              })
                            }
                            className="rounded p-1 text-mist-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                            title="Revoke Seat"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setSelectedLicense(null)}
                className="btn-primary"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ALLOCATE USER SEAT MODAL */}
      {assignUserModalOpen && selectedLicense && (
        <Modal
          open={true}
          title="Allocate Seat to Team Member"
          onClose={() => setAssignUserModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              assignSeatMutation.mutate({
                licenseId: selectedLicense.id,
                userId: fd.get('userId') as string,
                seatRole: fd.get('seatRole') as string,
              });
            }}
            className="space-y-4 text-xs"
          >
            <Field label="Select User to Assign">
              <select name="userId" required className="input w-full">
                <option value="">-- Choose User --</option>
                {(usersListQuery.data?.users || []).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.display_name || u.displayName} ({u.email})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Entitlement Role">
              <select name="seatRole" className="input w-full">
                <option value="editor">Editor (Full Studio & Rigging)</option>
                <option value="admin">Admin (Team & Quota Manager)</option>
                <option value="viewer">Viewer (Render & Preview Only)</option>
              </select>
            </Field>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setAssignUserModalOpen(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={assignSeatMutation.isPending}
                className="btn-primary"
              >
                {assignSeatMutation.isPending ? <Spinner /> : 'Assign Seat'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* RENEW LICENSE MODAL */}
      {renewModalLicense && (
        <Modal
          open={true}
          title={`Renew Contract: ${renewModalLicense.name}`}
          onClose={() => setRenewModalLicense(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              renewMutation.mutate({
                licenseId: renewModalLicense.id,
                extensionMonths: parseInt(fd.get('months') as string) || 12,
                addedSeats: parseInt(fd.get('addedSeats') as string) || 0,
              });
            }}
            className="space-y-4 text-xs"
          >
            <p className="text-mist-300">
              Extend contract duration and optionally augment total seat capacity.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Term Extension (Months)">
                <input
                  name="months"
                  type="number"
                  defaultValue={12}
                  min={1}
                  required
                  className="input w-full font-mono"
                />
              </Field>
              <Field label="Additional Seats to Add">
                <input
                  name="addedSeats"
                  type="number"
                  defaultValue={0}
                  min={0}
                  className="input w-full font-mono"
                />
              </Field>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setRenewModalLicense(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={renewMutation.isPending}
                className="btn-primary"
              >
                {renewMutation.isPending ? <Spinner /> : 'Renew Agreement'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* SUSPEND / REVOKE MODAL */}
      {revokeModalLicense && (
        <Modal
          open={true}
          title={`Suspend License: ${revokeModalLicense.name}`}
          onClose={() => setRevokeModalLicense(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              revokeMutation.mutate({
                licenseId: revokeModalLicense.id,
                reason: fd.get('reason') as string,
              });
            }}
            className="space-y-4 text-xs"
          >
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-rose-300 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Suspending this enterprise agreement immediately freezes seat privileges for all assigned team members.
              </span>
            </div>

            <Field label="Audit Reason">
              <textarea
                name="reason"
                required
                rows={2}
                placeholder="e.g. Contract expired without renewal, non-payment, mutual termination..."
                className="input w-full"
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setRevokeModalLicense(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={revokeMutation.isPending}
                className="btn-danger"
              >
                {revokeMutation.isPending ? <Spinner /> : 'Suspend License'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* PROVISION NEW ENTERPRISE CONTRACT MODAL */}
      {createModalOpen && (
        <Modal
          open={true}
          title="Provision Enterprise License Contract"
          onClose={() => setCreateModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              createMutation.mutate({
                name: fd.get('name') as string,
                contractNumber: fd.get('contractNumber') as string,
                orgId: orgId || fd.get('orgId') as string,
                totalSeats: parseInt(fd.get('totalSeats') as string) || 25,
                annualValueCents: Math.round(parseFloat((fd.get('annualDollars') as string) || '0') * 100),
                dedicatedSupport: fd.get('dedicatedSupport') === 'on',
                customSla: fd.get('customSla') === 'on',
                notes: fd.get('notes') as string,
              });
            }}
            className="space-y-4 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <Field label="Contract Name">
                <input
                  name="name"
                  placeholder="e.g. Disney Feature Animation Master License"
                  required
                  className="input w-full"
                />
              </Field>
              <Field label="Contract Number">
                <input
                  name="contractNumber"
                  placeholder="LIC-2026-CORP-01"
                  required
                  className="input w-full font-mono"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Committed Seats">
                <input
                  name="totalSeats"
                  type="number"
                  defaultValue={25}
                  min={1}
                  required
                  className="input w-full font-mono"
                />
              </Field>
              <Field label="Annual Contract Value ($)">
                <input
                  name="annualDollars"
                  type="number"
                  step="0.01"
                  defaultValue="24000.00"
                  required
                  className="input w-full font-mono"
                />
              </Field>
            </div>

            <div className="flex items-center gap-6 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  name="dedicatedSupport"
                  type="checkbox"
                  defaultChecked
                  className="rounded border-ink-700 bg-ink-900"
                />
                <span className="text-ink-200">Dedicated Technical Account Manager</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  name="customSla"
                  type="checkbox"
                  defaultChecked
                  className="rounded border-ink-700 bg-ink-900"
                />
                <span className="text-ink-200">Custom 99.99% Render Uptime SLA</span>
              </label>
            </div>

            <Field label="Contract Terms / Notes">
              <textarea
                name="notes"
                placeholder="Enterprise agreement terms, legal notes..."
                rows={2}
                className="input w-full"
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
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
                {createMutation.isPending ? <Spinner /> : 'Provision Contract'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
