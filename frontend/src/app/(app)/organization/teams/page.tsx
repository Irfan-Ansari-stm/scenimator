'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function OrgTeamsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/organization?tab=teams');
  }, [router]);

  return <PageLoader />;
}
