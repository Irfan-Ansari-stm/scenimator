'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function OrgTenantIsolationRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/organization?tab=isolation');
  }, [router]);

  return <PageLoader />;
}
