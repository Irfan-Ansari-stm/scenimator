'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Key, Webhook, FileCode, Gauge, Terminal
} from 'lucide-react';
import { PageLoader } from '@/components/ui';
import { ApiKeysManager } from '@/components/developer/ApiKeysManager';
import { WebhooksManager } from '@/components/developer/WebhooksManager';
import { OpenApiDocsManager } from '@/components/developer/OpenApiDocsManager';
import { RateLimitsManager } from '@/components/developer/RateLimitsManager';
import { cn } from '@/lib/utils';

type DeveloperTab = 'api-keys' | 'webhooks' | 'docs' | 'rate-limits';

function DeveloperPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = (searchParams.get('tab') as DeveloperTab) || 'api-keys';
  // Support legacy tab alias 'keys' -> 'api-keys'
  const normalizedTab: DeveloperTab = tabParam === ('keys' as any) ? 'api-keys' : tabParam;
  const [activeTab, setActiveTab] = useState<DeveloperTab>(normalizedTab);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam === ('keys' as any) ? 'api-keys' : tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (tab: DeveloperTab) => {
    setActiveTab(tab);
    if (tab === 'api-keys') {
      router.push('/developer');
    } else {
      router.push(`/developer?tab=${tab}`);
    }
  };

  const tabs = [
    {
      id: 'api-keys' as DeveloperTab,
      label: 'API Keys & Credentials',
      icon: Key,
      description: 'Generate, rotate, and revoke cryptographically secure API credentials with granular permission scopes',
    },
    {
      id: 'webhooks' as DeveloperTab,
      label: 'Webhooks & Dispatcher',
      icon: Webhook,
      description: 'Event-driven real-time dispatching with HMAC-SHA256 signatures, retry backoff, and delivery logs',
    },
    {
      id: 'docs' as DeveloperTab,
      label: 'OpenAPI Documentation',
      icon: FileCode,
      description: 'Interactive API reference catalog, schema explorer, and in-dashboard request sandbox',
    },
    {
      id: 'rate-limits' as DeveloperTab,
      label: 'Rate Limits & Quotas',
      icon: Gauge,
      description: 'Requests-per-minute throttle ceilings, monthly consumption quotas, and traffic telemetry',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              API & Developer Platform
            </h1>
            <p className="text-xs text-mist-400">
              Enterprise developer infrastructure: API keys, webhook dispatcher, OpenAPI documentation, and rate-limit governance.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="border-b border-ink-800">
        <nav className="flex space-x-1 sm:space-x-3 overflow-x-auto pb-px" aria-label="Developer Modules">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={cn(
                  'group flex items-center gap-2 whitespace-nowrap border-b-2 py-3 px-3 sm:px-4 text-xs font-semibold transition',
                  isActive
                    ? 'border-brand-500 text-brand-300 bg-brand-500/5'
                    : 'border-transparent text-mist-400 hover:border-ink-700 hover:text-mist-200'
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 transition',
                    isActive ? 'text-brand-400' : 'text-mist-500 group-hover:text-mist-300'
                  )}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Content Component */}
      <div className="pt-2">
        {activeTab === 'api-keys' && <ApiKeysManager />}
        {activeTab === 'webhooks' && <WebhooksManager />}
        {activeTab === 'docs' && <OpenApiDocsManager />}
        {activeTab === 'rate-limits' && <RateLimitsManager />}
      </div>
    </div>
  );
}

export default function DeveloperPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <DeveloperPageContent />
    </Suspense>
  );
}
