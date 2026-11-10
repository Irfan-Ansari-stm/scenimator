'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { useAuth } from '@/lib/auth';
import { ThemeProvider, useTheme } from '@/lib/theme';

function ThemeAwareToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      toastOptions={{
        className: 'border border-ink-600 bg-ink-900 text-mist-100 shadow-xl',
      }}
    />
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15_000, retry: false, refetchOnWindowFocus: false },
        },
      })
  );
  const bootstrap = useAuth((s) => s.bootstrap);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  return (
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        {children}
        <ThemeAwareToaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
