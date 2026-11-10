'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  Menu, 
  X, 
  ChevronDown, 
  Sparkles, 
  LayoutTemplate, 
  Film, 
  CreditCard, 
  Layers, 
  ArrowRight,
  LayoutDashboard,
  RotateCw,
  Sliders,
  Wand2,
  SlidersHorizontal,
  FileCode,
  ShieldCheck,
  Settings,
  HelpCircle,
  Command
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { HeaderProfile } from '@/components/HeaderProfile';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

interface DropdownItem {
  title: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tag?: string;
}

const PRODUCT_ITEMS: DropdownItem[] = [
  {
    title: 'Product Overview',
    description: 'Explore the complete browser-based 2D vector animation engine.',
    href: '/product',
    icon: Film,
    tag: 'Overview',
  },
  {
    title: 'Visual Keyframe Timeline',
    description: 'Place diamonds with millisecond accuracy and scrub playback.',
    href: '/features#timeline',
    icon: Sliders,
    tag: 'Core',
  },
  {
    title: 'Joint-Rigged Characters',
    description: 'Parent-child articulation hierarchies with rotational pivots.',
    href: '/features#rigging',
    icon: Layers,
  },
  {
    title: 'Physics Easing Curves',
    description: 'Custom cubic bezier, spring, and elastic interpolation curves.',
    href: '/features#physics',
    icon: RotateCw,
  },
  {
    title: 'Keyframeable Effects',
    description: 'Animate neon glow, blur, shadow, and color grading on timeline tracks.',
    href: '/features#effects',
    icon: Sparkles,
  },
  {
    title: 'AI Animate Pipeline',
    description: 'Transform natural language prompts into editable keyframes.',
    href: '/features#ai',
    icon: Wand2,
    tag: 'Generative',
  },
  {
    title: 'Studio Editor',
    description: 'Launch directly into the working 60 FPS vector animation studio.',
    href: '/editor',
    icon: Film,
    tag: 'Studio',
  },
];

