'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function ProjectsTemplatesRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/projects?tab=templates');
  }, [router]);

  return <PageLoader />;
}
