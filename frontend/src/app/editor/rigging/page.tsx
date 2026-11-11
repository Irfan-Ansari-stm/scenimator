'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function RiggingRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/studio/character-rigging');
  }, [router]);
  return <PageLoader />;
}
