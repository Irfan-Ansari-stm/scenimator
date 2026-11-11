'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function CanvasRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/dashboard?studio=canvas');
  }, [router]);
  return <PageLoader />;
}
