'use client';

import { Suspense } from 'react';
import { StudioWorkspaceLayout } from '@/components/studio/StudioWorkspaceLayout';
import { StudioAudioView } from '@/components/studio/views/StudioAudioView';
import { PageLoader } from '@/components/ui';

export default function StudioAudioPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <StudioWorkspaceLayout activeModule="audio">
        <StudioAudioView />
      </StudioWorkspaceLayout>
    </Suspense>
  );
}
