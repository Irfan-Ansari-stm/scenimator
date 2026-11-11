'use client';

import { Suspense } from 'react';
import { StudioWorkspaceLayout } from '@/components/studio/StudioWorkspaceLayout';
import { StudioRiggingView } from '@/components/studio/views/StudioRiggingView';
import { PageLoader } from '@/components/ui';

export default function StudioRiggingPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <StudioWorkspaceLayout activeModule="character-rigging">
        <StudioRiggingView />
      </StudioWorkspaceLayout>
    </Suspense>
  );
}
