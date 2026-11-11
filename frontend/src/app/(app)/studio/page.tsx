'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function StudioIndexPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/studio/canvas');
  }, [router]);

  return <PageLoader />;
}
