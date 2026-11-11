'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ShieldAlert, ShieldCheck, Laptop, Lock, Globe, Shield
} from 'lucide-react';
import { PageLoader } from '@/components/ui';
import { SecurityAuditTrail } from '@/components/security/SecurityAuditTrail';
import { ActiveSessionsMfa } from '@/components/security/ActiveSessionsMfa';
import { SecurityPoliciesRules } from '@/components/security/SecurityPoliciesRules';
import { DataResidencyGdpr } from '@/components/security/DataResidencyGdpr';
import { cn } from '@/lib/utils';

type SecurityTab = 'audit-trail' | 'sessions' | 'policies' | 'data-residency';

function SecurityPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = (searchParams.get('tab') as SecurityTab) || 'audit-trail';
  const [activeTab, setActiveTab] = useState<SecurityTab>(tabParam);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (tab: SecurityTab) => {
    setActiveTab(tab);
    if (tab === 'audit-trail') {
      router.push('/security');
    } else {
      router.push(`/security?tab=${tab}`);
    }
  };

  const tabs = [
    {
      id: 'audit-trail' as SecurityTab,
      label: 'Security Audit Trail',
      icon: ShieldAlert,
      description: 'Append-only activity monitoring, authentication outcomes, and tamper-evident event streaming',
    },
    {
      id: 'sessions' as SecurityTab,
      label: 'Active Sessions & MFA',
      icon: Laptop,
      description: 'Active browser sessions, device metadata, RFC 6238 TOTP enrollment, and emergency recovery codes',
    },
    {
      id: 'policies' as SecurityTab,
      label: 'Security Policies & Rules',
      icon: Lock,
      description: 'Centralized security enforcement rulesets, password standards, concurrency limits, and violation interception',
    },
    {
      id: 'data-residency' as SecurityTab,
      label: 'Data Residency & GDPR',
      icon: Globe,
      description: 'Sovereign regional cloud placement, GDPR Right to Erasure/Access workflows, and retention schedules',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Security & Compliance
            </h1>
            <span className="flex items-center gap-1 rounded bg-gradient-to-r from-brand-500/20 to-sky-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-300 border border-brand-500/30">
              <ShieldCheck className="h-3 w-3" />
              Enterprise SecOps
            </span>
          </div>
          <p className="mt-1 text-sm text-mist-400">
            Real-time security telemetry, session invalidation, hardware/software MFA, configurable security policies, and GDPR data sovereignty.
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
      {activeTab === 'audit-trail' && <SecurityAuditTrail />}
      {activeTab === 'sessions' && <ActiveSessionsMfa />}
      {activeTab === 'policies' && <SecurityPoliciesRules />}
      {activeTab === 'data-residency' && <DataResidencyGdpr />}
    </div>
  );
}

export default function SecurityPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SecurityPageContent />
    </Suspense>
  );
}
