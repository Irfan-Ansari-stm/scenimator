'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function ProjectsVersionsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/projects?tab=versions');
  }, [router]);

  return <PageLoader />;
}
