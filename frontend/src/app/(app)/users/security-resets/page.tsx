'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function UserSecurityResetsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/users?tab=security-resets');
  }, [router]);
  return <PageLoader />;
}
