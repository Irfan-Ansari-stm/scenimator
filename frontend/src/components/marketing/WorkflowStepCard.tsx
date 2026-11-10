import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface WorkflowStepCardProps {
  stepNumber: string;
  title: string;
  description: string;
  icon?: ReactNode;
  className?: string;
}

export function WorkflowStepCard({
  stepNumber,
  title,
  description,
  icon,
  className,
}: WorkflowStepCardProps) {
  return (
    <div className={cn('relative space-y-3 group', className)}>
      <div className="flex items-center justify-between">
        <span className="font-mono text-2xl font-extrabold text-brand-500 dark:text-brand-400 group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors">
          {stepNumber}
        </span>
        {icon && (
          <div className="text-mist-500 group-hover:text-brand-500 dark:group-hover:text-brand-400 transition-colors">
            {icon}
          </div>
        )}
      </div>

      <h3 className="font-display text-base font-semibold text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors">
        {title}
      </h3>

      <p className="text-xs text-mist-400 leading-relaxed">
        {description}
      </p>
    </div>
  );
}
