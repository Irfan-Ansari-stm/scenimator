'use client';

import React, { Suspense } from 'react';
import { PageLoader } from '@/components/ui';
import { SecurityAuditTrail } from '@/components/security/SecurityAuditTrail';

export default function SecurityAuditTrailSubPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Security Audit Trail</h1>
          <p className="text-xs text-mist-400">Continuous tamper-evident activity monitoring, event logs, and administrative audit streaming.</p>
        </div>
        <SecurityAuditTrail />
      </div>
    </Suspense>
  );
}
