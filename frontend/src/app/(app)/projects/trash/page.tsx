'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function ProjectsTrashRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/projects?tab=trash');
  }, [router]);

  return <PageLoader />;
}
