'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  Users, Key, Mail, ShieldAlert, Clock, UserCheck, Shield, Sparkles, RefreshCw
} from 'lucide-react';
import { PageLoader } from '@/components/ui';
import { UserDirectory } from '@/components/users/UserDirectory';
import { ActiveSessions } from '@/components/users/ActiveSessions';
import { InvitationsManager } from '@/components/users/InvitationsManager';
import { SuspendedAccounts } from '@/components/users/SuspendedAccounts';
import { SecurityResetsManager } from '@/components/users/SecurityResetsManager';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

type UserTab = 'directory' | 'sessions' | 'invitations' | 'suspended' | 'security-resets';

function UsersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const tabParam = (searchParams.get('tab') as UserTab) || 'directory';
  const [activeTab, setActiveTab] = useState<UserTab>(tabParam);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (tab: UserTab) => {
    setActiveTab(tab);
    if (tab === 'directory') {
      router.push('/users');
    } else {
      router.push(`/users?tab=${tab}`);
    }
  };

  const tabs = [
    { id: 'directory' as UserTab, label: 'All Users Directory', icon: Users, badge: null },
    { id: 'sessions' as UserTab, label: 'Active User Sessions', icon: Clock, badge: null },
    { id: 'invitations' as UserTab, label: 'Invitations & Onboarding', icon: Mail, badge: null },
    { id: 'suspended' as UserTab, label: 'Suspended Accounts', icon: ShieldAlert, badge: null },
    { id: 'security-resets' as UserTab, label: 'Password & Security Resets', icon: Key, badge: null },
  ];

  return (
    <div className="space-y-6">
      {/* 1. PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              User Management
            </h1>
            <span className="flex items-center gap-1 rounded bg-gradient-to-r from-brand-500/20 to-purple-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-300 border border-brand-500/30">
              <Shield className="h-3 w-3" />
              Identity & Access
            </span>
          </div>
          <p className="mt-1 text-sm text-mist-400">
            Centralized identity administration: manage registered users, monitor active devices, issue invitations, handle suspensions, and reset security credentials.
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
      {activeTab === 'directory' && <UserDirectory />}
      {activeTab === 'sessions' && <ActiveSessions />}
      {activeTab === 'invitations' && <InvitationsManager />}
      {activeTab === 'suspended' && <SuspendedAccounts />}
      {activeTab === 'security-resets' && <SecurityResetsManager />}
    </div>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <UsersPageContent />
    </Suspense>
  );
}
