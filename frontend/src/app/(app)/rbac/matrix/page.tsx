'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { ArrowLeft, Grid } from 'lucide-react';
import { PageLoader } from '@/components/ui';
import { RbacPermissionMatrix } from '@/components/rbac/RbacPermissionMatrix';

export default function MatrixSubroutePage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs text-mist-400">
          <Link href="/rbac" className="flex items-center gap-1 hover:text-mist-200 transition">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Role & Permission Management</span>
          </Link>
          <span>/</span>
          <span className="text-mist-200 font-medium">RBAC Permission Matrix</span>
        </div>
        <RbacPermissionMatrix />
      </div>
    </Suspense>
  );
}
