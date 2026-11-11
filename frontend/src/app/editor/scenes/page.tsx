'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function ScenesRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/studio/scene-camera');
  }, [router]);
  return <PageLoader />;
}
