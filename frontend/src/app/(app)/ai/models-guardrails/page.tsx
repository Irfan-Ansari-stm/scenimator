'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { AiProvider, AiModel, AiGuardrails } from '@/lib/types';
import {
  ShieldCheck,
  Cpu,
  Sliders,
  Check,
  AlertCircle,
  Activity,
  Zap,
  Lock,
  Plus,
  Trash2,
  RefreshCw,
  Server
} from 'lucide-react';

export default function AIModelsGuardrailsPage() {
  const [providers, setProviders] = useState<AiProvider[]>([]);
  const [models, setModels] = useState<AiModel[]>([]);
  const [guardrails, setGuardrails] = useState<AiGuardrails>({
    max_prompt_length: 2000,
    rate_limit_per_hour: 30,
    daily_org_limit: 500,
    blocked_keywords: ['nsfw', 'hate', 'violence', 'exploit'],
    content_filter_level: 'strict',
    is_enabled: true
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [savingGuardrails, setSavingGuardrails] = useState<boolean>(false);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ provider: string; message: string; latencyMs: number } | null>(null);
  const [newKeyword, setNewKeyword] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [provData, modData, guardData] = await Promise.all([
        api.ai.listProviders(),
        api.ai.listModels(),
        api.ai.getGuardrails()
      ]);
      setProviders(provData);
      setModels(modData);
      if (guardData) setGuardrails(guardData);
    } catch (err: any) {
      setError(err?.message || 'Failed to load AI configurations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleTestProvider = async (key: string) => {
    setTestingKey(key);
    setTestResult(null);
    setError(null);
    try {
      const res = await api.ai.testProvider(key);
      setTestResult(res);
    } catch (err: any) {
      setError(err?.message || `Failed to verify provider ${key}`);
    } finally {
      setTestingKey(null);
    }
  };

  const handleToggleProvider = async (key: string, currentStatus: boolean) => {
    try {
      await api.ai.updateProvider(key, { is_enabled: !currentStatus });
      setProviders((prev) =>
        prev.map((p) => (p.key === key ? { ...p, is_enabled: !currentStatus } : p))
      );
      setSuccessMsg(`Provider ${key} updated.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update provider status');
    }
  };

  const handleToggleModel = async (key: string, currentStatus: boolean) => {
    try {
      await api.ai.updateModel(key, { is_enabled: !currentStatus });
      setModels((prev) =>
        prev.map((m) => (m.key === key ? { ...m, is_enabled: !currentStatus } : m))
      );
      setSuccessMsg(`Model ${key} status updated.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update model status');
    }
  };

  const handleUpdateModelCost = async (key: string, newCost: number) => {
    try {
      await api.ai.updateModel(key, { credit_cost: newCost });
      setModels((prev) =>
        prev.map((m) => (m.key === key ? { ...m, credit_cost: newCost } : m))
      );
      setSuccessMsg(`Credit cost for ${key} updated.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update credit cost');
    }
  };

  const handleSaveGuardrails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGuardrails(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.ai.updateGuardrails({
        max_prompt_length: guardrails.max_prompt_length,
        rate_limit_per_hour: guardrails.rate_limit_per_hour,
        daily_org_limit: guardrails.daily_org_limit,
        blocked_keywords: guardrails.blocked_keywords,
        content_filter_level: guardrails.content_filter_level,
        is_enabled: guardrails.is_enabled
      });
      setGuardrails(res);
      setSuccessMsg('Safety guardrails and rate-limit parameters updated successfully!');
    } catch (err: any) {
      setError(err?.message || 'Failed to save guardrails');
    } finally {
      setSavingGuardrails(false);
    }
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const token = newKeyword.trim().toLowerCase();
    if (!token || guardrails.blocked_keywords.includes(token)) return;
    setGuardrails((prev) => ({
      ...prev,
      blocked_keywords: [...prev.blocked_keywords, token]
    }));
    setNewKeyword('');
  };

  const handleRemoveKeyword = (keyword: string) => {
    setGuardrails((prev) => ({
      ...prev,
      blocked_keywords: prev.blocked_keywords.filter((k) => k !== keyword)
    }));
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">AI Models & Guardrails</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Manage backend generative AI models, provider orchestration endpoints, and organization safety policies.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={loadAll}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Reload Config</span>
        </button>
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

      {/* Provider Test Result Toast */}
      {testResult && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 text-blue-900 dark:text-blue-200 text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>{testResult.message}</span>
            <span className="font-mono px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900 text-xs font-semibold">
              {testResult.latencyMs}ms latency
            </span>
          </div>
          <button
            onClick={() => setTestResult(null)}
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SECTION 1: AI Provider Orchestrators */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Server className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Active AI Providers & Engines</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {providers.map((p) => (
            <div
              key={p.key}
              className={`p-5 rounded-2xl border transition-all ${
                p.is_enabled
                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800/60 opacity-70'
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 font-mono uppercase">
                  {p.provider_type}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase ${
                    p.status === 'active'
                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {p.status}
                </span>
              </div>

              <h3 className="font-bold text-slate-900 dark:text-white text-base">{p.name}</h3>
              <p className="text-xs text-slate-400 font-mono mt-1 truncate" title={p.base_url}>
                {p.base_url}
              </p>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => handleToggleProvider(p.key, p.is_enabled)}
                  className={`px-2.5 py-1 rounded-md font-medium text-xs transition-colors ${
                    p.is_enabled
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {p.is_enabled ? 'Enabled' : 'Disabled'}
                </button>

                <button
                  type="button"
                  onClick={() => handleTestProvider(p.key)}
                  disabled={testingKey === p.key}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1"
                >
                  {testingKey === p.key ? (
                    <RefreshCw className="h-3 w-3 animate-spin" />
                  ) : (
                    <Zap className="h-3 w-3 text-amber-500" />
                  )}
                  <span>Ping</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 2: AI Models Configuration */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Generative Kinematics Models</h2>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Model Engine</th>
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4">Capabilities</th>
                  <th className="py-3 px-4">Max Duration</th>
                  <th className="py-3 px-4">Credit Cost</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {models.map((m) => (
                  <tr key={m.key} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                      <div className="text-slate-400 font-mono text-[11px]">{m.key}</div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                      {m.provider_name || m.provider_key}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1">
                        {(m.capabilities || []).map((c, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            {c.replace('_', ' ')}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-700 dark:text-slate-300">
                      {m.max_duration_sec}s
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={m.credit_cost}
                        onChange={(e) => handleUpdateModelCost(m.key, parseInt(e.target.value, 10))}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-semibold"
                      >
                        <option value="1">1 Credit</option>
                        <option value="2">2 Credits</option>
                        <option value="3">3 Credits</option>
                        <option value="5">5 Credits</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleToggleModel(m.key, m.is_enabled)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                          m.is_enabled
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {m.is_enabled ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 3: Content Moderation & Safety Guardrails Form */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Workspace Guardrails & Moderation</h2>
        </div>

        <form onSubmit={handleSaveGuardrails} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-6">
          {/* Master Toggle */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Enforce Safety Guardrails</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reject malicious prompts, enforce rate limits per user, and prevent unauthorized keyword generation.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={guardrails.is_enabled}
                onChange={(e) => setGuardrails({ ...guardrails, is_enabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Max Prompt Length */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Max Prompt Length (Characters)
              </label>
              <input
                type="number"
                min="100"
                max="5000"
                step="100"
                value={guardrails.max_prompt_length}
                onChange={(e) => setGuardrails({ ...guardrails, max_prompt_length: parseInt(e.target.value, 10) || 2000 })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">Maximum allowable characters per synthesis prompt</span>
            </div>

            {/* Rate limit per hour */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Hourly Limit (Per User)
              </label>
              <input
                type="number"
                min="5"
                max="200"
                value={guardrails.rate_limit_per_hour}
                onChange={(e) => setGuardrails({ ...guardrails, rate_limit_per_hour: parseInt(e.target.value, 10) || 30 })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">Max requests an individual user can trigger per hour</span>
            </div>

            {/* Daily Org Limit */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Daily Workspace Quota
              </label>
              <input
                type="number"
                min="50"
                max="5000"
                value={guardrails.daily_org_limit}
                onChange={(e) => setGuardrails({ ...guardrails, daily_org_limit: parseInt(e.target.value, 10) || 500 })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">Max requests for the entire team in a 24h window</span>
            </div>
          </div>

          {/* Content Filter Level */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
              Content Filter Strictness
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'standard', title: 'Standard', desc: 'Blocks overtly abusive & harmful prompts' },
                { id: 'strict', title: 'Strict (Recommended)', desc: 'Blocks suggestive, violent, and copyrighted patterns' },
                { id: 'enterprise', title: 'Enterprise Safe', desc: 'Strict zero-tolerance filter with audit alerts' },
              ].map((lvl) => (
                <div
                  key={lvl.id}
                  onClick={() => setGuardrails({ ...guardrails, content_filter_level: lvl.id as any })}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                    guardrails.content_filter_level === lvl.id
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="font-semibold text-xs text-slate-900 dark:text-white mb-0.5">{lvl.title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{lvl.desc}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Blocked Keywords Tag Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Blocked Keywords & Tokens
            </label>
            <div className="flex flex-wrap gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 mb-3 min-h-[50px]">
              {guardrails.blocked_keywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-600 shadow-sm"
                >
                  <span>{kw}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveKeyword(kw)}
                    className="text-slate-400 hover:text-red-500 transition-colors"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                placeholder="Add forbidden keyword or phrase..."
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddKeyword}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 text-white text-xs font-medium hover:bg-slate-700"
              >
                Add Token
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              type="submit"
              disabled={savingGuardrails}
              className="py-2.5 px-6 rounded-xl bg-indigo-600 text-white font-medium text-xs hover:bg-indigo-500 shadow-md shadow-indigo-500/20 disabled:opacity-50 transition-all flex items-center gap-2"
            >
              {savingGuardrails && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Guardrails Policy</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
