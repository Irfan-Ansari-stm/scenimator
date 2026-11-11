'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function RiggingRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const q = searchParams.toString();
    router.replace(`/studio/character-rigging${q ? `?${q}` : ''}`);
  }, [router, searchParams]);

  return <PageLoader />;
}
