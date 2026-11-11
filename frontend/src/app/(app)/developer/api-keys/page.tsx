'use client';

import React, { Suspense } from 'react';
import { PageLoader } from '@/components/ui';
import { ApiKeysManager } from '@/components/developer/ApiKeysManager';

export default function ApiKeysSubPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">API Keys & Credentials</h1>
          <p className="text-xs text-mist-400">Generate, rotate, and manage cryptographically secure developer API credentials.</p>
        </div>
        <ApiKeysManager />
      </div>
    </Suspense>
  );
}
