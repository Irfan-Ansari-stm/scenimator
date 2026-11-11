'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';

// =============================================================================
// 1. AREA TREND CHART (Interactive SVG with bezier curves and hover tooltip)
// =============================================================================

export interface SeriesConfig {
  key: string;
  label: string;
  color: string; // e.g. '#6366f1'
  gradientId: string;
}

export interface AreaTrendChartProps {
  data: Array<Record<string, any>>;
  dateKey?: string;
  series: SeriesConfig[];
  height?: number;
  title?: string;
  subtitle?: string;
  unit?: string;
}

export function AreaTrendChart({
  data = [],
  dateKey = 'date',
  series,
  height = 240,
  title,
  subtitle,
  unit = ''
}: AreaTrendChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-ink-800 bg-ink-900/40 text-xs text-mist-500">
        No time-series data available for selected window.
      </div>
    );
  }

  const width = 800;
  const paddingX = 40;
  const paddingY = 30;
  const chartW = width - paddingX * 2;
  const chartH = height - paddingY * 2;

  // Find max value across all series
  let maxVal = 0;
  data.forEach((d) => {
    series.forEach((s) => {
      const v = Number(d[s.key]) || 0;
      if (v > maxVal) maxVal = v;
    });
  });
  if (maxVal === 0) maxVal = 10;
  // Round maxVal up to clean interval
  const roundMax = Math.ceil(maxVal * 1.15);

  const getX = (idx: number) => {
    if (data.length <= 1) return paddingX + chartW / 2;
    return paddingX + (idx / (data.length - 1)) * chartW;
  };

  const getY = (val: number) => {
    const clamped = Math.max(0, val);
    return height - paddingY - (clamped / roundMax) * chartH;
  };

  // Build SVG smooth path command
  const makePath = (key: string) => {
    const points = data.map((d, i) => ({ x: getX(i), y: getY(Number(d[key]) || 0) }));
    if (points.length === 0) return '';
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const makeAreaPath = (key: string) => {
    const linePath = makePath(key);
    if (!linePath) return '';
    const lastX = getX(data.length - 1);
    const firstX = getX(0);
    const bottomY = height - paddingY;
    return `${linePath} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;
  };

  const hoveredPoint = hoverIndex !== null ? data[hoverIndex] : null;

  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4 relative overflow-hidden">
      {/* Header & Legend */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <div>
          {title && <h3 className="font-semibold text-mist-100 text-sm">{title}</h3>}
          {subtitle && <p className="text-xs text-mist-500">{subtitle}</p>}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 text-xs">
          {series.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5 text-mist-400">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* SVG Container */}
      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible select-none"
          onMouseLeave={() => setHoverIndex(null)}
        >
          <defs>
            {series.map((s) => (
              <linearGradient key={s.gradientId} id={s.gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.35" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.0" />
              </linearGradient>
            ))}
          </defs>

          {/* Horizontal Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((pct, idx) => {
            const y = height - paddingY - pct * chartH;
            const labelVal = Math.round(pct * roundMax);
            return (
              <g key={idx}>
                <line
                  x1={paddingX}
                  y1={y}
                  x2={width - paddingX}
                  y2={y}
                  stroke="#27272a"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={paddingX - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#71717a"
                  fontFamily="sans-serif"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {/* Area & Line paths */}
          {series.map((s) => (
            <g key={s.key}>
              <path d={makeAreaPath(s.key)} fill={`url(#${s.gradientId})`} />
              <path
                d={makePath(s.key)}
                fill="none"
                stroke={s.color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          ))}

          {/* Hover guideline and dots */}
          {hoverIndex !== null && (
            <g>
              <line
                x1={getX(hoverIndex)}
                y1={paddingY}
                x2={getX(hoverIndex)}
                y2={height - paddingY}
                stroke="#a1a1aa"
                strokeDasharray="2 2"
                strokeWidth="1"
              />
              {series.map((s) => {
                const val = Number(data[hoverIndex][s.key]) || 0;
                return (
                  <circle
                    key={s.key}
                    cx={getX(hoverIndex)}
                    cy={getY(val)}
                    r="4.5"
                    fill={s.color}
                    stroke="#18181b"
                    strokeWidth="2"
                  />
                );
              })}
            </g>
          )}

          {/* Transparent interactive rects for hovering */}
          {data.map((_, idx) => {
            const sliceW = chartW / Math.max(1, data.length);
            return (
              <rect
                key={idx}
                x={getX(idx) - sliceW / 2}
                y={paddingY}
                width={sliceW}
                height={chartH}
                fill="transparent"
                onMouseEnter={() => setHoverIndex(idx)}
                className="cursor-crosshair"
              />
            );
          })}
        </svg>

        {/* Hover Tooltip Overlay */}
        {hoveredPoint && hoverIndex !== null && (
          <div
            className="absolute z-20 pointer-events-none rounded-lg border border-ink-700 bg-ink-950/95 p-2 text-xs shadow-xl backdrop-blur-md"
            style={{
              left: `${Math.min(85, Math.max(15, (getX(hoverIndex) / width) * 100))}%`,
              top: '15px',
              transform: 'translateX(-50%)',
            }}
          >
            <div className="font-semibold text-mist-200 border-b border-ink-800 pb-1 mb-1">
              {hoveredPoint[dateKey]}
            </div>
            <div className="space-y-1">
              {series.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className="text-mist-400">{s.label}:</span>
                  </div>
                  <span className="font-semibold text-mist-100 font-mono">
                    {Number(hoveredPoint[s.key] || 0).toLocaleString()} {unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Date Axis Labels */}
      <div className="flex justify-between text-[10px] text-mist-500 mt-1 px-4">
        <span>{data[0]?.[dateKey]}</span>
        {data.length > 2 && <span>{data[Math.floor(data.length / 2)]?.[dateKey]}</span>}
        <span>{data[data.length - 1]?.[dateKey]}</span>
      </div>
    </div>
  );
}

// =============================================================================
// 2. BAR METRIC CHART (Category or time breakdown)
// =============================================================================

export interface BarMetricItem {
  label: string;
  value: number;
  secondaryValue?: number;
  color?: string;
}

export function BarMetricChart({
  items = [],
  title,
  subtitle,
  unit = '',
  maxHeight = 160
}: {
  items: BarMetricItem[];
  title?: string;
  subtitle?: string;
  unit?: string;
  maxHeight?: number;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (items.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-ink-800 bg-ink-900/40 text-xs text-mist-500">
        No breakdown metrics available.
      </div>
    );
  }

  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
      {title && (
        <div className="mb-3">
          <h3 className="font-semibold text-mist-100 text-sm">{title}</h3>
          {subtitle && <p className="text-xs text-mist-500">{subtitle}</p>}
        </div>
      )}

      <div className="flex items-end gap-3 pt-4" style={{ height: `${maxHeight}px` }}>
        {items.map((item, idx) => {
          const heightPct = Math.max(6, (item.value / maxVal) * 100);
          const isHovered = hovered === idx;
          const bg = item.color || '#6366f1';

          return (
            <div
              key={idx}
              className="flex-1 flex flex-col items-center h-full justify-end relative group cursor-pointer"
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
            >
              {/* Tooltip */}
              {isHovered && (
                <div className="absolute -top-10 z-10 whitespace-nowrap rounded bg-ink-950 px-2 py-1 text-[11px] font-semibold text-mist-100 border border-ink-700 shadow-lg">
                  {item.value.toLocaleString()} {unit}
                </div>
              )}

              {/* Bar */}
              <div
                className="w-full rounded-t-md transition-all duration-300"
                style={{
                  height: `${heightPct}%`,
                  backgroundColor: bg,
                  opacity: isHovered ? 1 : 0.85,
                }}
              />

              {/* Label */}
              <span className="mt-2 text-[10px] text-mist-400 truncate max-w-[60px] text-center" title={item.label}>
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// =============================================================================
// 3. DONUT DISTRIBUTION CHART
// =============================================================================

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function DonutDistributionChart({
  slices = [],
  title,
  subtitle,
  centerLabel,
  centerValue
}: {
  slices: DonutSlice[];
  title?: string;
  subtitle?: string;
  centerLabel?: string;
  centerValue?: string | number;
}) {
  const [activeSlice, setActiveSlice] = useState<number | null>(null);

  const total = slices.reduce((acc, s) => acc + s.value, 0);

  if (total === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-ink-800 bg-ink-900/40 text-xs text-mist-500">
        No distribution data recorded.
      </div>
    );
  }

  // Calculate SVG stroke segments
  const size = 160;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let accumulatedOffset = 0;

  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
      {title && (
        <div className="mb-3">
          <h3 className="font-semibold text-mist-100 text-sm">{title}</h3>
          {subtitle && <p className="text-xs text-mist-500">{subtitle}</p>}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center justify-center gap-6 mt-2">
        {/* Circular Donut */}
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rotate-[-90deg]">
            {slices.map((slice, idx) => {
              const sliceRatio = slice.value / total;
              const dashLength = sliceRatio * circumference;
              const spaceLength = circumference - dashLength;
              const currentOffset = accumulatedOffset;
              accumulatedOffset += dashLength;

              return (
                <circle
                  key={idx}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="transparent"
                  stroke={slice.color}
                  strokeWidth={activeSlice === idx ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${dashLength} ${spaceLength}`}
                  strokeDashoffset={-currentOffset}
                  className="transition-all duration-300 cursor-pointer"
                  onMouseEnter={() => setActiveSlice(idx)}
                  onMouseLeave={() => setActiveSlice(null)}
                />
              );
            })}
          </svg>

          {/* Center text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="font-display text-lg font-bold text-mist-100">
              {centerValue ?? total.toLocaleString()}
            </span>
            <span className="text-[10px] text-mist-400">
              {centerLabel ?? 'Total'}
            </span>
          </div>
        </div>

        {/* Legend */}
        <div className="space-y-1.5 flex-1 min-w-[140px] text-xs">
          {slices.map((s, idx) => {
            const pct = Math.round((s.value / total) * 100);
            const isHovered = activeSlice === idx;

            return (
              <div
                key={idx}
                onMouseEnter={() => setActiveSlice(idx)}
                onMouseLeave={() => setActiveSlice(null)}
                className={cn(
                  'flex items-center justify-between p-1 rounded transition cursor-pointer',
                  isHovered ? 'bg-ink-800 text-mist-100' : 'text-mist-400 hover:text-mist-200'
                )}
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                  <span className="truncate">{s.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                  <span className="font-semibold text-mist-200">{s.value}</span>
                  <span className="text-mist-500">({pct}%)</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 4. RETENTION COHORT MATRIX HEATMAP
// =============================================================================

export interface CohortItem {
  cohort: string;
  userCount: number;
  day1: number | null;
  day7: number | null;
  day14: number | null;
  day30: number | null;
  day60: number | null;
  day90: number | null;
}

export function RetentionCohortMatrix({ cohorts = [] }: { cohorts: CohortItem[] }) {
  const getCellBg = (val: number | null) => {
    if (val === null) return 'bg-ink-950 text-mist-600';
    if (val >= 80) return 'bg-emerald-500/30 text-emerald-300 font-bold';
    if (val >= 60) return 'bg-emerald-500/20 text-emerald-400';
    if (val >= 40) return 'bg-brand-500/20 text-brand-300';
    if (val >= 20) return 'bg-amber-500/15 text-amber-300';
    return 'bg-rose-500/15 text-rose-300';
  };

  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4 overflow-x-auto">
      <div className="mb-3">
        <h3 className="font-semibold text-mist-100 text-sm">User Cohort Retention Heatmap</h3>
        <p className="text-xs text-mist-500">Percentage of registered identities returning to studio over longitudinal intervals.</p>
      </div>

      <table className="w-full min-w-[500px] border-collapse text-xs text-left">
        <thead>
          <tr className="border-b border-ink-800 text-[11px] text-mist-400">
            <th className="py-2 px-3 font-medium">Cohort</th>
            <th className="py-2 px-3 font-medium">Size</th>
            <th className="py-2 px-3 font-medium text-center">Day 1</th>
            <th className="py-2 px-3 font-medium text-center">Day 7</th>
            <th className="py-2 px-3 font-medium text-center">Day 14</th>
            <th className="py-2 px-3 font-medium text-center">Day 30</th>
            <th className="py-2 px-3 font-medium text-center">Day 60</th>
            <th className="py-2 px-3 font-medium text-center">Day 90</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-850">
          {cohorts.map((c, i) => (
            <tr key={i} className="hover:bg-ink-850/40 transition">
              <td className="py-2.5 px-3 font-medium text-mist-200">{c.cohort}</td>
              <td className="py-2.5 px-3 font-mono text-mist-400">{c.userCount} users</td>
              {[c.day1, c.day7, c.day14, c.day30, c.day60, c.day90].map((rate, rIdx) => (
                <td key={rIdx} className="p-1 text-center font-mono text-[11px]">
                  <span className={cn('inline-block w-full py-1 rounded text-center', getCellBg(rate))}>
                    {rate !== null ? `${rate}%` : '–'}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
