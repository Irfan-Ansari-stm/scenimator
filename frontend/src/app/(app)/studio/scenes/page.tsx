'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function ScenesRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const q = searchParams.toString();
    router.replace(`/studio/scene-camera${q ? `?${q}` : ''}`);
  }, [router, searchParams]);

  return <PageLoader />;
}
