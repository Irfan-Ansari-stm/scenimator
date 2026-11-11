'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function UserSessionsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/users?tab=sessions');
  }, [router]);
  return <PageLoader />;
}
