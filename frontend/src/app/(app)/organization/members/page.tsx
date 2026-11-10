'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function OrgMembersRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/organization?tab=members');
  }, [router]);

  return <PageLoader />;
}
