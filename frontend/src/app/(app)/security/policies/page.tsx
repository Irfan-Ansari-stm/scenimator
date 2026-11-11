'use client';

import React, { Suspense } from 'react';
import { PageLoader } from '@/components/ui';
import { SecurityPoliciesRules } from '@/components/security/SecurityPoliciesRules';

export default function SecurityPoliciesSubPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Security Policies & Rules</h1>
          <p className="text-xs text-mist-400">Configure continuous security policies, authentication standards, and session concurrency rules.</p>
        </div>
        <SecurityPoliciesRules />
      </div>
    </Suspense>
  );
}
