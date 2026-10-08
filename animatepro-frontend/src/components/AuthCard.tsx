import type { ReactNode } from 'react';
import { Logo } from './Logo';
export function AuthCard({ title, sub, children, footer }: { title: string; sub?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <section className="flex flex-col justify-center px-6 py-12 sm:px-14">
        <div className="mx-auto w-full max-w-sm">
          <Logo />
          <h1 className="mt-10 font-display text-3xl font-bold tracking-tight">{title}</h1>
          {sub && <p className="mt-2 text-sm text-mist-500">{sub}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-sm text-mist-500">{footer}</div>}
        </div>
      </section>
      <aside className="relative hidden overflow-hidden bg-ink-900 lg:block" aria-hidden>
        <svg viewBox="0 0 600 600" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs><pattern id="g" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#252A3B" strokeWidth="1" /></pattern></defs>
          <rect width="600" height="600" fill="url(#g)" />
          <path d="M60 470 C 160 470, 160 140, 300 140 S 440 420, 540 300" stroke="#6E56FF" strokeWidth="3" fill="none" strokeDasharray="2 10" strokeLinecap="round" />
          {[[60, 470], [300, 140], [540, 300]].map(([x, y], i) => <rect key={i} x={x - 9} y={y - 9} width="18" height="18" rx="3" transform={`rotate(45 ${x} ${y})`} fill="#FFB020" />)}
          <circle r="22" fill="#8B78FF"><animateMotion dur="5s" repeatCount="indefinite" path="M60 470 C 160 470, 160 140, 300 140 S 440 420, 540 300" /></circle>
        </svg>
        <p className="absolute bottom-10 left-10 max-w-xs font-display text-2xl font-semibold leading-snug">Set two keyframes. Let the in-between frames take care of themselves.</p>
      </aside>
    </main>
  );
}
