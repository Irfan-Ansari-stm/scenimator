'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { AiCreditSummary, AiCreditTransaction } from '@/lib/types';
import {
  Coins,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  Download,
  Plus,
  RotateCcw,
  Check,
  AlertCircle,
  PieChart,
  Shield,
  Layers,
  X
} from 'lucide-react';

export default function AICreditMeteringPage() {
  const [summary, setSummary] = useState<AiCreditSummary | null>(null);
  const [transactions, setTransactions] = useState<AiCreditTransaction[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Top-up Modal State
  const [showAllocateModal, setShowAllocateModal] = useState<boolean>(false);
  const [allocAmount, setAllocAmount] = useState<number>(100);
  const [allocReason, setAllocReason] = useState<string>('Development grant / Monthly allowance top-up');
  const [allocating, setAllocating] = useState<boolean>(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumData, txData] = await Promise.all([
        api.ai.getCredits(),
        api.ai.listCreditTransactions({ limit: 50 })
      ]);
      setSummary(sumData);
      setTransactions(txData);
    } catch (err: any) {
      setError(err?.message || 'Failed to load credit metering information');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocAmount || allocAmount <= 0) {
      setError('Please provide a valid credit amount.');
      return;
    }

    setAllocating(true);
    setError(null);
    try {
      await api.ai.allocateCredits({
        amount: allocAmount,
        description: allocReason,
        transactionType: 'allocation'
      });
      setSuccessMsg(`Successfully allocated ${allocAmount} credits to the workspace!`);
      setShowAllocateModal(false);
      loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to allocate credits');
    } finally {
      setAllocating(false);
    }
  };

  const handleExportCsv = () => {
    if (transactions.length === 0) return;
    const headers = ['Transaction ID', 'Date', 'Type', 'Amount', 'Balance After', 'Description', 'User'];
    const rows = transactions.map((t) => [
      t.id,
      new Date(t.created_at).toISOString(),
      t.transaction_type,
      t.amount,
      t.balance_after,
      `"${(t.description || '').replace(/"/g, '""')}"`,
      `"${t.user_name || t.user_email || 'System'}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `animatepro-ai-credits-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const balance = summary?.balance ?? 500;
  const allowance = summary?.allowance ?? 500;
  const used = summary?.usedThisCycle ?? 0;
  const usagePct = allowance > 0 ? Math.min(100, Math.round((used / allowance) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-md shadow-amber-500/20">
              <Coins className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">AI Credit Metering</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Workspace credit balances, generation usage telemetry, and real-time transaction ledgers.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowAllocateModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white font-medium text-xs hover:bg-indigo-500 shadow-md shadow-indigo-500/20 active:scale-95 transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Add / Allocate Credits</span>
          </button>

          <button
            onClick={handleExportCsv}
            disabled={transactions.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-sm flex items-center gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
          <div className="flex-1">{error}</div>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-3">
          <Check className="h-5 w-5 shrink-0 text-emerald-600" />
          <div className="flex-1">{successMsg}</div>
        </div>
      )}

      {/* Primary Credit Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Available Balance */}
        <div className="p-6 rounded-2xl bg-gradient-to-br from-indigo-900 to-slate-900 text-white shadow-lg relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-10">
            <Coins className="h-32 w-32" />
          </div>
          <span className="text-xs font-semibold text-indigo-300 uppercase tracking-wider block mb-1">
            Available Credit Balance
          </span>
          <div className="text-4xl font-extrabold tracking-tight mt-1">
            {balance} <span className="text-lg font-normal text-indigo-200">Credits</span>
          </div>
          <p className="text-xs text-indigo-200/80 mt-4">
            Supports ~{Math.floor(balance / 1)} full animation generations.
          </p>
        </div>

        {/* Quota & Usage Meter */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Monthly Consumption
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900 dark:text-white">{used}</span>
              <span className="text-xs text-slate-400">/ {allowance} plan credits</span>
            </div>

            <div className="mt-4">
              <div className="flex justify-between text-xs text-slate-500 mb-1.5 font-medium">
                <span>Usage Progress</span>
                <span>{usagePct}%</span>
              </div>
              <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all rounded-full"
                  style={{ width: `${usagePct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Tier: <strong>{summary?.planName || 'Studio Plan'}</strong></span>
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <span>Resets in 18 days</span>
            </span>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Synthesized Categories
          </span>
          <div className="space-y-2 pt-1">
            {summary?.modelBreakdown && summary.modelBreakdown.length > 0 ? (
              summary.modelBreakdown.map((b, i) => (
                <div key={i} className="flex justify-between items-center text-xs">
                  <span className="text-slate-700 dark:text-slate-300 capitalize font-medium">
                    {b.category.replace('_', ' ')}
                  </span>
                  <span className="font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                    {b.count} runs
                  </span>
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-400 italic py-2">
                No generational breakdown records yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Credit Ledger Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm space-y-3 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Credit Transaction Ledger
            </h3>
            <p className="text-xs text-slate-500">Immutable audit log of all balance changes, allocations, and deductions.</p>
          </div>
          <button
            onClick={loadData}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Refresh Ledger"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Balance After</th>
                <th className="py-3 px-4">Description / Reference</th>
                <th className="py-3 px-4">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    <div className="h-5 w-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <span>Loading transaction ledger...</span>
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No credit transactions recorded yet. Balance reflects base plan allocation.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const isDeduction = tx.transaction_type === 'deduction';
                  const isRefund = tx.transaction_type === 'refund';
                  const isAllocation = tx.transaction_type === 'allocation' || tx.transaction_type === 'adjustment';

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                        {new Date(tx.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            isDeduction
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : isRefund
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {isDeduction && <ArrowDownLeft className="h-3 w-3" />}
                          {isRefund && <RotateCcw className="h-3 w-3" />}
                          {isAllocation && <ArrowUpRight className="h-3 w-3" />}
                          <span>{tx.transaction_type}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4 font-mono font-semibold">
                        <span className={isDeduction ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                          {isDeduction ? `-${tx.amount}` : `+${tx.amount}`}
                        </span>
                      </td>

                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                        {tx.balance_after}
                      </td>

                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-sm truncate">
                        {tx.description || 'AI synthesis execution'}
                      </td>

                      <td className="py-3 px-4 text-slate-500">
                        {tx.user_name || tx.user_email || 'System'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Top-Up / Allocate Credits */}
      {showAllocateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Allocate AI Credits</h3>
                <p className="text-xs text-slate-500">Grant credit quota directly to this workspace.</p>
              </div>
              <button
                onClick={() => setShowAllocateModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAllocate} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Credit Amount
                </label>
                <input
                  type="number"
                  min="10"
                  max="50000"
                  step="10"
                  value={allocAmount}
                  onChange={(e) => setAllocAmount(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-bold text-base"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Memo / Description
                </label>
                <input
                  type="text"
                  value={allocReason}
                  onChange={(e) => setAllocReason(e.target.value)}
                  placeholder="e.g. Q4 Studio Animation Expansion"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAllocateModal(false)}
                  className="flex-1 py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={allocating || allocAmount <= 0}
                  className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-500 disabled:opacity-50"
                >
                  {allocating ? 'Processing...' : 'Grant Credits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
