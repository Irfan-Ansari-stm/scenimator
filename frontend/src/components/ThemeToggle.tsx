'use client';

import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

export function ThemeToggle({ className, showLabel = false }: ThemeToggleProps) {
  const { theme, toggleTheme, isMounted } = useTheme();

  // If not mounted yet (SSR), render a placeholder with identical geometry to prevent layout shift
  if (!isMounted) {
    return (
      <button
        type="button"
        className={cn(
          'relative inline-flex items-center justify-center rounded-lg p-2 text-mist-500 transition-colors hover:bg-ink-800 hover:text-mist-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
          className
        )}
        aria-label="Toggle theme"
        disabled
      >
        <div className="h-4 w-4" />
        {showLabel && <span className="ml-2 text-xs font-medium">Theme</span>}
      </button>
    );
  }

  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        'group relative inline-flex items-center justify-center rounded-lg p-2 text-mist-400 transition-all duration-200 hover:bg-ink-800 hover:text-mist-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 active:scale-95',
        className
      )}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={isDark}
    >
      <div className="relative flex h-4 w-4 items-center justify-center">
        {/* Sun icon representing Light Mode */}
        <Sun
          className={cn(
            'h-4 w-4 transition-all duration-300 transform',
            isDark
              ? 'scale-0 rotate-90 opacity-0 pointer-events-none absolute'
              : 'scale-100 rotate-0 opacity-100 text-amber-500'
          )}
          aria-hidden="true"
        />
        {/* Moon icon representing Dark Mode */}
        <Moon
          className={cn(
            'h-4 w-4 transition-all duration-300 transform',
            isDark
              ? 'scale-100 rotate-0 opacity-100 text-brand-300'
              : 'scale-0 -rotate-90 opacity-0 pointer-events-none absolute'
          )}
          aria-hidden="true"
        />
      </div>
      {showLabel && (
        <span className="ml-2 text-xs font-medium">
          {isDark ? 'Dark Mode' : 'Light Mode'}
        </span>
      )}
    </button>
  );
}
