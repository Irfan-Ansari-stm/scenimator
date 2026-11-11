'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { ArrowLeft, Key } from 'lucide-react';
import { PageLoader } from '@/components/ui';
import { PermissionsRegistry } from '@/components/rbac/PermissionsRegistry';

export default function PermissionsSubroutePage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs text-mist-400">
          <Link href="/rbac" className="flex items-center gap-1 hover:text-mist-200 transition">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Role & Permission Management</span>
          </Link>
          <span>/</span>
          <span className="text-mist-200 font-medium">Permissions Registry</span>
        </div>
        <PermissionsRegistry />
      </div>
    </Suspense>
  );
}
