'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  HelpCircle, 
  Search, 
  Sparkles, 
  Film, 
  Layers, 
  Download, 
  CreditCard, 
  ChevronDown, 
  Mail, 
  ArrowRight,
  CheckCircle2,
  X
} from 'lucide-react';
import { PublicLayout } from '@/components/marketing/PublicLayout';
import { AppShell } from '@/components/AppShell';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

interface HelpCategory {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  faqs: { q: string; a: string }[];
}

const CATEGORIES: HelpCategory[] = [
  {
    id: 'getting-started',
    title: 'Getting Started & Workspaces',
    icon: Film,
    faqs: [
      {
        q: 'How do I start a new animation project?',
        a: 'Visit the Editor page (/editor) and click "Create Blank Project" or choose an aspect ratio preset (16:9, 9:16, 1:1, or 4:5). You can also choose from dozens of pre-rigged templates in the Template Library.'
      },
      {
        q: 'Can I invite collaborators to my workspace?',
        a: 'Yes. On Pro, Studio, and Enterprise plans, you can invite team members to your workspace from the Workspace panel. You can assign them Admin, Editor, or Viewer roles.'
      },
      {
        q: 'Where are my projects saved?',
        a: 'All project data, layers, character rigs, and keyframes are automatically synced to our secure PostgreSQL database with cloud persistence as you work.'
      }
    ]
  },
  {
    id: 'animation',
    title: 'Keyframes, Rigging & Curves',
    icon: Layers,
    faqs: [
      {
        q: 'How do I create an articulated character joint?',
        a: 'Select a layer on the canvas or in the Layers list, drag the rotation pivot point to the joint location (e.g. shoulder or elbow), and set the parent layer to the torso. Child layers will now move and rotate organically with the parent.'
      },
      {
        q: 'How do diamond keyframes work?',
        a: 'When you change a layer transform (Position, Rotation, Scale, Opacity) at any point along the timeline ruler, a diamond keyframe is placed. You can drag diamonds to adjust timing or click them to modify easing curves.'
      },
      {
        q: 'What easing presets are available?',
        a: 'AnimatePro supports Linear, Ease In, Ease Out, Ease In-Out, custom Cubic Bezier curves, and physical simulation presets like Spring Elastic and Bounce Damping.'
      }
    ]
  },
  {
    id: 'exporting',
    title: 'Video Exporting & Formats',
    icon: Download,
    faqs: [
      {
        q: 'Which video formats can I export?',
        a: 'You can export high-definition MP4 (H.264) for video sharing, WebM (VP9) with transparent alpha channels for web overlays, animated GIF for social loops, lossless PNG sequences, and vector SVG.'
      },
      {
        q: 'How do I export with a transparent background?',
        a: 'In the Export dialog, set your format to WebM and ensure "Transparent Background" is toggled on. The resulting file preserves full alpha channel transparency for web UI and video compositing.'
      },
      {
        q: 'What resolution limits apply to exports?',
        a: 'You can export up to 1080p on Starter, and up to 4K resolution on Pro and Studio plans.'
      }
    ]
  },
  {
    id: 'billing',
    title: 'Billing, Quotas & Plans',
    icon: CreditCard,
    faqs: [
      {
        q: 'How does the free Starter plan work?',
        a: 'Starter is free forever and includes full access to the studio editor, timeline keyframing, character rigging, 10 AI generations per month, and 30 export minutes per month.'
      },
      {
        q: 'How do I upgrade or cancel my plan?',
        a: 'Visit the Billing page (/billing) inside your account settings. You can upgrade to Pro or Studio with one click, or downgrade at any time.'
      },
      {
        q: 'Do I own the commercial rights to my exported videos?',
        a: 'Yes. You own 100% of all intellectual property, animations, artwork, and exported files you produce in AnimatePro.'
      }
    ]
  }
];

