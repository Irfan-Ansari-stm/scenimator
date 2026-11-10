'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Film, 
  Sparkles, 
  LayoutTemplate, 
  CreditCard, 
  ShieldCheck, 
  Layers, 
  Terminal,
  Activity
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { LegalModal } from '@/components/LegalModal';

export function SiteFooter() {
  const [legalType, setLegalType] = useState<'privacy' | 'terms' | null>(null);

  return (
    <footer className="border-t border-ink-800 bg-ink-950 text-mist-300">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-5 lg:gap-12">
          {/* Brand Column (spans 2 cols on desktop) */}
          <div className="col-span-2 space-y-4">
            <Logo href="/" size={28} />
            <p className="max-w-sm text-xs leading-relaxed text-mist-400">
              AnimatePro is a modern browser-based 2D animation studio. Create scenes, rig character hierarchies, dial in easing curves, animate with prompts, and export channel-ready video with millisecond keyframe accuracy.
            </p>
            <div className="flex items-center gap-2 pt-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ok/30 bg-ok/10 px-2.5 py-1 text-[11px] font-medium text-ok">
                <span className="h-1.5 w-1.5 rounded-full bg-ok animate-pulse" />
                <span>All systems operational</span>
              </span>
            </div>
          </div>

          {/* Product Column */}
          <div className="space-y-3">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-mist-100">
              Product
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/product" className="hover:text-mist-100 transition-colors">
                  Product Overview
                </Link>
              </li>
              <li>
                <Link href="/features" className="hover:text-mist-100 transition-colors flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-brand-400" />
                  <span>Core Features</span>
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="hover:text-mist-100 transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link href="/templates" className="hover:text-mist-100 transition-colors flex items-center gap-1.5">
                  <LayoutTemplate className="h-3.5 w-3.5 text-brand-400" />
                  <span>Template Library</span>
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-mist-100 transition-colors flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-brand-400" />
                  <span>Plans & Pricing</span>
                </Link>
              </li>
              <li>
                <Link href="/editor" className="hover:text-mist-100 transition-colors flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5 text-brand-400" />
                  <span>Studio Editor</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Workflow & Resources Column */}
          <div className="space-y-3">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-mist-100">
              Resources & Help
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/docs" className="hover:text-mist-100 transition-colors">
                  Documentation
                </Link>
              </li>
              <li>
                <Link href="/docs#shortcuts" className="hover:text-mist-100 transition-colors">
                  Keyboard Shortcuts
                </Link>
              </li>
              <li>
                <Link href="/help" className="hover:text-mist-100 transition-colors">
                  Help Center & FAQ
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-mist-100 transition-colors">
                  Contact Studio
                </Link>
              </li>
              <li>
                <Link href="/docs#api" className="hover:text-mist-100 transition-colors">
                  API & Webhooks
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & Account Column */}
          <div className="space-y-3">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-mist-100">
              Security & Legal
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => setLegalType('privacy')}
                  className="hover:text-mist-100 transition-colors text-left"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setLegalType('terms')}
                  className="hover:text-mist-100 transition-colors text-left"
                >
                  Terms of Service
                </button>
              </li>
              <li>
                <Link href="/settings" className="hover:text-mist-100 transition-colors">
                  Account Settings
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-mist-100 transition-colors">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-mist-100 transition-colors">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-ink-800/80 pt-8 text-xs text-mist-500">
          <p>
            &copy; {new Date().getFullYear()} AnimatePro. All rights reserved. 2D Animation Studio Platform.
          </p>
          <div className="flex items-center gap-4 text-mist-400">
            <span>Next.js 14 &middot; PostgreSQL 15+ &middot; Canvas Web API</span>
          </div>
        </div>
      </div>

      {/* Legal Dialog Modal */}
      <LegalModal type={legalType} onClose={() => setLegalType(null)} />
    </footer>
  );
}

