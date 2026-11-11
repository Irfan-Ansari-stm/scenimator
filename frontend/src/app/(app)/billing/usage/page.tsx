'use client';

import React from 'react';
import { UsageAndQuotas } from '@/components/billing/UsageAndQuotas';
import { Activity, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export default function BillingUsagePage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Usage & Quota Metering
            </h1>
            <span className="flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300 border border-amber-500/30">
              <ShieldCheck className="h-3 w-3" />
              Live Telemetry
            </span>
          </div>
          <p className="mt-1 text-sm text-mist-400">
            Real-time consumption meters across AI generation credits, cloud render minutes, and asset storage.
          </p>
        </div>
        <div>
          <Link
            href="/billing"
            className="text-xs text-brand-400 hover:text-brand-300 transition underline underline-offset-4"
          >
            ← Back to Billing Overview
          </Link>
        </div>
      </div>

      <UsageAndQuotas />
    </div>
  );
}
