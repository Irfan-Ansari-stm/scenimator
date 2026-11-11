'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function AccountRootPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/account/profile');
  }, [router]);

  return <PageLoader />;
}
