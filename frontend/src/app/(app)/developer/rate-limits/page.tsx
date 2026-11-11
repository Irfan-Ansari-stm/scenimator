'use client';

import React, { Suspense } from 'react';
import { PageLoader } from '@/components/ui';
import { RateLimitsManager } from '@/components/developer/RateLimitsManager';

export default function RateLimitsSubPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Rate Limits & Quota Metering</h1>
          <p className="text-xs text-mist-400">Configure requests-per-minute throttle policies, burst limits, and traffic analytics.</p>
        </div>
        <RateLimitsManager />
      </div>
    </Suspense>
  );
}
