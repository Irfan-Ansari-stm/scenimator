'use client';

import React, { Suspense } from 'react';
import { PageLoader } from '@/components/ui';
import { OpenApiDocsManager } from '@/components/developer/OpenApiDocsManager';

export default function DocsSubPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">OpenAPI Documentation & Reference</h1>
          <p className="text-xs text-mist-400">Interactive REST API explorer, schema reference, and SDK code examples.</p>
        </div>
        <OpenApiDocsManager />
      </div>
    </Suspense>
  );
}
