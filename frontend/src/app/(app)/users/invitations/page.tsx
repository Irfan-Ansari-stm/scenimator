'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageLoader } from '@/components/ui';

export default function UserInvitationsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/users?tab=invitations');
  }, [router]);
  return <PageLoader />;
}