const RESOURCE_ITEMS: DropdownItem[] = [
  {
    title: 'Documentation',
    description: 'Comprehensive guides, architecture, and developer API references.',
    href: '/docs',
    icon: FileCode,
  },
  {
    title: 'Keyboard Shortcuts',
    description: 'Quick reference for hotkeys, frame stepping, and timeline navigation.',
    href: '/docs#shortcuts',
    icon: Command,
  },
  {
    title: 'Help Center & FAQ',
    description: 'Common questions, troubleshooting, and video format guides.',
    href: '/help',
    icon: HelpCircle,
  },
  {
    title: 'Template Library',
    description: 'Pre-rigged walk cycles, title cards, and explainer transitions.',
    href: '/templates',
    icon: LayoutTemplate,
  },
  {
    title: 'Contact & Support',
    description: 'Enterprise inquiries, bug reports, and direct studio assistance.',
    href: '/contact',
    icon: ShieldCheck,
  },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Desktop Dropdown State
  const [openDropdown, setOpenDropdown] = useState<'product' | 'resources' | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const isLoggedIn = Boolean(ready && user);

  // Monitor scroll for shadow & background tint
  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 20);
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close menus on outside click or Escape key
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setMobileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <header
      ref={navRef}
      className={cn(
        'sticky top-0 z-40 w-full transition-all duration-200 border-b',
        scrolled
          ? 'border-ink-800 bg-ink-950/92 shadow-xl backdrop-blur-md'
          : 'border-transparent bg-ink-950/75 backdrop-blur-sm'
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Branding */}
        <div className="flex items-center gap-8">
          <Logo href={isLoggedIn ? '/dashboard' : '/'} size={28} />

          {/* Desktop Center Navigation */}
          <nav className="hidden md:flex items-center gap-1 text-sm font-medium" aria-label="Main Navigation">
            {/* 1. Product Mega-Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown(openDropdown === 'product' ? null : 'product')}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors',
                  openDropdown === 'product'
                    ? 'text-mist-100 bg-ink-800'
                    : 'text-mist-300 hover:text-mist-100 hover:bg-ink-800/50'
                )}
                aria-expanded={openDropdown === 'product'}
                aria-haspopup="menu"
              >
                <span>Product</span>
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-150', openDropdown === 'product' && 'rotate-180')} />
              </button>

              {openDropdown === 'product' && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-2 w-[520px] rounded-2xl border border-ink-700 bg-ink-900/98 p-3 shadow-2xl backdrop-blur-xl animate-in fade-in-50 zoom-in-95 grid grid-cols-2 gap-2"
                >
                  {PRODUCT_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.title}
                        href={item.href}
                        onClick={() => setOpenDropdown(null)}
                        role="menuitem"
                        className="flex items-start gap-3 rounded-xl p-2.5 hover:bg-ink-800/80 transition-colors group"
                      >
                        <div className="rounded-lg bg-ink-800 p-2 text-brand-400 group-hover:bg-brand-500/20 group-hover:text-brand-300 transition-colors shrink-0">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-xs text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors truncate">
                              {item.title}
                            </span>
                            {item.tag && (
                              <span className="rounded bg-brand-500/20 px-1 py-0.2 text-[9px] font-mono text-brand-300">
                                {item.tag}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-mist-400 leading-tight mt-0.5 line-clamp-2">
                            {item.description}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Direct Links */}
            <Link
              href="/features"
              className={cn(
                'rounded-lg px-3 py-1.5 transition-colors',
                pathname === '/features'
                  ? 'text-mist-100 bg-ink-800'
                  : 'text-mist-300 hover:text-mist-100 hover:bg-ink-800/50'
              )}
            >
              Features
            </Link>

            <Link
              href="/how-it-works"
              className={cn(
                'rounded-lg px-3 py-1.5 transition-colors',
                pathname === '/how-it-works'
                  ? 'text-mist-100 bg-ink-800'
                  : 'text-mist-300 hover:text-mist-100 hover:bg-ink-800/50'
              )}
            >
              How It Works
            </Link>

            <Link
              href="/templates"
              className={cn(
                'rounded-lg px-3 py-1.5 transition-colors',
                pathname === '/templates'
                  ? 'text-mist-100 bg-ink-800'
                  : 'text-mist-300 hover:text-mist-100 hover:bg-ink-800/50'
              )}
            >
              Templates
            </Link>

            <Link
              href="/pricing"
              className={cn(
                'rounded-lg px-3 py-1.5 transition-colors',
                pathname === '/pricing'
                  ? 'text-mist-100 bg-ink-800'
                  : 'text-mist-300 hover:text-mist-100 hover:bg-ink-800/50'
              )}
            >
              Pricing
            </Link>

            {/* 3. Resources Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown(openDropdown === 'resources' ? null : 'resources')}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors',
                  openDropdown === 'resources'
                    ? 'text-mist-100 bg-ink-800'
                    : 'text-mist-300 hover:text-mist-100 hover:bg-ink-800/50'
                )}
                aria-expanded={openDropdown === 'resources'}
                aria-haspopup="menu"
              >
                <span>Resources</span>
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-150', openDropdown === 'resources' && 'rotate-180')} />
              </button>

              {openDropdown === 'resources' && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-2 w-72 rounded-2xl border border-ink-700 bg-ink-900/98 p-2 shadow-2xl backdrop-blur-xl animate-in fade-in-50 zoom-in-95 space-y-1"
                >
                  {RESOURCE_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.title}
                        href={item.href}
                        onClick={() => setOpenDropdown(null)}
                        role="menuitem"
                        className="flex items-start gap-3 rounded-xl p-2 hover:bg-ink-800/80 transition-colors group"
                      >
                        <div className="rounded-lg bg-ink-800 p-2 text-brand-400 group-hover:bg-brand-500/20 group-hover:text-brand-300 transition-colors shrink-0">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="font-semibold text-xs text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors block truncate">
                            {item.title}
                          </span>
                          <p className="text-[11px] text-mist-400 leading-tight mt-0.5">
                            {item.description}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>
        </div>

        {/* Right: Authentication-Aware Controls */}
        <div className="hidden md:flex items-center gap-3">
          <ThemeToggle />
          {isLoggedIn ? (
            <HeaderProfile />
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                href="/login"
                className="text-xs font-semibold text-mist-300 hover:text-mist-100 px-3 py-1.5 rounded-lg transition-colors hover:bg-ink-800/60"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="btn-primary !px-4 !py-1.5 text-xs font-semibold shadow-md shadow-brand-500/20 flex items-center gap-1.5"
              >
                <span>Start Free</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Hamburger Toggle */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle />
          {isLoggedIn && <HeaderProfile />}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="rounded-lg p-2 text-mist-300 hover:bg-ink-800 hover:text-mist-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileOpen && (
        <div className="md:hidden border-b border-ink-800 bg-ink-950/98 backdrop-blur-xl animate-in slide-in-from-top-4 duration-200 max-h-[85vh] overflow-y-auto">
          <div className="px-4 pt-3 pb-6 space-y-4">
            <nav className="space-y-1" aria-label="Mobile Navigation">
              <Link
                href="/editor"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-brand-600 dark:text-brand-300 bg-brand-500/15 border border-brand-500/30"
              >
                <Film className="h-4 w-4 text-brand-300" />
                <span>Launch Studio Editor</span>
              </Link>

              <Link
                href="/product"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-mist-200 hover:bg-ink-800"
              >
                <Film className="h-4 w-4 text-brand-400" />
                <span>Product Overview</span>
              </Link>

              <Link
                href="/features"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-mist-200 hover:bg-ink-800"
              >
                <Sliders className="h-4 w-4 text-brand-400" />
                <span>Features Overview</span>
              </Link>

              <Link
                href="/how-it-works"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-mist-200 hover:bg-ink-800"
              >
                <Sparkles className="h-4 w-4 text-brand-400" />
                <span>How It Works</span>
              </Link>

              <Link
                href="/templates"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-mist-200 hover:bg-ink-800"
              >
                <LayoutTemplate className="h-4 w-4 text-brand-400" />
                <span>Templates</span>
              </Link>

              <Link
                href="/pricing"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-mist-200 hover:bg-ink-800"
              >
                <CreditCard className="h-4 w-4 text-brand-400" />
                <span>Plans & Pricing</span>
              </Link>

              <Link
                href="/docs"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-mist-200 hover:bg-ink-800"
              >
                <FileCode className="h-4 w-4 text-brand-400" />
                <span>Documentation</span>
              </Link>

              <Link
                href="/help"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-mist-200 hover:bg-ink-800"
              >
                <HelpCircle className="h-4 w-4 text-brand-400" />
                <span>Help Center & FAQ</span>
              </Link>

              <Link
                href="/contact"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-mist-200 hover:bg-ink-800"
              >
                <ShieldCheck className="h-4 w-4 text-brand-400" />
                <span>Contact Studio</span>
              </Link>
            </nav>

            <div className="pt-3 border-t border-ink-800 space-y-2">
              {isLoggedIn ? (
                <>
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="btn-ghost w-full justify-center !py-2.5 text-sm font-semibold"
                  >
                    Go to Dashboard
                  </Link>
                  <Link
                    href="/editor"
                    onClick={() => setMobileOpen(false)}
                    className="btn-primary w-full justify-center !py-2.5 text-sm font-semibold"
                  >
                    Open Studio Editor
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="btn-ghost w-full justify-center !py-2.5 text-sm font-semibold"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="btn-primary w-full justify-center !py-2.5 text-sm font-semibold"
                  >
                    Start Creating Free
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
