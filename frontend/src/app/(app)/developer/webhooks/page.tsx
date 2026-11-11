'use client';

import React, { Suspense } from 'react';
import { PageLoader } from '@/components/ui';
import { WebhooksManager } from '@/components/developer/WebhooksManager';

export default function WebhooksSubPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Webhooks & Dispatcher</h1>
          <p className="text-xs text-mist-400">Manage real-time event subscriptions, HMAC signatures, and delivery audit logs.</p>
        </div>
        <WebhooksManager />
      </div>
    </Suspense>
  );
}
