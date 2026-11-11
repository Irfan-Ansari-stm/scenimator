'use client';

import { Suspense } from 'react';
import { StudioWorkspaceLayout } from '@/components/studio/StudioWorkspaceLayout';
import { StudioTimelineView } from '@/components/studio/views/StudioTimelineView';
import { PageLoader } from '@/components/ui';

export default function StudioTimelinePage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <StudioWorkspaceLayout activeModule="timeline">
        <StudioTimelineView />
      </StudioWorkspaceLayout>
    </Suspense>
  );
}
