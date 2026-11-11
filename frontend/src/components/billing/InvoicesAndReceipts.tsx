'use client';

import React, { useState } from 'react';
import {
  FileText, Download, Printer, Search, Filter, RefreshCw, Plus,
  DollarSign, CheckCircle2, Clock, AlertCircle, XCircle, RotateCcw,
  Eye, ChevronRight, ArrowUpRight
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, Field, Spinner, PageLoader, Badge, errMsg, Empty } from '@/components/ui';
import { fmtDate, cn } from '@/lib/utils';
import type { BillingInvoiceItem, BillingInvoiceStats } from '@/lib/types';

export function InvoicesAndReceipts() {
  const qc = useQueryClient();
  const { user, orgId } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin') || user?.permissions?.includes('billing.invoices.manage'));

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedInvoice, setSelectedInvoice] = useState<BillingInvoiceItem | null>(null);
  const [refundModalInvoice, setRefundModalInvoice] = useState<BillingInvoiceItem | null>(null);
  const [createInvoiceModalOpen, setCreateInvoiceModalOpen] = useState(false);

  // Queries
  const statsQuery = useQuery<BillingInvoiceStats>({
    queryKey: ['billing', 'invoiceStats', orgId],
    queryFn: () => api.billing.getInvoiceStats(orgId || undefined),
  });

  const invoicesQuery = useQuery({
    queryKey: ['billing', 'invoices', { search, statusFilter, orgId }],
    queryFn: () => api.billing.listInvoices({
      search: search.trim() || undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      allOrgs: isSuperAdmin ? 'true' : 'false',
      limit: 100,
    }),
  });

  // Mutations
  const refundMutation = useMutation({
    mutationFn: ({ id, amountCents, reason }: { id: string; amountCents?: number; reason: string }) =>
      api.billing.refundInvoice(id, { amountCents, reason }),
    onSuccess: (res) => {
      toast.success(res.message || 'Refund processed successfully');
      setRefundModalInvoice(null);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const createInvoiceMutation = useMutation({
    mutationFn: (data: any) => api.billing.createInvoice(data),
    onSuccess: (inv) => {
      toast.success(`Invoice ${inv.invoice_number} generated`);
      setCreateInvoiceModalOpen(false);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const invoices: BillingInvoiceItem[] = invoicesQuery.data?.invoices || [];

  const handlePrint = (inv: BillingInvoiceItem) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>Invoice ${inv.invoice_number} - AnimatePro</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 40px; color: #111; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #6366f1; padding-bottom: 20px; }
            .logo { font-size: 24px; font-weight: bold; color: #6366f1; }
            .meta { margin-top: 20px; line-height: 1.6; font-size: 14px; }
            table { width: 100%; border-collapse: collapse; margin-top: 30px; }
            th { text-align: left; background: #f3f4f6; padding: 10px; font-size: 13px; }
            td { padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 14px; }
            .totals { margin-top: 30px; float: right; width: 300px; }
            .totals-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 14px; }
            .totals-row.grand { font-size: 18px; font-weight: bold; border-top: 2px solid #111; padding-top: 10px; }
            .paid-badge { display: inline-block; padding: 4px 10px; background: #dcfce7; color: #166534; font-weight: bold; border-radius: 4px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="logo">ANIMATEPRO CLOUD</div>
              <p>Enterprise 2D Animation & Motion Infrastructure</p>
            </div>
            <div style="text-align: right;">
              <h2>INVOICE</h2>
              <p><strong>${inv.invoice_number}</strong></p>
              <span class="paid-badge">${inv.status.toUpperCase()}</span>
            </div>
          </div>
          <div class="meta">
            <p><strong>Billed To:</strong> ${inv.customer_name || 'Organization Workspace'}<br/>
            <strong>Email:</strong> ${inv.customer_email || 'billing@customer.com'}<br/>
            <strong>Date:</strong> ${fmtDate(inv.created_at)}<br/>
            <strong>Due Date:</strong> ${fmtDate(inv.due_date || inv.created_at)}</p>
          </div>
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th style="text-align: center;">Qty</th>
                <th style="text-align: right;">Unit Price</th>
                <th style="text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${(inv.line_items || []).map((li) => `
                <tr>
                  <td>${li.description}</td>
                  <td style="text-align: center;">${li.quantity}</td>
                  <td style="text-align: right;">$${(li.unitPriceCents / 100).toFixed(2)}</td>
                  <td style="text-align: right;">$${((li.quantity * li.unitPriceCents) / 100).toFixed(2)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="totals">
            <div class="totals-row">
              <span>Subtotal:</span>
              <span>$${((inv.subtotal_cents || inv.amount_due_cents) / 100).toFixed(2)}</span>
            </div>
            ${inv.tax_cents ? `
              <div class="totals-row">
                <span>Tax:</span>
                <span>$${(inv.tax_cents / 100).toFixed(2)}</span>
              </div>
            ` : ''}
            <div class="totals-row grand">
              <span>Total Paid:</span>
              <span>$${((inv.amount_paid_cents || inv.amount_due_cents) / 100).toFixed(2)} ${inv.currency?.toUpperCase() || 'USD'}</span>
            </div>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 300);
  };

  return (
    <div className="space-y-6">
      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Gross Invoiced</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.grossRevenueFormatted : '$0.00'}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            {stats ? `${stats.totalInvoices} total transactions` : 'Loading...'}
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Net Collected</span>
            <CheckCircle2 className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.netRevenueFormatted : '$0.00'}
          </div>
          <p className="mt-1 text-xs text-emerald-400">
            {stats ? `${stats.paidCount} paid in full` : '0 paid'}
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Refunded</span>
            <RotateCcw className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.totalRefundedFormatted : '$0.00'}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            Reversals & charge credits
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Outstanding Due</span>
            <Clock className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.outstandingFormatted : '$0.00'}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            {stats ? `${stats.openCount} open invoice(s)` : '0 open'}
          </p>
        </div>
      </div>

      {/* Control Bar: Search + Filter + Actions */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-400" />
            <input
              type="text"
              placeholder="Search invoice # or customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-64 rounded-lg border border-ink-750 bg-ink-900 pl-8 pr-3 text-xs text-ink-100 placeholder-mist-500 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex rounded-lg border border-ink-750 bg-ink-900 p-0.5 text-xs">
            {['all', 'paid', 'open', 'void', 'uncollectible'].map((st) => (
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
              onClick={() => setCreateInvoiceModalOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-2 text-xs font-medium text-white shadow hover:bg-brand-600 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Invoice</span>
            </button>
          )}
        </div>
      </div>

      {/* Invoices Table */}
      {invoicesQuery.isLoading ? (
        <PageLoader />
      ) : invoices.length === 0 ? (
        <Empty
          icon={<FileText className="h-8 w-8" />}
          title="No invoices found"
          body="Invoices and billing receipts generated by your subscription plan will be displayed here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-900/60 backdrop-blur-sm">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-ink-800 bg-ink-950/40 text-mist-400 font-semibold uppercase tracking-wider">
                <th className="px-4 py-3">Invoice Number</th>
                <th className="px-4 py-3">Recipient / Customer</th>
                <th className="px-4 py-3">Date Issued</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-ink-200">
              {invoices.map((inv) => {
                const isPaid = inv.status === 'paid';
                const isOpen = inv.status === 'open';
                const isVoid = inv.status === 'void';

                return (
                  <tr key={inv.id} className="hover:bg-ink-800/40 transition">
                    <td className="px-4 py-3 font-mono font-medium text-ink-100">
                      <div className="flex items-center gap-2">
                        <FileText className="h-3.5 w-3.5 text-brand-400" />
                        <span>{inv.invoice_number}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink-100">{inv.customer_name || 'Organization Workspace'}</div>
                      <div className="text-[11px] text-mist-500">{inv.customer_email || 'billing@workspace.internal'}</div>
                    </td>
                    <td className="px-4 py-3 text-mist-400">
                      {fmtDate(inv.created_at || inv.issued_at)}
                    </td>
                    <td className="px-4 py-3 text-mist-400">
                      {inv.due_date ? fmtDate(inv.due_date) : 'Immediate'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                          isPaid && 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
                          isOpen && 'bg-sky-500/10 text-sky-400 border border-sky-500/20',
                          isVoid && 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        )}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-ink-100">
                      ${(inv.amount_due_cents / 100).toFixed(2)}
                      <span className="text-[10px] font-normal text-mist-500 ml-1 uppercase">{inv.currency}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedInvoice(inv)}
                          className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-ink-100 transition"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handlePrint(inv)}
                          className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-ink-100 transition"
                          title="Print / Save PDF"
                        >
                          <Printer className="h-4 w-4" />
                        </button>
                        {isSuperAdmin && isPaid && (
                          <button
                            onClick={() => setRefundModalInvoice(inv)}
                            className="rounded p-1 text-mist-400 hover:bg-rose-500/10 hover:text-rose-400 transition"
                            title="Process Refund"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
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

      {/* INVOICE DETAILS DRAWER / MODAL */}
      {selectedInvoice && (
        <Modal
          open={true}
          title={`Invoice ${selectedInvoice.invoice_number}`}
          onClose={() => setSelectedInvoice(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-ink-800 pb-3">
              <div>
                <span className="text-mist-400">Customer:</span>
                <p className="font-bold text-ink-100 text-sm">{selectedInvoice.customer_name || 'Organization Workspace'}</p>
                <p className="text-mist-500">{selectedInvoice.customer_email}</p>
              </div>
              <div className="text-right">
                <span className="text-mist-400">Total Billed:</span>
                <p className="text-base font-black text-emerald-400 font-mono">
                  ${(selectedInvoice.amount_due_cents / 100).toFixed(2)} {selectedInvoice.currency?.toUpperCase()}
                </p>
                <span className="inline-block mt-0.5 rounded bg-ink-800 px-2 py-0.5 font-semibold uppercase text-[10px] text-ink-200">
                  {selectedInvoice.status}
                </span>
              </div>
            </div>

            {/* Line items table */}
            <div>
              <h4 className="font-semibold text-ink-200 mb-2">Itemized Breakdown</h4>
              <div className="rounded-lg border border-ink-800 bg-ink-950/60 overflow-hidden">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-ink-800 bg-ink-900/60 text-mist-400 text-[11px]">
                      <th className="p-2">Description</th>
                      <th className="p-2 text-center">Qty</th>
                      <th className="p-2 text-right">Rate</th>
                      <th className="p-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-800/40">
                    {(selectedInvoice.line_items || []).map((li, idx) => (
                      <tr key={idx}>
                        <td className="p-2 text-ink-100">{li.description}</td>
                        <td className="p-2 text-center text-mist-400">{li.quantity}</td>
                        <td className="p-2 text-right font-mono">${(li.unitPriceCents / 100).toFixed(2)}</td>
                        <td className="p-2 text-right font-mono font-semibold text-ink-100">
                          ${((li.quantity * li.unitPriceCents) / 100).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Calculation details */}
            <div className="rounded-lg bg-ink-950/40 p-3 space-y-1.5 font-mono text-[11px]">
              <div className="flex justify-between text-mist-400">
                <span>Subtotal:</span>
                <span>${((selectedInvoice.subtotal_cents || selectedInvoice.amount_due_cents) / 100).toFixed(2)}</span>
              </div>
              {selectedInvoice.tax_cents > 0 && (
                <div className="flex justify-between text-mist-400">
                  <span>Sales Tax:</span>
                  <span>${(selectedInvoice.tax_cents / 100).toFixed(2)}</span>
                </div>
              )}
              {selectedInvoice.discount_cents > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Discount Applied:</span>
                  <span>-${(selectedInvoice.discount_cents / 100).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-ink-800 pt-1.5 font-bold text-ink-50">
                <span>Total Amount:</span>
                <span>${(selectedInvoice.amount_due_cents / 100).toFixed(2)}</span>
              </div>
            </div>

            {selectedInvoice.refund_reason && (
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-2 text-amber-300">
                <strong>Refund Record:</strong> {selectedInvoice.refund_reason} (at {fmtDate(selectedInvoice.refunded_at || '')})
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button
                type="button"
                onClick={() => handlePrint(selectedInvoice)}
                className="btn-ghost flex items-center gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Invoice</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="btn-primary"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* REFUND MODAL */}
      {refundModalInvoice && (
        <Modal
          open={true}
          title={`Refund Invoice ${refundModalInvoice.invoice_number}`}
          onClose={() => setRefundModalInvoice(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const amountInput = fd.get('amount') as string;
              refundMutation.mutate({
                id: refundModalInvoice.id,
                amountCents: amountInput ? Math.round(parseFloat(amountInput) * 100) : undefined,
                reason: fd.get('reason') as string,
              });
            }}
            className="space-y-4 text-xs"
          >
            <p className="text-mist-300">
              Issue a full or partial credit card refund for this transaction.
            </p>

            <Field label="Refund Amount ($) (Leave blank for full amount)">
              <input
                name="amount"
                type="number"
                step="0.01"
                placeholder={`Full: ${(refundModalInvoice.amount_due_cents / 100).toFixed(2)}`}
                className="input w-full font-mono"
              />
            </Field>

            <Field label="Reason for Refund">
              <textarea
                name="reason"
                required
                rows={3}
                placeholder="e.g. Accidental annual charge, customer requested credit..."
                className="input w-full"
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRefundModalInvoice(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={refundMutation.isPending}
                className="btn-danger"
              >
                {refundMutation.isPending ? <Spinner /> : 'Execute Refund'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* CREATE MANUAL INVOICE MODAL */}
      {createInvoiceModalOpen && (
        <CreateInvoiceModal
          onClose={() => setCreateInvoiceModalOpen(false)}
          onSubmit={(data) => createInvoiceMutation.mutate(data)}
          isPending={createInvoiceMutation.isPending}
        />
      )}
    </div>
  );
}

function CreateInvoiceModal({
  onClose,
  onSubmit,
  isPending,
}: {
  onClose: () => void;
  onSubmit: (data: any) => void;
  isPending: boolean;
}) {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [description, setDescription] = useState('AnimatePro Enterprise Studio Addon');
  const [qty, setQty] = useState(1);
  const [unitDollars, setUnitDollars] = useState('99.00');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      customerName,
      customerEmail,
      lineItems: [
        {
          description,
          quantity: Number(qty) || 1,
          unitPriceCents: Math.round(parseFloat(unitDollars || '0') * 100),
        },
      ],
      notes,
    });
  };

  return (
    <Modal open={true} title="Generate Custom Invoice" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Customer / Company Name">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Acme Animation Studios"
              required
              className="input w-full"
            />
          </Field>
          <Field label="Customer Email">
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="finance@acme.com"
              required
              className="input w-full"
            />
          </Field>
        </div>

        <Field label="Line Item Description">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            className="input w-full"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity">
            <input
              type="number"
              min="1"
              value={qty}
              onChange={(e) => setQty(parseInt(e.target.value) || 1)}
              required
              className="input w-full font-mono"
            />
          </Field>
          <Field label="Unit Price ($)">
            <input
              type="number"
              step="0.01"
              value={unitDollars}
              onChange={(e) => setUnitDollars(e.target.value)}
              required
              className="input w-full font-mono"
            />
          </Field>
        </div>

        <Field label="Memo / Terms">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Net 30 days payment terms..."
            rows={2}
            className="input w-full"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={isPending} className="btn-primary">
            {isPending ? <Spinner /> : 'Issue Invoice'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
