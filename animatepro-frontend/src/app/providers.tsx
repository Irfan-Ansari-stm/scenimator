'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { useAuth } from '@/lib/auth';

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: false, refetchOnWindowFocus: false } } }));
  const bootstrap = useAuth((s) => s.bootstrap);
  useEffect(() => { bootstrap(); }, [bootstrap]);
  return (
    <QueryClientProvider client={qc}>
      {children}
      <Toaster theme="dark" position="bottom-right" toastOptions={{ style: { background: '#1B1F2D', border: '1px solid #2F3549', color: '#EEF0F8' } }} />
    </QueryClientProvider>
  );
}
