'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function OrgScimRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/organization?tab=scim');
  }, [router]);

  return <PageLoader />;
}
