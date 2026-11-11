'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  ShieldCheck, Shield, Key, Grid, LayoutDashboard, Sparkles
} from 'lucide-react';
import { PageLoader } from '@/components/ui';
import { RolesCatalog } from '@/components/rbac/RolesCatalog';
import { PermissionsRegistry } from '@/components/rbac/PermissionsRegistry';
import { RbacPermissionMatrix } from '@/components/rbac/RbacPermissionMatrix';
import { DashboardAccessControl } from '@/components/rbac/DashboardAccessControl';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

type RbacTab = 'roles' | 'permissions' | 'matrix' | 'dashboard-access';

function RbacPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const tabParam = (searchParams.get('tab') as RbacTab) || 'roles';
  const [activeTab, setActiveTab] = useState<RbacTab>(tabParam);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (tab: RbacTab) => {
    setActiveTab(tab);
    if (tab === 'roles') {
      router.push('/rbac');
    } else {
      router.push(`/rbac?tab=${tab}`);
    }
  };

  const tabs = [
    { id: 'roles' as RbacTab, label: 'Roles Catalog', icon: Shield, description: 'Catalog & assign platform, org, and workspace roles' },
    { id: 'permissions' as RbacTab, label: 'Permissions Registry', icon: Key, description: 'Audit and register granular system privileges' },
    { id: 'matrix' as RbacTab, label: 'RBAC Permission Matrix', icon: Grid, description: 'Interactive 2D role-permission authorization grid' },
    { id: 'dashboard-access' as RbacTab, label: 'Dashboard Access Control', icon: LayoutDashboard, description: 'Role-based sidebar navigation and module visibility' },
  ];

  return (
    <div className="space-y-6">
      {/* 1. PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Role & Permission Management
            </h1>
            <span className="flex items-center gap-1 rounded bg-gradient-to-r from-brand-500/20 to-purple-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-300 border border-brand-500/30">
              <ShieldCheck className="h-3 w-3" />
              Enterprise RBAC
            </span>
          </div>
          <p className="mt-1 text-sm text-mist-400">
            Centralized Role-Based Access Control: configure role catalogs, audit fine-grained permissions, update the 2D permission matrix, and govern dashboard navigation access.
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
      {activeTab === 'roles' && <RolesCatalog />}
      {activeTab === 'permissions' && <PermissionsRegistry />}
      {activeTab === 'matrix' && <RbacPermissionMatrix />}
      {activeTab === 'dashboard-access' && <DashboardAccessControl />}
    </div>
  );
}

export default function RbacPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <RbacPageContent />
    </Suspense>
  );
}
