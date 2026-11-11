'use client';

import React, { Suspense } from 'react';
import { PageLoader } from '@/components/ui';
import { DataResidencyGdpr } from '@/components/security/DataResidencyGdpr';

export default function DataResidencySubPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Data Residency & GDPR Governance</h1>
          <p className="text-xs text-mist-400">Sovereign cloud storage placement, GDPR Article 15-20 data subject requests, and automated retention lifecycle.</p>
        </div>
        <DataResidencyGdpr />
      </div>
    </Suspense>
  );
}
