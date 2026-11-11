'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  ShieldAlert, ShieldCheck, FileWarning, Terminal, 
  Scale, AlertTriangle, Sparkles, Filter
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface TabItem {
  id: string;
  label: string;
  href: string;
  icon: any;
  badge?: number | string;
}

export function ModerationHeader({
  title,
  description,
  badgeText,
  actions,
}: {
  title?: string;
  description?: string;
  badgeText?: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();

  const tabs: TabItem[] = [
    {
      id: 'queue',
      label: 'Moderation Queue',
      href: '/moderation/queue',
      icon: ShieldAlert,
    },
    {
      id: 'assets',
      label: 'Flagged Assets & Templates',
      href: '/moderation/flagged-assets',
      icon: FileWarning,
    },
    {
      id: 'prompts',
      label: 'Prompt Safety Violations',
      href: '/moderation/prompt-safety',
      icon: Terminal,
    },
    {
      id: 'dmca',
      label: 'DMCA & Takedown Notices',
      href: '/moderation/dmca',
      icon: Scale,
    },
  ];

  return (
    <div className="space-y-6 mb-8 border-b border-ink-800 pb-5">
      {/* Top Banner & Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-400 border border-amber-500/20">
              <ShieldAlert className="h-3.5 w-3.5" />
              {badgeText || 'Enterprise Trust & Safety'}
            </span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-mist-100 sm:text-3xl">
            {title || 'Content Moderation & Safety'}
          </h1>
          <p className="mt-1 text-sm text-mist-400 max-w-2xl">
            {description || 'Enterprise content governance, real-time AI prompt guardrails, asset quarantine, and copyright dispute enforcement.'}
          </p>
        </div>

        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>

      {/* Navigation Submenu Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-800/60 pb-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = pathname === tab.href || pathname.startsWith(tab.href + '/');

          return (
            <Link
              key={tab.id}
              href={tab.href}
              className={cn(
                'group flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all',
                isActive
                  ? 'bg-brand-500/15 text-brand-300 border border-brand-500/30 shadow-sm'
                  : 'text-mist-400 hover:bg-ink-800 hover:text-mist-100 border border-transparent'
              )}
            >
              <Icon className={cn('h-4 w-4 transition-colors', isActive ? 'text-brand-300' : 'text-mist-400 group-hover:text-mist-200')} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={cn(
                    'ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                    isActive ? 'bg-brand-500/30 text-brand-200' : 'bg-ink-800 text-mist-400'
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
