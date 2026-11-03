'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, GripHorizontal, GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ResizeHandleProps {
  id?: string;
  direction: 'horizontal' | 'vertical';
  currentSize: number;
  minSize: number;
  maxSize: number;
  defaultSize: number;
  onResize: (newSize: number) => void;
  onReset?: () => void;
  onToggleCollapse?: () => void;
  isCollapsed?: boolean;
  reverse?: boolean; // When true, dragging right/down decreases size (e.g. for right-side properties panel)
  label?: string;
  className?: string;
  showCollapseButton?: boolean;
}

export function ResizeHandle({
  id,
  direction,
  currentSize,
  minSize,
  maxSize,
  defaultSize,
  onResize,
  onReset,
  onToggleCollapse,
  isCollapsed = false,
  reverse = false,
  label,
  className,
  showCollapseButton = false,
}: ResizeHandleProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const startPosRef = useRef(0);
  const startSizeRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);

  const isHorizontal = direction === 'horizontal';

  // Handle pointer down (mouse or touch)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only primary button
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const target = e.currentTarget;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    startPosRef.current = isHorizontal ? e.clientX : e.clientY;
    startSizeRef.current = currentSize;
    setIsDragging(true);

    // Apply global drag styles to prevent text selection and maintain cursor
    document.body.style.userSelect = 'none';
    document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
  };

  // Handle pointer move during drag
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.preventDefault();

    const currentPos = isHorizontal ? e.clientX : e.clientY;
    const delta = currentPos - startPosRef.current;
    const effectiveDelta = reverse ? -delta : delta;

    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
    }

    rafIdRef.current = requestAnimationFrame(() => {
      const calculated = Math.round(startSizeRef.current + effectiveDelta);
      const clamped = Math.max(minSize, Math.min(maxSize, calculated));
      onResize(clamped);
    });
  };

  // Handle pointer up / end
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    setIsDragging(false);
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
  };

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, []);

  // Double click resets to default size
  const handleDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onReset) {
      onReset();
    } else {
      onResize(defaultSize);
    }
  };

  // Keyboard accessibility
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 40 : 10;
    let handled = false;

    if (isHorizontal) {
      if (e.key === 'ArrowLeft') {
        const delta = reverse ? step : -step;
        onResize(Math.max(minSize, Math.min(maxSize, currentSize + delta)));
        handled = true;
      } else if (e.key === 'ArrowRight') {
        const delta = reverse ? -step : step;
        onResize(Math.max(minSize, Math.min(maxSize, currentSize + delta)));
        handled = true;
      }
    } else {
      if (e.key === 'ArrowUp') {
        const delta = reverse ? -step : step; // for bottom timeline, up increases height
        onResize(Math.max(minSize, Math.min(maxSize, currentSize + delta)));
        handled = true;
      } else if (e.key === 'ArrowDown') {
        const delta = reverse ? step : -step; // for bottom timeline, down decreases height
        onResize(Math.max(minSize, Math.min(maxSize, currentSize + delta)));
        handled = true;
      }
    }

    if (e.key === 'Home') {
      onResize(minSize);
      handled = true;
    } else if (e.key === 'End') {
      onResize(maxSize);
      handled = true;
    } else if (e.key === 'Enter') {
      if (onReset) onReset();
      else onResize(defaultSize);
      handled = true;
    }

    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const ariaLabel = label || `${isHorizontal ? 'Column' : 'Row'} Resizer`;

  return (
    <div
      id={id}
      role="separator"
      tabIndex={0}
      aria-orientation={direction}
      aria-valuenow={currentSize}
      aria-valuemin={minSize}
      aria-valuemax={maxSize}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      title={`${ariaLabel}: ${currentSize}px (Double-click to reset)`}
      className={cn(
        'group relative shrink-0 transition-colors select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-brand-400',
        isHorizontal
          ? 'w-[9px] -mx-[4px] cursor-col-resize h-full z-30 flex items-center justify-center'
          : 'h-[9px] -my-[4px] cursor-row-resize w-full z-30 flex items-center justify-center',
        className
      )}
    >
      {/* Visual divider line */}
      <div
        className={cn(
          'transition-all duration-150 rounded-full',
          isHorizontal ? 'w-[2px] h-full' : 'h-[2px] w-full',
          isDragging
            ? 'bg-brand-400 shadow-[0_0_10px_rgba(110,86,255,0.85)] scale-110'
            : isHovered
            ? 'bg-brand-400/80 shadow-[0_0_6px_rgba(110,86,255,0.4)]'
            : 'bg-ink-700/80 group-hover:bg-brand-500/60'
        )}
      />

      {/* Grip Indicator Dots */}
      <div
        className={cn(
          'pointer-events-none absolute flex items-center justify-center rounded-full bg-ink-900 border border-ink-700 transition-opacity duration-150',
          isHorizontal ? 'h-6 w-3 py-0.5' : 'h-3 w-6 px-0.5',
          isDragging || isHovered ? 'opacity-100 border-brand-400' : 'opacity-0 group-hover:opacity-75'
        )}
      >
        {isHorizontal ? (
          <div className="flex flex-col gap-[2px]">
            <span className="h-[2px] w-[2px] rounded-full bg-mist-300" />
            <span className="h-[2px] w-[2px] rounded-full bg-mist-300" />
            <span className="h-[2px] w-[2px] rounded-full bg-mist-300" />
          </div>
        ) : (
          <div className="flex flex-row gap-[2px]">
            <span className="h-[2px] w-[2px] rounded-full bg-mist-300" />
            <span className="h-[2px] w-[2px] rounded-full bg-mist-300" />
            <span className="h-[2px] w-[2px] rounded-full bg-mist-300" />
          </div>
        )}
      </div>

      {/* Optional Collapse/Expand toggle button */}
      {showCollapseButton && onToggleCollapse && (
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse();
          }}
          className={cn(
            'absolute z-40 flex h-4 w-4 items-center justify-center rounded-full bg-ink-800 border border-ink-600 text-mist-300 shadow hover:bg-brand-500 hover:text-white transition-opacity',
            isHorizontal ? '-right-2' : '-top-2',
            isHovered ? 'opacity-100' : 'opacity-0'
          )}
          title={isCollapsed ? 'Expand panel' : 'Collapse panel'}
        >
          {isHorizontal ? (
            isCollapsed ? <ChevronRight className="h-2.5 w-2.5" /> : <ChevronLeft className="h-2.5 w-2.5" />
          ) : (
            isCollapsed ? <ChevronUp className="h-2.5 w-2.5" /> : <ChevronDown className="h-2.5 w-2.5" />
          )}
        </button>
      )}
    </div>
  );
}

