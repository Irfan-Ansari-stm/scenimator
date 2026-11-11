'use client';

import React, { useState } from 'react';
import { Calendar, RefreshCw, Download, Building2, Clock, ChevronDown } from 'lucide-react';
import { ExportReportModal } from './ExportReportModal';
import { cn } from '@/lib/utils';

export interface AnalyticsHeaderProps {
  title: string;
  description: string;
  domain: 'overview' | 'studio-render' | 'ai-utilization' | 'user-growth' | 'system-health';
  range: string;
  onRangeChange: (r: string) => void;
  orgId?: string | null;
  onOrgChange?: (id: string | null) => void;
  organizations?: Array<{ id: string; name: string }>;
  isRefreshing?: boolean;
  onRefresh: () => void;
  lastUpdated?: string;
  customStartDate?: string;
  customEndDate?: string;
  onCustomDatesChange?: (start: string, end: string) => void;
}

export function AnalyticsHeader({
  title,
  description,
  domain,
  range,
  onRangeChange,
  orgId,
  onOrgChange,
  organizations = [],
  isRefreshing,
  onRefresh,
  lastUpdated,
  customStartDate,
  customEndDate,
  onCustomDatesChange
}: AnalyticsHeaderProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [tempStart, setTempStart] = useState(customStartDate || new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0]);
  const [tempEnd, setTempEnd] = useState(customEndDate || new Date().toISOString().split('T')[0]);

  const ranges = [
    { id: 'today', label: 'Today' },
    { id: '7d', label: '7D' },
    { id: '30d', label: '30D' },
    { id: '90d', label: '90D' },
    { id: '12m', label: '12M' },
    { id: 'custom', label: 'Custom' },
  ];

  const handleRangeSelect = (rId: string) => {
    if (rId === 'custom') {
      setShowCustomPicker(true);
    } else {
      setShowCustomPicker(false);
      onRangeChange(rId);
    }
  };

  const applyCustomRange = () => {
    if (onCustomDatesChange) {
      onCustomDatesChange(tempStart, tempEnd);
    }
    onRangeChange('custom');
    setShowCustomPicker(false);
  };

  return (
    <div className="space-y-4 mb-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-mist-100 sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-xs text-mist-400 sm:text-sm">
            {description}
          </p>
        </div>

        {/* Global Controls: Date Range, Workspace Filter, Refresh, Export */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Organization filter (when available) */}
          {organizations.length > 0 && onOrgChange && (
            <div className="relative">
              <select
                value={orgId || ''}
                onChange={(e) => onOrgChange(e.target.value || null)}
                className="h-9 rounded-lg border border-ink-750 bg-ink-900 px-3 py-1.5 text-xs text-mist-200 outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition"
              >
                <option value="">All Organizations (Global)</option>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date range toggle pill group */}
          <div className="inline-flex rounded-lg border border-ink-800 bg-ink-950 p-1">
            {ranges.map((r) => (
              <button
                key={r.id}
                onClick={() => handleRangeSelect(r.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition',
                  range === r.id
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'text-mist-400 hover:text-mist-200 hover:bg-ink-850'
                )}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Refresh button */}
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-ink-750 bg-ink-900 px-3 py-1.5 text-xs font-medium text-mist-300 hover:bg-ink-800 hover:text-mist-100 transition disabled:opacity-50"
            title="Refresh analytics telemetry"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin text-brand-400')} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {/* Export Report button */}
          <button
            onClick={() => setExportOpen(true)}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-brand-500/15 border border-brand-500/30 px-3 py-1.5 text-xs font-semibold text-brand-300 hover:bg-brand-500/25 transition shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {/* Custom Range Drawer */}
      {showCustomPicker && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-500/30 bg-ink-900/90 p-3 text-xs">
          <span className="font-medium text-mist-200">Custom Date Range:</span>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={tempStart}
              onChange={(e) => setTempStart(e.target.value)}
              className="field py-1 text-xs"
            />
            <span className="text-mist-500">to</span>
            <input
              type="date"
              value={tempEnd}
              onChange={(e) => setTempEnd(e.target.value)}
              className="field py-1 text-xs"
            />
          </div>
          <button
            onClick={applyCustomRange}
            className="btn-primary py-1 px-3 text-xs"
          >
            Apply Range
          </button>
          <button
            onClick={() => setShowCustomPicker(false)}
            className="btn-ghost py-1 px-2 text-xs text-mist-400"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Freshness banner */}
      {lastUpdated && (
        <div className="flex items-center justify-between text-[11px] text-mist-500 border-b border-ink-850 pb-2">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Live telemetry synchronized</span>
          </div>
          <div className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            <span>Last calculated: {new Date(lastUpdated).toLocaleTimeString()}</span>
          </div>
        </div>
      )}

      {/* Export Report Modal */}
      <ExportReportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        domain={domain}
        range={range}
        orgId={orgId}
      />
    </div>
  );
}