export default function HelpPage() {
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);
  const LayoutWrapper = isLoggedIn ? AppShell : PublicLayout;

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [openFaq, setOpenFaq] = useState<string | null>(null);

  // Filter categories and FAQs
  const filteredCategories = CATEGORIES.map((cat) => {
    if (activeCategory !== 'all' && cat.id !== activeCategory) {
      return null;
    }
    const filteredFaqs = cat.faqs.filter((f) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q);
    });

    return filteredFaqs.length > 0 ? { ...cat, faqs: filteredFaqs } : null;
  }).filter(Boolean) as HelpCategory[];

  return (
    <LayoutWrapper>
      {/* Hero Header */}
      <section className="relative overflow-hidden pt-16 pb-16 md:pt-24 md:pb-20 border-b border-ink-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(110,86,255,0.14),transparent)]" />
        <Container className="relative z-10 text-center">
          <span className="inline-block font-display text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-400 mb-3">
            Help Center & Support
          </span>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-3xl mx-auto">
            How Can We Help You Animate?
          </h1>
          <p className="mt-4 text-sm sm:text-base text-mist-300 max-w-xl mx-auto leading-relaxed">
            Search our knowledge base for answers regarding timeline tools, character rigging, video exports, and account management.
          </p>

          {/* Search Bar */}
          <div className="mt-8 max-w-md mx-auto relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search help topics (e.g. keyframes, export, transparency)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-ink-700 bg-ink-900/90 pl-10 pr-4 py-2.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 transition-colors shadow-inner"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-mist-500 hover:text-mist-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Quick Filter Buttons */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                activeCategory === 'all'
                  ? 'border border-brand-500 bg-brand-500/20 text-brand-600 dark:text-white'
                  : 'border border-ink-800 bg-ink-900/60 text-mist-400 hover:text-mist-100 hover:bg-ink-800'
              )}
            >
              All Topics
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                  activeCategory === cat.id
                    ? 'border border-brand-500 bg-brand-500/20 text-brand-600 dark:text-white'
                    : 'border border-ink-800 bg-ink-900/60 text-mist-400 hover:text-mist-100 hover:bg-ink-800'
                )}
              >
                {cat.title}
              </button>
            ))}
          </div>
        </Container>
      </section>

      {/* FAQs List */}
      <section className="py-16 md:py-20">
        <Container size="narrow">
          <div className="space-y-12">
            {filteredCategories.length === 0 ? (
              <div className="rounded-2xl border border-ink-800 bg-ink-900/40 p-12 text-center max-w-md mx-auto space-y-3">
                <HelpCircle className="h-8 w-8 text-mist-500 mx-auto" />
                <h3 className="font-display text-base font-bold text-mist-100">No Matching Questions</h3>
                <p className="text-xs text-mist-400">
                  Try searching with different terms or check our documentation.
                </p>
                <button
                  type="button"
                  onClick={() => { setSearch(''); setActiveCategory('all'); }}
                  className="btn-ghost !px-4 !py-2 text-xs"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredCategories.map((cat) => {
                const Icon = cat.icon;
                return (
                  <div key={cat.id} className="space-y-4">
                    <div className="flex items-center gap-2.5 pb-2 border-b border-ink-800">
                      <div className="rounded-lg bg-brand-500/15 p-2 text-brand-400">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h2 className="font-display text-lg font-bold text-mist-100">
                        {cat.title}
                      </h2>
                    </div>

                    <div className="space-y-2.5">
                      {cat.faqs.map((faq) => {
                        const isOpen = openFaq === faq.q;
                        return (
                          <div
                            key={faq.q}
                            className="rounded-xl border border-ink-800 bg-ink-900/60 overflow-hidden transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => setOpenFaq(isOpen ? null : faq.q)}
                              className="w-full flex items-center justify-between p-4 sm:p-5 text-left text-xs sm:text-sm font-semibold text-mist-100 hover:text-brand-500 dark:hover:text-brand-300 transition-colors"
                            >
                              <span>{faq.q}</span>
                              <ChevronDown className={cn('h-4 w-4 text-mist-400 shrink-0 ml-3 transition-transform duration-200', isOpen && 'rotate-180')} />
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
                  </div>
                );
              })
            )}
          </div>
        </Container>
      </section>

      {/* Still Need Help Banner */}
      <section className="py-16 border-t border-ink-800 bg-ink-900/40">
        <Container size="narrow" className="text-center space-y-4">
          <Mail className="h-8 w-8 text-brand-400 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-mist-100">Still Have Questions?</h2>
          <p className="text-xs sm:text-sm text-mist-400 max-w-md mx-auto">
            Our animation engineers and support team are ready to help you with technical setups, workspace inquiries, or bug reports.
          </p>
          <div className="pt-2">
            <Link
              href="/contact"
              className="btn-primary !px-6 !py-2.5 text-xs font-semibold inline-flex items-center gap-2"
            >
              <span>Contact Support Team</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Container>
      </section>
    </LayoutWrapper>
  );
}

