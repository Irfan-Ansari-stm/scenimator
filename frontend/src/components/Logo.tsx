import Link from 'next/link';
export function Logo({ href = '/', size = 28 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#6E56FF" />
        <path d="M8 22 L14 10 L18 18 L21 13 L24 22" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <rect x="12" y="8" width="4.6" height="4.6" rx="1" transform="rotate(45 14.3 10.3)" fill="#FFB020" />
      </svg>
      AnimatePro
    </Link>
  );
}
