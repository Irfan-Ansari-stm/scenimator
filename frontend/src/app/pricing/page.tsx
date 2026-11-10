'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Check, 
  HelpCircle, 
  Sparkles, 
  ArrowRight, 
  ShieldCheck, 
  Minus,
  ChevronDown,
  Zap,
  Film
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { PublicLayout } from '@/components/marketing/PublicLayout';
import { AppShell } from '@/components/AppShell';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { PageLoader } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { money, limitLabel, cn } from '@/lib/utils';

const COMPARISON_ROWS = [
  { feature: 'Monthly AI Generations', starter: '10', pro: '200', studio: '500', enterprise: 'Custom Unlimited' },
  { feature: 'Monthly Export Minutes', starter: '30 mins', pro: 'Unlimited', studio: 'Unlimited', enterprise: 'Unlimited' },
  { feature: 'Cloud Storage Capacity', starter: '500 MB', pro: '5 GB', studio: '25 GB', enterprise: 'Custom Unlimited' },
  { feature: 'Workspace Team Seats', starter: '1 seat', pro: '5 seats', studio: '20 seats', enterprise: 'Unlimited' },
  { feature: 'Sub-pixel Keyframe Timeline', starter: true, pro: true, studio: true, enterprise: true },
  { feature: 'Character Joint Armatures & Rigging', starter: true, pro: true, studio: true, enterprise: true },
  { feature: 'Custom Cubic Bezier Easing Curves', starter: true, pro: true, studio: true, enterprise: true },
  { feature: 'SVG Canvas Effects (Bloom, Blur, Shadows)', starter: true, pro: true, studio: true, enterprise: true },
  { feature: 'Multi-Format Export (MP4, WebM, GIF, PNG)', starter: true, pro: true, studio: true, enterprise: true },
  { feature: 'Commercial License & Full Copyright', starter: true, pro: true, studio: true, enterprise: true },
  { feature: 'Priority Background Render Queue', starter: false, pro: true, studio: true, enterprise: true },
  { feature: 'Team Role-Based Access Control (RBAC)', starter: false, pro: true, studio: true, enterprise: true },
  { feature: 'Single Sign-On (SAML SSO) & SCIM API', starter: false, pro: false, studio: false, enterprise: true },
  { feature: 'Dedicated Account Manager & 99.9% SLA', starter: false, pro: false, studio: false, enterprise: true },
];

const FAQS = [
  {
    q: 'Can I switch or upgrade my plan at any time?',
    a: 'Yes. You can upgrade, downgrade, or cancel your subscription at any time from your Billing settings. Upgrades take effect immediately with prorated billing, and downgrades apply at the end of your current monthly cycle.'
  },
  {
    q: 'What happens if I exceed my monthly AI generation quota?',
    a: 'If you exhaust your monthly AI generation quota, all standard timeline tools, joint rigging, bezier easing, and manual animation continue to function without restriction. You can either wait for your monthly cycle to reset or upgrade your plan to unlock more generations.'
  },
  {
    q: 'Do I own full commercial rights to my exported animations?',
    a: 'Absolutely. You retain 100% intellectual property ownership of all artwork, scenes, rigged characters, and exported video files you create using AnimatePro across all plans, including the free Starter tier.'
  },
  {
    q: 'Which video formats can I export from the editor?',
    a: 'AnimatePro supports H.264 MP4 video, VP9 WebM with transparent alpha channels, looped animated GIFs, lossless PNG image sequences, and clean SVG code.'
  },
  {
    q: 'How does team workspace collaboration work?',
    a: 'With Pro and Studio plans, you can invite team members to your workspace using their email addresses. Each member can be assigned roles (Admin, Editor, or Viewer) with secure PostgreSQL row-level security protecting each workspace\'s projects.'
  }
];

