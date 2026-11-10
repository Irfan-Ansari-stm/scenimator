'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function ProjectsArchivedRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/projects?filter=archived');
  }, [router]);

  return <PageLoader />;
}
