'use client';

import React from 'react';
import Link from 'next/link';
import { TrendingUp, TrendingDown, Minus, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AnalyticsKpi } from '@/lib/types';

export interface KpiCardProps {
  kpi: AnalyticsKpi;
  icon?: React.ReactNode;
}

export function KpiCard({ kpi, icon }: KpiCardProps) {
  const isPositive = kpi.trend === 'up' && kpi.changePct >= 0;
  const isNegative = kpi.trend === 'down' || kpi.changePct < 0;

  const cardContent = (
    <div className={cn(
      'group relative flex flex-col justify-between rounded-xl border border-ink-800 bg-ink-900/60 p-4 transition-all duration-200',
      kpi.targetUrl && 'hover:border-brand-500/50 hover:bg-ink-850/70 hover:shadow-lg cursor-pointer'
    )}>
      {/* Top row: Title and Icon / Link Icon */}
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-mist-400 group-hover:text-mist-200 transition">
          {kpi.title}
        </span>
        <div className="flex items-center gap-1.5">
          {icon && <span className="text-mist-400 group-hover:text-brand-400 transition">{icon}</span>}
          {kpi.targetUrl && (
            <ArrowUpRight className="h-3.5 w-3.5 text-mist-500 opacity-0 group-hover:opacity-100 group-hover:text-brand-400 transition" />
          )}
        </div>
      </div>

      {/* Main Metric Value */}
      <div className="mt-3">
        <div className="font-display text-2xl font-bold tracking-tight text-mist-100">
          {kpi.formattedValue}
        </div>
      </div>

      {/* Bottom row: Trend badge & comparison period */}
      <div className="mt-3 flex items-center justify-between text-xs pt-2 border-t border-ink-850/60">
        <div className={cn(
          'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-[11px]',
          isPositive && 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20',
          isNegative && 'bg-rose-500/15 text-rose-400 border border-rose-500/20',
          !isPositive && !isNegative && 'bg-ink-800 text-mist-400'
        )}>
          {isPositive ? (
            <TrendingUp className="h-3 w-3" />
          ) : isNegative ? (
            <TrendingDown className="h-3 w-3" />
          ) : (
            <Minus className="h-3 w-3" />
          )}
          <span>{kpi.changePct > 0 ? `+${kpi.changePct}%` : `${kpi.changePct}%`}</span>
        </div>

        <span className="text-[11px] text-mist-500 truncate max-w-[130px]" title={kpi.periodLabel}>
          {kpi.periodLabel}
        </span>
      </div>

      {/* Subtext footnote */}
      {kpi.subtext && (
        <div className="mt-1 text-[10px] text-mist-500 truncate">
          {kpi.subtext}
        </div>
      )}
    </div>
  );

  if (kpi.targetUrl) {
    return <Link href={kpi.targetUrl}>{cardContent}</Link>;
  }

  return cardContent;
}
