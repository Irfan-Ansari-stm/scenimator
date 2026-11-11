'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function UserSuspendedRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/users?tab=suspended');
  }, [router]);
  return <PageLoader />;
}
