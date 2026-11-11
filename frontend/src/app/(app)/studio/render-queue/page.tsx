'use client';

import { Suspense } from 'react';
import { StudioWorkspaceLayout } from '@/components/studio/StudioWorkspaceLayout';
import { StudioRenderQueueView } from '@/components/studio/views/StudioRenderQueueView';
import { PageLoader } from '@/components/ui';

export default function StudioRenderQueuePage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <StudioWorkspaceLayout activeModule="render-queue">
        <StudioRenderQueueView />
      </StudioWorkspaceLayout>
    </Suspense>
  );
}
