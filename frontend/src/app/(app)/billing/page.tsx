'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CreditCard, FileText, Activity, ShieldCheck, Award, Zap
} from 'lucide-react';
import { PageLoader } from '@/components/ui';
import { PlansAndPricing } from '@/components/billing/PlansAndPricing';
import { InvoicesAndReceipts } from '@/components/billing/InvoicesAndReceipts';
import { UsageAndQuotas } from '@/components/billing/UsageAndQuotas';
import { PaymentGateways } from '@/components/billing/PaymentGateways';
import { EnterpriseLicensing } from '@/components/billing/EnterpriseLicensing';
import { cn } from '@/lib/utils';

type BillingTab = 'plans' | 'invoices' | 'usage' | 'gateways' | 'licensing';

function BillingPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = (searchParams.get('tab') as BillingTab) || 'plans';
  const [activeTab, setActiveTab] = useState<BillingTab>(tabParam);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (tab: BillingTab) => {
    setActiveTab(tab);
    if (tab === 'plans') {
      router.push('/billing');
    } else {
      router.push(`/billing?tab=${tab}`);
    }
  };

  const tabs = [
    {
      id: 'plans' as BillingTab,
      label: 'Plans & Pricing Tiers',
      icon: CreditCard,
      description: 'Public and custom subscription tiers, annual discounts, and feature entitlements',
    },
    {
      id: 'invoices' as BillingTab,
      label: 'Invoices & Receipts',
      icon: FileText,
      description: 'Historical billing statements, itemized receipts, and refund transaction ledger',
    },
    {
      id: 'usage' as BillingTab,
      label: 'Usage & Quota Metering',
      icon: Activity,
      description: 'Live consumption telemetry across AI generative inference, GPU render minutes, and cloud storage',
    },
    {
      id: 'gateways' as BillingTab,
      label: 'Payment Gateways & Stripe',
      icon: Zap,
      description: 'Payment processor integrations, webhook ingress listeners, and sandbox testing',
    },
    {
      id: 'licensing' as BillingTab,
      label: 'Enterprise Licensing',
      icon: Award,
      description: 'Multi-seat master contracts, custom service SLAs, and dedicated account provisioning',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Subscription & Billing Management
            </h1>
            <span className="flex items-center gap-1 rounded bg-gradient-to-r from-emerald-500/20 to-brand-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 border border-emerald-500/30">
              <ShieldCheck className="h-3 w-3" />
              SaaS Billing Engine
            </span>
          </div>
          <p className="mt-1 text-sm text-mist-400">
            Enterprise subscription lifecycle, granular resource quota metering, itemized PDF invoicing, Stripe payment processing, and corporate multi-seat licenses.
          </p>
        </div>
      </div>

      {/* 2. SUBMENU TAB BAR */}
      <div className="flex overflow-x-auto border-b border-ink-800 scrollbar-none gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => handleTabChange(t.id)}
              className={cn(
                'flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition-all',
                isActive
                  ? 'border-brand-500 text-brand-300 bg-brand-500/5'
                  : 'border-transparent text-mist-400 hover:border-ink-700 hover:text-mist-200'
              )}
            >
              <Icon className={cn('h-4 w-4', isActive ? 'text-brand-400' : 'text-mist-500')} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. TAB CONTENT */}
      {activeTab === 'plans' && <PlansAndPricing />}
      {activeTab === 'invoices' && <InvoicesAndReceipts />}
      {activeTab === 'usage' && <UsageAndQuotas />}
      {activeTab === 'gateways' && <PaymentGateways />}
      {activeTab === 'licensing' && <EnterpriseLicensing />}
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <BillingPageContent />
    </Suspense>
  );
}
