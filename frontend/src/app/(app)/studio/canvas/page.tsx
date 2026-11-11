'use client';

import { Suspense } from 'react';
import { StudioWorkspaceLayout } from '@/components/studio/StudioWorkspaceLayout';
import { StudioCanvasView } from '@/components/studio/views/StudioCanvasView';
import { PageLoader } from '@/components/ui';

export default function StudioCanvasPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <StudioWorkspaceLayout activeModule="canvas">
        <StudioCanvasView />
      </StudioWorkspaceLayout>
    </Suspense>
  );
}
