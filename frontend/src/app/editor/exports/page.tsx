'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function ExportsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/dashboard?studio=exports');
  }, [router]);
  return <PageLoader />;
}
