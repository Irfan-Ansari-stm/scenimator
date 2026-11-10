'use client';

import Link from 'next/link';
import { 
  PlusCircle, 
  Layers, 
  Sliders, 
  Play, 
  Download, 
  ArrowRight, 
  CheckCircle2, 
  Command, 
  Film, 
  Sparkles,
  HelpCircle,
  RotateCw
} from 'lucide-react';
import { PublicLayout } from '@/components/marketing/PublicLayout';
import { AppShell } from '@/components/AppShell';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { useAuth } from '@/lib/auth';

const STEPS = [
  {
    number: '01',
    title: 'Initialize Project & Define Your Canvas',
    subtitle: 'Select your target aspect ratio and production frame rate in seconds.',
    description: 'Start from a blank canvas or jumpstart your workflow with a pre-rigged template. Select standard widescreen (16:9 for YouTube), vertical reel (9:16 for TikTok / Shorts), square (1:1 for Instagram), or portrait (4:5). Configure your scene frame rate to 24 FPS for cinematic warmth or 60 FPS for ultra-crisp motion graphics.',
    shortcuts: ['16:9 (1920 × 1080)', '9:16 (1080 × 1920)', '1:1 (1080 × 1080)', '60 FPS Default'],
    tip: 'You can modify canvas aspect ratios or scene background colors anytime from the scene properties panel.'
  },
  {
    number: '02',
    title: 'Assemble Vector Artwork & Rig Articulated Joints',
    subtitle: 'Build parent-child bone hierarchies and place precise rotational pivots.',
    description: 'Add vector shapes, text elements, and imported SVG characters to the canvas. Place custom pivot points on shoulder, elbow, and hip joints. Establish parent-child links so when a torso or root node moves, all connected limbs follow organically without manual realignment.',
    shortcuts: ['Set Pivot Point', 'Parent-to-Child Links', 'Z-Index Ordering', 'Multi-Layer Groups'],
    tip: 'Hold Shift while dragging to constrain rotation angles to 15-degree increments.'
  },
  {
    number: '03',
    title: 'Set Diamond Keyframes & Adjust Easing Curves',
    subtitle: 'Bring movement to life with millisecond-accurate timeline tracks.',
    description: 'Scrub the playhead to your desired timestamp and modify position, rotation, scale, or opacity. AnimatePro automatically places keyframe diamonds on corresponding tracks. Open the curve inspector to replace rigid linear movement with custom cubic bezier acceleration, elastic spring physics, or bounce decay.',
    shortcuts: ['Keyframe (Diamond)', 'Cubic Bezier Handles', 'Bounce & Elastic', 'Multi-Track Channels'],
    tip: 'Press K while scrubbing to insert a keyframe at the current playhead position across all active properties.'
  },
  {
    number: '04',
    title: 'Real-Time 60 FPS Playback & Timeline Effects',
    subtitle: 'Scrub the playhead with zero lag and apply live SVG canvas filter effects.',
    description: 'Hit the Spacebar to preview your animation in real time at full 60 frames per second. Layer real-time visual effects including Neon Glow, Gaussian Blur, Drop Shadow, and Color Grading. Every effect parameter can be keyframed alongside transforms to create glowing pulses, camera defocus, and dramatic lighting shifts.',
    shortcuts: ['Space (Play/Pause)', 'Left/Right (Step Frame)', 'Bloom / Neon Glow', 'Gaussian Blur Filter'],
    tip: 'Use frame-by-frame stepping to verify exact contact points during character walk cycles.'
  },
  {
    number: '05',
    title: 'High-Resolution Cloud & Local Video Export',
    subtitle: 'Generate production-ready video files for social channels, web, or games.',
    description: 'When your animation is polished, open the Export dialog. Choose your target format: MP4 (H.264) for broadcast and YouTube, WebM with alpha channel transparency for web UI and game engines, or animated GIF for social loops. Render locally in the browser or send heavy workloads to the background cloud render queue.',
    shortcuts: ['MP4 Video (H.264)', 'Transparent WebM (VP9)', 'Optimized GIF', 'PNG Image Sequence'],
    tip: 'Exporting with transparent WebM lets you seamlessly embed animated characters onto any web background.'
  }
];

