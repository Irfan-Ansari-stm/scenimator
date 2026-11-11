'use client';

import React from 'react';
import { PaymentGateways } from '@/components/billing/PaymentGateways';
import { Zap, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export default function BillingPaymentGatewaysPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Payment Gateways & Stripe
            </h1>
            <span className="flex items-center gap-1 rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300 border border-indigo-500/30">
              <ShieldCheck className="h-3 w-3" />
              PCI-DSS Secure
            </span>
          </div>
          <p className="mt-1 text-sm text-mist-400">
            Payment gateway configuration, webhook signature verification, and sandbox testing.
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

      <PaymentGateways />
    </div>
  );
}
