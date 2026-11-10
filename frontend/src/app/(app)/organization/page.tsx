'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  Building2, Users, Network, ShieldCheck, Key, Lock, 
  Settings2, Webhook, Activity 
} from 'lucide-react';
import { PageHeader, Empty, PageLoader } from '@/components/ui';
import { useAuth, isAdminRole } from '@/lib/auth';
import { OrgCockpit } from '@/components/organization/OrgCockpit';
import { WorkspacesManager } from '@/components/organization/WorkspacesManager';
import { MembersManager } from '@/components/organization/MembersManager';
import { DepartmentsTeamsManager } from '@/components/organization/DepartmentsTeamsManager';
import { SsoManager } from '@/components/organization/SsoManager';
import { ScimManager } from '@/components/organization/ScimManager';
import { TenantIsolationCockpit } from '@/components/organization/TenantIsolationCockpit';
import { cn } from '@/lib/utils';

export type OrgTab = 
  | 'overview' 
  | 'workspaces' 
  | 'members' 
  | 'teams' 
  | 'sso' 
  | 'scim' 
  | 'isolation';

function OrganizationMasterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { orgId, role } = useAuth();
  const admin = isAdminRole(role());

  const [activeTab, setActiveTab] = useState<OrgTab>('workspaces');

  // Sync tab with URL search parameter
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      if (['overview', 'workspaces', 'members', 'teams', 'sso', 'scim', 'isolation'].includes(tabParam)) {
        setActiveTab(tabParam as OrgTab);
      } else if (tabParam === 'tenant-isolation') {
        setActiveTab('isolation');
      } else if (tabParam === 'general') {
        setActiveTab('workspaces');
      }
    }
  }, [searchParams]);

  const handleTabChange = (tab: OrgTab) => {
    setActiveTab(tab);
    router.push(`/organization?tab=${tab}`);
  };

  if (!orgId) {
    return <Empty title="No organization selected" body="Select or create an organization workspace to proceed." />;
  }

  const TABS = [
    { id: 'overview' as OrgTab, label: 'Cockpit & Pulse', icon: Activity },
    { id: 'workspaces' as OrgTab, label: 'Organizations & Workspaces', icon: Building2 },
    { id: 'members' as OrgTab, label: 'Workspace Members', icon: Users },
    { id: 'teams' as OrgTab, label: 'Departments & Teams', icon: Network },
    { id: 'sso' as OrgTab, label: 'SSO & SAML Authentication', icon: Lock },
    { id: 'scim' as OrgTab, label: 'SCIM User Provisioning', icon: Key },
    { id: 'isolation' as OrgTab, label: 'Multi-Tenant Isolation', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Enterprise Organization Management"
        sub="Manage multi-tenant workspaces, team rosters, SAML/OIDC single sign-on, SCIM 2.0 provisioning, and strict isolation policies."
      />

      {/* Navigation Pills Bar */}
      <div className="border-b border-ink-800 pb-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-ink-950/80 border border-ink-800/80 text-xs">
          {TABS.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleTabChange(t.id)}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-3.5 py-2 font-medium transition-all',
                  isActive
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Panels */}
      <div>
        {activeTab === 'overview' && <OrgCockpit orgId={orgId} />}
        {activeTab === 'workspaces' && <WorkspacesManager orgId={orgId} />}
        {activeTab === 'members' && <MembersManager orgId={orgId} />}
        {activeTab === 'teams' && <DepartmentsTeamsManager orgId={orgId} />}
        {activeTab === 'sso' && <SsoManager orgId={orgId} />}
        {activeTab === 'scim' && <ScimManager orgId={orgId} />}
        {activeTab === 'isolation' && <TenantIsolationCockpit orgId={orgId} admin={admin} />}
      </div>
    </div>
  );
}

export default function OrganizationPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <OrganizationMasterContent />
    </Suspense>
  );
}
