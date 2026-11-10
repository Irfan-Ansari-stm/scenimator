import { Suspense } from 'react';
import { AppShell } from '@/components/AppShell';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ink-950" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