export default function HowItWorksPage() {
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);

  const LayoutWrapper = isLoggedIn ? AppShell : PublicLayout;

  return (
    <LayoutWrapper>
      {/* Header */}
      <section className="relative overflow-hidden pt-20 pb-20 md:pt-28 md:pb-28 border-b border-ink-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_0%,rgba(110,86,255,0.16),transparent)]" />
        <Container className="relative z-10 text-center">
          <span className="inline-block font-display text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-400 mb-3">
            Studio Walkthrough
          </span>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-3xl mx-auto">
            From First Sketch to 4K Export in 5 Steps
          </h1>
          <p className="mt-5 text-base sm:text-lg text-mist-300 max-w-2xl mx-auto leading-relaxed">
            Follow the complete production pipeline inside AnimatePro. Discover how intuitive vector drawing, joint rigging, and keyframe physics come together in one browser workspace.
          </p>

          <div className="mt-8 flex justify-center gap-3">
            <Link
              href={isLoggedIn ? '/editor' : '/signup'}
              className="btn-primary !px-6 !py-2.5 text-xs font-semibold flex items-center gap-2"
            >
              <span>{isLoggedIn ? 'Launch Studio Editor' : 'Start Creating Free'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/templates"
              className="btn-ghost !px-6 !py-2.5 text-xs font-semibold border border-ink-700"
            >
              Explore Templates First
            </Link>
          </div>
        </Container>
      </section>

      {/* 5-Step Deep Dive */}
      <section className="py-20 md:py-28">
        <Container>
          <div className="space-y-16">
            {STEPS.map((step, idx) => (
              <div
                key={step.number}
                className="rounded-2xl border border-ink-800 bg-ink-900/60 p-6 sm:p-10 hover:border-brand-500/30 transition-all duration-200"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Left: Step indicator & highlights */}
                  <div className="lg:col-span-4 space-y-4">
                    <div className="flex items-center gap-3">
                      <span className="font-display text-4xl sm:text-5xl font-black text-brand-400">
                        {step.number}
                      </span>
                      <span className="rounded bg-brand-500/15 px-2.5 py-1 text-xs font-mono text-brand-300 font-semibold">
                        PHASE {idx + 1}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl font-bold text-mist-100 dark:text-white tracking-tight">
                      {step.title}
                    </h2>
                    
                    <p className="text-xs text-brand-300 font-medium leading-relaxed">
                      {step.subtitle}
                    </p>

                    {/* Feature badges */}
                    <div className="pt-2 flex flex-wrap gap-1.5">
                      {step.shortcuts.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-ink-800 border border-ink-700 px-2 py-0.5 text-[11px] font-mono text-mist-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Right: Detailed walkthrough text & Pro Tip */}
                  <div className="lg:col-span-8 space-y-5 border-t lg:border-t-0 lg:border-l border-ink-800 pt-6 lg:pt-0 lg:pl-10">
                    <p className="text-sm text-mist-300 leading-relaxed">
                      {step.description}
                    </p>

                    <div className="rounded-xl border border-brand-500/20 bg-brand-500/5 p-4 flex items-start gap-3">
                      <Sparkles className="h-4 w-4 text-brand-400 shrink-0 mt-0.5" />
                      <div className="text-xs text-mist-300">
                        <span className="font-semibold text-brand-300 block mb-0.5">Studio Pro Tip</span>
                        {step.tip}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Interactive Studio Shortcuts Cheat Sheet */}
      <section className="py-20 border-t border-ink-800 bg-ink-900/40">
        <Container>
          <SectionHeading
            eyebrow="Keyboard Precision"
            title="Essential Studio Hotkeys"
            subtitle="Work at the speed of thought with built-in hotkey shortcuts for scrubbing, keyframing, and playback control."
          />

          <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-4xl mx-auto">
            <div className="panel p-4 text-center space-y-2">
              <kbd className="inline-block px-3 py-1.5 rounded bg-ink-800 border border-ink-600 font-mono text-xs text-mist-100 shadow-sm">
                Space
              </kbd>
              <div className="text-xs font-semibold text-mist-100">Play / Pause</div>
              <div className="text-[11px] text-mist-400">Toggle 60 FPS playback</div>
            </div>

            <div className="panel p-4 text-center space-y-2">
              <kbd className="inline-block px-3 py-1.5 rounded bg-ink-800 border border-ink-600 font-mono text-xs text-mist-100 shadow-sm">
                ← / →
              </kbd>
              <div className="text-xs font-semibold text-mist-100">Step 1 Frame</div>
              <div className="text-[11px] text-mist-400">Move playhead frame by frame</div>
            </div>

            <div className="panel p-4 text-center space-y-2">
              <kbd className="inline-block px-3 py-1.5 rounded bg-ink-800 border border-ink-600 font-mono text-xs text-mist-100 shadow-sm">
                Ctrl + D
              </kbd>
              <div className="text-xs font-semibold text-mist-100">Duplicate Layer</div>
              <div className="text-[11px] text-mist-400">Clone selected element & rig</div>
            </div>

            <div className="panel p-4 text-center space-y-2">
              <kbd className="inline-block px-3 py-1.5 rounded bg-ink-800 border border-ink-600 font-mono text-xs text-mist-100 shadow-sm">
                Ctrl + Z
              </kbd>
              <div className="text-xs font-semibold text-mist-100">Undo / Redo</div>
              <div className="text-[11px] text-mist-400">Full undo history stack</div>
            </div>
          </div>

          <div className="mt-10 text-center">
            <Link
              href="/docs"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-500 dark:text-brand-300 hover:text-mist-100 transition-colors"
            >
              <span>View complete documentation and shortcuts reference</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Container>
      </section>

      {/* Ready CTA */}
      <section className="py-24">
        <Container className="text-center">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-mist-100 dark:text-white">
            Ready to Try It Yourself?
          </h2>
          <p className="mt-3 text-sm text-mist-400 max-w-lg mx-auto">
            Open the studio editor now and create your first animation project in under a minute.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href={isLoggedIn ? '/editor' : '/signup'} className="btn-primary !px-6 !py-2.5 text-xs font-semibold">
              {isLoggedIn ? 'Open Studio Editor' : 'Start Creating Free'}
            </Link>
            <Link href="/templates" className="btn-ghost !px-6 !py-2.5 text-xs font-semibold border border-ink-700">
              Browse Template Gallery
            </Link>
          </div>
        </Container>
      </section>
    </LayoutWrapper>
  );
}

