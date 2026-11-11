'use client';

import React, { Suspense } from 'react';
import { PageLoader } from '@/components/ui';
import { ActiveSessionsMfa } from '@/components/security/ActiveSessionsMfa';

export default function SecuritySessionsSubPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Active Sessions & MFA Management</h1>
          <p className="text-xs text-mist-400">Manage authenticated browser sessions, enforce hardware/software MFA, and terminate suspicious identities.</p>
        </div>
        <ActiveSessionsMfa />
      </div>
    </Suspense>
  );
}