export default function PricingPage() {
  const { data: plans, isLoading, error } = useQuery({ 
    queryKey: ['plans'], 
    queryFn: api.billing.plans 
  });
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);

  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const LayoutWrapper = isLoggedIn ? AppShell : PublicLayout;

  return (
    <LayoutWrapper>
      {/* Hero Header */}
      <section className="relative overflow-hidden pt-20 pb-16 md:pt-28 md:pb-24 border-b border-ink-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_0%,rgba(110,86,255,0.16),transparent)]" />
        <Container className="relative z-10 text-center">
          <span className="inline-block font-display text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-400 mb-3">
            Simple, Transparent Pricing
          </span>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-3xl mx-auto">
            Pricing that Scales with Your Creative Output
          </h1>
          <p className="mt-5 text-base sm:text-lg text-mist-300 max-w-2xl mx-auto leading-relaxed">
            Start free forever on the Starter plan. Upgrade when you need increased AI prompt generation, higher team seats, or dedicated cloud rendering power.
          </p>
        </Container>
      </section>

      {/* Plan Cards */}
      <section className="py-16 md:py-24">
        <Container>
          {isLoading ? (
            <div className="py-16">
              <PageLoader />
            </div>
          ) : error ? (
            <div className="p-8 text-center text-bad bg-bad/10 rounded-2xl max-w-md mx-auto text-xs border border-bad/30">
              {(error as Error).message}
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4 items-stretch">
              {plans?.map((p) => {
                const isPro = p.key === 'pro';
                return (
                  <div
                    key={p.id}
                    className={cn(
                      'rounded-2xl border p-6 flex flex-col justify-between transition-all duration-200 relative',
                      isPro
                        ? 'border-brand-500 bg-ink-900 shadow-2xl shadow-brand-500/10 ring-1 ring-brand-500/50'
                        : 'border-ink-800 bg-ink-900/60 hover:border-ink-700'
                    )}
                  >
                    {isPro && (
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-brand-500 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-md">
                        Most Popular
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-xl font-bold text-mist-100">{p.display_name}</h2>
                        {p.key === 'starter' && (
                          <span className="rounded bg-ok/15 text-ok px-2 py-0.5 text-xs font-semibold">
                            Free Forever
                          </span>
                        )}
                      </div>

                      <div className="mt-4 flex items-baseline">
                        <span className="font-display text-3xl sm:text-4xl font-extrabold text-mist-100">
                          {money(p.monthly_price_cents, p.currency)}
                        </span>
                        {Boolean(p.monthly_price_cents) && (
                          <span className="text-xs text-mist-500 font-normal ml-1"> / month</span>
                        )}
                      </div>

                      <ul className="my-6 space-y-2.5 text-xs text-mist-300">
                        {[
                          `${limitLabel(p.ai_generation_limit)} AI generations / month`,
                          `${limitLabel(p.export_minutes_limit)} export minutes / month`,
                          `${p.storage_limit_mb == null ? 'Unlimited' : p.storage_limit_mb >= 1024 ? p.storage_limit_mb / 1024 + ' GB' : p.storage_limit_mb + ' MB'} cloud storage`,
                          p.seat_limit == null ? 'Unlimited workspace seats' : `${p.seat_limit} workspace seat${p.seat_limit > 1 ? 's' : ''}`,
                          '60 FPS vector canvas editor',
                          'Hierarchical joint rigging',
                          'Cubic bezier easing curves'
                        ].map((feature) => (
                          <li key={feature} className="flex items-start gap-2.5">
                            <Check className="h-4 w-4 shrink-0 text-ok mt-0.5" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-4 border-t border-ink-800">
                      {p.key === 'enterprise' ? (
                        <Link href="/contact" className="btn-ghost w-full justify-center !py-2.5 text-xs font-semibold">
                          Contact Sales
                        </Link>
                      ) : isLoggedIn ? (
                        <Link href="/billing" className="btn-primary w-full justify-center !py-2.5 text-xs font-semibold">
                          Manage Subscription
                        </Link>
                      ) : (
                        <Link
                          href="/signup"
                          className={cn(
                            'w-full justify-center !py-2.5 text-xs font-semibold flex items-center gap-1.5',
                            isPro ? 'btn-primary' : 'btn-ghost border border-ink-700'
                          )}
                        >
                          <span>Get Started with {p.display_name}</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Container>
      </section>

      {/* Feature Comparison Matrix */}
      <section className="py-20 border-t border-ink-800 bg-ink-900/30">
        <Container>
          <SectionHeading
            eyebrow="Detailed Comparison"
            title="Compare Plan Specifications"
            subtitle="Explore exact capabilities and limits across each tier."
          />

          <div className="mt-12 overflow-x-auto rounded-2xl border border-ink-800 bg-ink-950">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-ink-800 bg-ink-900/70 text-mist-400">
                  <th className="py-4 px-6 font-semibold uppercase tracking-wider text-[11px]">Feature</th>
                  <th className="py-4 px-4 font-semibold text-center text-mist-100">Starter</th>
                  <th className="py-4 px-4 font-semibold text-center text-brand-500 dark:text-brand-300">Pro</th>
                  <th className="py-4 px-4 font-semibold text-center text-mist-100">Studio</th>
                  <th className="py-4 px-4 font-semibold text-center text-amber-500 dark:text-amber-300">Enterprise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-ink-900/40 transition-colors">
                    <td className="py-3.5 px-6 font-medium text-mist-100">{row.feature}</td>
                    {(['starter', 'pro', 'studio', 'enterprise'] as const).map((col) => {
                      const val = row[col];
                      return (
                        <td key={col} className="py-3.5 px-4 text-center">
                          {typeof val === 'boolean' ? (
                            val ? (
                              <Check className="h-4 w-4 text-ok mx-auto" />
                            ) : (
                              <Minus className="h-4 w-4 text-ink-600 mx-auto" />
                            )
                          ) : (
                            <span className="font-mono text-mist-300">{val}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Container>
      </section>

      {/* Billing & Pricing FAQ Accordion */}
      <section className="py-20 border-t border-ink-800">
        <Container size="narrow">
          <SectionHeading
            eyebrow="Common Inquiries"
            title="Frequently Asked Questions"
            subtitle="Everything you need to know about plans, billing, quotas, and licensing."
          />

          <div className="mt-12 space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-xl border border-ink-800 bg-ink-900/60 overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between p-4 sm:p-5 text-left text-sm font-semibold text-mist-100 hover:text-brand-500 dark:hover:text-brand-300 transition-colors"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown className={cn('h-4 w-4 text-mist-400 transition-transform duration-200', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-xs text-mist-400 leading-relaxed border-t border-ink-800/50 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      {/* Ready to Build CTA */}
      <section className="py-20 border-t border-ink-800 bg-ink-900/50">
        <Container className="text-center">
          <h2 className="font-display text-3xl font-extrabold text-mist-100">
            Start Animating for Free Today
          </h2>
          <p className="mt-3 text-xs sm:text-sm text-mist-400 max-w-md mx-auto">
            Create an account in 10 seconds. No credit card required. Upgrade whenever your studio demands it.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href={isLoggedIn ? '/editor' : '/signup'} className="btn-primary !px-6 !py-2.5 text-xs font-semibold">
              {isLoggedIn ? 'Launch Studio' : 'Get Started Free'}
            </Link>
            <Link href="/contact" className="btn-ghost !px-6 !py-2.5 text-xs font-semibold border border-ink-700">
              Talk to Enterprise Sales
            </Link>
          </div>
        </Container>
      </section>
    </LayoutWrapper>
  );
}
