import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface FeatureCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  tag?: string;
  className?: string;
  iconTone?: 'brand' | 'key' | 'ok';
}

export function FeatureCard({
  icon,
  title,
  description,
  tag,
  className,
  iconTone = 'brand',
}: FeatureCardProps) {
  const toneClasses = {
    brand: 'bg-brand-500/15 text-brand-500 dark:text-brand-300 border-brand-500/30',
    key: 'bg-key-500/15 text-key-500 dark:text-key-400 border-key-500/30',
    ok: 'bg-ok/15 text-ok border-ok/30',
  };

  return (
    <div
      className={cn(
        'panel p-6 space-y-4 hover:border-brand-500/50 hover:bg-ink-850/80 transition-all duration-200 group',
        className
      )}
    >
      <div className="flex items-center justify-between">
        <div
          className={cn(
            'h-11 w-11 rounded-xl flex items-center justify-center border transition-transform duration-200 group-hover:scale-105',
            toneClasses[iconTone]
          )}
        >
          {icon}
        </div>
        {tag && (
          <span className="rounded-full bg-ink-800 px-2.5 py-0.5 text-[10px] font-mono text-mist-400 border border-ink-700">
            {tag}
          </span>
        )}
      </div>

      <h3 className="font-display text-lg font-semibold text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors">
        {title}
      </h3>

      <p className="text-xs text-mist-400 leading-relaxed">
        {description}
      </p>
    </div>
  );
}
