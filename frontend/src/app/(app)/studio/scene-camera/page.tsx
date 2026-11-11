'use client';

import { Suspense } from 'react';
import { StudioWorkspaceLayout } from '@/components/studio/StudioWorkspaceLayout';
import { StudioSceneCameraView } from '@/components/studio/views/StudioSceneCameraView';
import { PageLoader } from '@/components/ui';

export default function StudioSceneCameraPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <StudioWorkspaceLayout activeModule="scene-camera">
        <StudioSceneCameraView />
      </StudioWorkspaceLayout>
    </Suspense>
  );
}
