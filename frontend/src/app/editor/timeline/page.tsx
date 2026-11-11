'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function TimelineRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/dashboard?studio=timeline');
  }, [router]);
  return <PageLoader />;
}
