'use client';

import Link from 'next/link';
import { 
  Play, 
  Sparkles, 
  Layers, 
  RotateCw, 
  Sliders, 
  Film, 
  ArrowRight, 
  CheckCircle2, 
  Download, 
  Cpu, 
  Zap, 
  Wand2, 
  MousePointer2, 
  ShieldCheck,
  Maximize2
} from 'lucide-react';
import { PublicLayout } from '@/components/marketing/PublicLayout';
import { AppShell } from '@/components/AppShell';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { useAuth } from '@/lib/auth';

const CAPABILITIES = [
  {
    icon: Sliders,
    title: 'Visual Keyframe Timeline',
    description: 'Place diamond keyframes with millisecond precision. Multi-track scrubbing, snap-to-grid, frame stepping, and 24 / 30 / 60 FPS playback presets.',
    tag: 'Core Engine'
  },
  {
    icon: Layers,
    title: 'Joint-Rigged Characters',
    description: 'Build parent-child bone articulation hierarchies. Set custom rotation pivots for limbs, head, and torso with organic forward kinematic motion.',
    tag: 'Rigging'
  },
  {
    icon: RotateCw,
    title: 'Physics Easing & Curves',
    description: 'Fine-tune acceleration with custom cubic bezier curves, spring dynamics, bounce damping, and standard linear or ease-in-out presets.',
    tag: 'Physics'
  },
  {
    icon: Sparkles,
    title: 'Keyframeable Effects',
    description: 'Stack live SVG canvas filters. Animate neon glow intensity, gaussian blur, drop shadows, and color grading across time tracks.',
    tag: 'Effects'
  },
  {
    icon: Wand2,
    title: 'AI Generative Animate',
    description: 'Generate timeline keyframes from natural language prompts. Accelerate blocking, character gestures, and transition timing.',
    tag: 'AI Tools'
  },
  {
    icon: Download,
    title: 'Multi-Format Render Engine',
    description: 'Export channel-ready video in H.264 MP4, VP9 WebM with alpha channel transparency, looped animated GIF, PNG image sequences, or clean SVG.',
    tag: 'Export'
  }
];

const WORKFLOW_HIGHLIGHTS = [
  {
    step: '01',
    title: 'Vector Canvas & Layer Assembly',
    description: 'Import custom SVG vector artwork or assemble primitive shapes directly on the infinite canvas. Organize layers with z-index stacking and group hierarchies.'
  },
  {
    step: '02',
    title: 'Rigging & Pivot Definition',
    description: 'Define joint connection points and parent-child links. Rotate child nodes relative to parents for natural character poses and fluid articulation.'
  },
  {
    step: '03',
    title: 'Diamond Keyframing & Curves',
    description: 'Insert position, rotation, scale, and opacity keyframes along the time ruler. Apply easing physics curves to bring lifelike weight to motion.'
  },
  {
    step: '04',
    title: 'Real-time 60 FPS Studio Preview',
    description: 'Scrub through timeline markers with 60 FPS hardware acceleration. Check pacing, frame rates, and scene transitions in real time.'
  },
  {
    step: '05',
    title: 'High-Res Cloud & Local Render',
    description: 'Render full 1080p or 4K master files directly from the browser with real-time SSE progress reporting and instant download.'
  }
];

export default function ProductPage() {
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);

  const LayoutWrapper = isLoggedIn ? AppShell : PublicLayout;

  return (
    <LayoutWrapper>
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-20 pb-24 md:pt-28 md:pb-32 border-b border-ink-800/80">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(110,86,255,0.18),rgba(255,255,255,0))]" />
        
        <Container className="relative z-10 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-3.5 py-1 text-xs font-semibold text-brand-300 mb-6 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-brand-400" />
            <span>The Professional Browser-Based 2D Animation Studio</span>
          </div>

          <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-4xl mx-auto leading-[1.12]">
            Precision Keyframe Animation{' '}
            <span className="bg-gradient-to-r from-brand-500 via-brand-600 to-amber-500 dark:from-brand-300 dark:via-brand-400 dark:to-amber-300 bg-clip-text text-transparent">
              Built for Modern Creators
            </span>
          </h1>

          <p className="mt-6 text-base sm:text-lg text-mist-300 max-w-2xl mx-auto leading-relaxed">
            AnimatePro combines a high-performance vector canvas, hierarchical character rigging, custom cubic bezier easing, and AI-assisted keyframing in one cohesive browser studio.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href={isLoggedIn ? '/editor' : '/signup'}
              className="btn-primary !px-6 !py-3 text-sm font-semibold shadow-lg shadow-brand-500/25 flex items-center gap-2"
            >
              <span>{isLoggedIn ? 'Open Studio Editor' : 'Start Creating Free'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              href="/how-it-works"
              className="btn-ghost !px-6 !py-3 text-sm font-semibold border border-ink-700 hover:bg-ink-800 flex items-center gap-2"
            >
              <Play className="h-4 w-4 text-brand-400" />
              <span>See How It Works</span>
            </Link>
          </div>

          {/* Quick Stats Badges */}
          <div className="mt-12 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs font-medium text-mist-400 border-t border-ink-800/80 pt-8 max-w-3xl mx-auto">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-ok shrink-0" />
              <span>60 FPS Vector Canvas</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-ok shrink-0" />
              <span>Sub-pixel Keyframe Diamonds</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-ok shrink-0" />
              <span>Parent-Child Joint Rigging</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-ok shrink-0" />
              <span>MP4, WebM & GIF Export</span>
            </div>
          </div>
        </Container>
      </section>

      {/* Editor Mockup / Canvas Preview */}
      <section className="py-16 bg-ink-900/40 border-b border-ink-800">
        <Container>
          <div className="rounded-2xl border border-ink-700 bg-ink-950 p-2 sm:p-4 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-ink-800 px-4 py-2.5 bg-ink-900/60 rounded-t-xl text-xs text-mist-400">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-rose-500/80" />
                <span className="h-3 w-3 rounded-full bg-amber-500/80" />
                <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
                <span className="ml-2 font-mono text-mist-300">AnimatePro Studio — Hero Scene (1920 × 1080 · 60 FPS)</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded bg-brand-500/20 px-2 py-0.5 text-[10px] font-mono text-brand-300">
                  PLAYHEAD 00:01:24
                </span>
                <span className="text-[11px] text-ok">Auto-saved</span>
              </div>
            </div>

            {/* Visual Editor Stage Simulation */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 p-4 bg-ink-950">
              {/* Layers List */}
              <div className="rounded-xl border border-ink-800 bg-ink-900/70 p-3 space-y-2 text-xs">
                <div className="font-semibold text-mist-300 uppercase tracking-wider text-[10px] pb-1 border-b border-ink-800 flex justify-between">
                  <span>Layers & Rig</span>
                  <span className="text-mist-500">Z-Index</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between p-2 rounded bg-brand-500/20 border border-brand-500/40 text-white font-medium">
                    <span className="flex items-center gap-1.5"><Layers className="h-3.5 w-3.5 text-brand-300" /> Character Torso</span>
                    <span className="text-[10px] text-brand-300 font-mono">Rig #1</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded hover:bg-ink-800 text-mist-300 pl-5">
                    <span className="flex items-center gap-1.5"><RotateCw className="h-3 w-3 text-mist-500" /> Upper Arm (Joint)</span>
                    <span className="text-[10px] text-mist-500 font-mono">42°</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded hover:bg-ink-800 text-mist-300 pl-8">
                    <span className="flex items-center gap-1.5"><RotateCw className="h-3 w-3 text-mist-500" /> Forearm & Hand</span>
                    <span className="text-[10px] text-mist-500 font-mono">-18°</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded hover:bg-ink-800 text-mist-300">
                    <span className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5 text-amber-400" /> Neon Glow Effect</span>
                    <span className="text-[10px] text-amber-300 font-mono">Bloom</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded hover:bg-ink-800 text-mist-400">
                    <span className="flex items-center gap-1.5"><Film className="h-3.5 w-3.5 text-mist-500" /> Backdrop Gradient</span>
                    <span className="text-[10px] text-mist-500 font-mono">#0E1018</span>
                  </div>
                </div>
              </div>

              {/* Main Canvas View */}
              <div className="lg:col-span-2 rounded-xl border border-ink-800 bg-ink-900/30 p-6 flex flex-col items-center justify-center min-h-[300px] relative overflow-hidden group">
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f243815_1px,transparent_1px),linear-gradient(to_bottom,#1f243815_1px,transparent_1px)] bg-[size:24px_24px]" />
                
                {/* Simulated Character Vector Figure */}
                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-16 h-16 rounded-full border-2 border-brand-400 bg-brand-500/30 shadow-lg shadow-brand-500/20 flex items-center justify-center">
                    <div className="w-6 h-6 rounded-full bg-brand-300 animate-pulse" />
                  </div>
                  <div className="w-20 h-28 mt-2 rounded-2xl border-2 border-brand-400 bg-ink-800/90 shadow-xl flex flex-col items-center justify-center">
                    <span className="text-[10px] font-mono text-brand-300 font-semibold">TORSO</span>
                    <span className="text-[9px] text-mist-400">Pivots Active</span>
                  </div>
                  {/* Articulated limbs indication */}
                  <div className="flex gap-12 -mt-16 text-mist-400">
                    <span className="text-[10px] font-mono bg-ink-900/90 px-2 py-0.5 rounded border border-ink-700">Limb L</span>
                    <span className="text-[10px] font-mono bg-ink-900/90 px-2 py-0.5 rounded border border-ink-700">Limb R</span>
                  </div>
                </div>

                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-mist-500 bg-ink-950/80 px-3 py-1.5 rounded-lg border border-ink-800">
                  <span>Canvas: 1920 × 1080 (Zoom 100%)</span>
                  <span className="text-brand-300 font-mono">X: 960 · Y: 540 · Rot: 12.4°</span>
                </div>
              </div>

              {/* Inspector & Keyframe Properties */}
              <div className="rounded-xl border border-ink-800 bg-ink-900/70 p-3 space-y-3 text-xs">
                <div className="font-semibold text-mist-300 uppercase tracking-wider text-[10px] pb-1 border-b border-ink-800">
                  Transform & Easing
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-mist-400">
                    <span>Position X/Y</span>
                    <span className="font-mono text-white">960px, 540px</span>
                  </div>
                  <div className="flex justify-between items-center text-mist-400">
                    <span>Rotation</span>
                    <span className="font-mono text-white">12.4°</span>
                  </div>
                  <div className="flex justify-between items-center text-mist-400">
                    <span>Scale Uniform</span>
                    <span className="font-mono text-white">1.00×</span>
                  </div>
                  <div className="flex justify-between items-center text-mist-400">
                    <span>Easing Curve</span>
                    <span className="font-mono text-brand-300">Cubic Bezier (0.4, 0, 0.2, 1)</span>
                  </div>
                  <div className="flex justify-between items-center text-mist-400">
                    <span>Glow Radius</span>
                    <span className="font-mono text-amber-300">24px</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-ink-800">
                  <Link
                    href="/editor"
                    className="btn-primary w-full justify-center !py-2 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span>Launch In Studio</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Timeline Scrubbing Bar */}
            <div className="border-t border-ink-800 bg-ink-950 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-mist-400">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-brand-300 font-semibold">00:00:00</span>
                  <span className="text-mist-600">/</span>
                  <span className="font-mono text-mist-400">00:04:00 (240 frames @ 60 FPS)</span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="inline-block h-2 w-2 rounded-full bg-ok" />
                  <span>Playback engine ready</span>
                </div>
              </div>

              {/* Diamond Track Simulation */}
              <div className="relative h-9 rounded-lg bg-ink-900 border border-ink-800 overflow-hidden flex items-center px-4">
                <div className="absolute left-[35%] top-0 bottom-0 w-0.5 bg-brand-400 z-20 shadow-[0_0_8px_rgba(110,86,255,0.8)]" />
                <div className="flex-1 flex items-center justify-between relative z-10">
                  {/* Diamond keyframes */}
                  <div className="h-3 w-3 rotate-45 bg-amber-400 border border-amber-200 shadow-sm" title="Frame 0" />
                  <div className="h-3 w-3 rotate-45 bg-brand-400 border border-brand-200 shadow-sm" title="Frame 45" />
                  <div className="h-3.5 w-3.5 rotate-45 bg-white border border-brand-300 shadow-md ring-2 ring-brand-500/50" title="Frame 90 (Active)" />
                  <div className="h-3 w-3 rotate-45 bg-brand-400 border border-brand-200 shadow-sm" title="Frame 160" />
                  <div className="h-3 w-3 rotate-45 bg-amber-400 border border-amber-200 shadow-sm" title="Frame 240" />
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* 6 Core Product Capabilities */}
      <section className="py-20 md:py-28">
        <Container>
          <SectionHeading
            eyebrow="Engine Capabilities"
            title="Engineered for Frame-by-Frame Perfection"
            subtitle="Everything you need to animate high-impact motion graphics, vector explainer videos, and rigged character performances directly in your browser."
          />

          <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-2xl border border-ink-800 bg-ink-900/60 p-6 hover:border-brand-500/40 transition-all duration-200 hover:bg-ink-900/90 group"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="rounded-xl bg-ink-800 p-2.5 text-brand-400 group-hover:bg-brand-500/20 group-hover:text-brand-300 transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded bg-brand-500/10 px-2 py-0.5 text-[10px] font-mono font-medium text-brand-300">
                      {cap.tag}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors">
                    {cap.title}
                  </h3>
                  <p className="mt-2 text-xs text-mist-400 leading-relaxed">
                    {cap.description}
                  </p>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      {/* 5-Step Workflow Overview */}
      <section className="py-20 bg-ink-900/50 border-y border-ink-800">
        <Container>
          <SectionHeading
            eyebrow="Streamlined Workflow"
            title="How AnimatePro Works From Start to Finish"
            subtitle="A cohesive pipeline that connects vector drawing, skeletal rigging, motion physics, and export rendering without switching software."
          />

          <div className="mt-14 space-y-4 max-w-4xl mx-auto">
            {WORKFLOW_HIGHLIGHTS.map((w) => (
              <div
                key={w.step}
                className="flex flex-col sm:flex-row items-start gap-5 rounded-xl border border-ink-800 bg-ink-950 p-6 hover:border-ink-700 transition-colors"
              >
                <div className="font-display text-2xl font-black text-brand-500 dark:text-brand-400/80 sm:w-14 shrink-0">
                  {w.step}
                </div>
                <div className="space-y-1 flex-1">
                  <h3 className="font-display text-base font-bold text-mist-100">
                    {w.title}
                  </h3>
                  <p className="text-xs text-mist-400 leading-relaxed">
                    {w.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 text-center">
            <Link
              href="/how-it-works"
              className="inline-flex items-center gap-2 text-xs font-semibold text-brand-500 dark:text-brand-400 hover:text-brand-600 dark:hover:text-brand-300 transition-colors"
            >
              <span>Explore the full interactive studio workflow</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Container>
      </section>

      {/* Final Call to Action */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(110,86,255,0.15),transparent_70%)]" />
        <Container className="relative z-10 text-center">
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-2xl mx-auto">
            Ready to Build Your Next Animation?
          </h2>
          <p className="mt-4 text-sm sm:text-base text-mist-400 max-w-lg mx-auto">
            Jump straight into the working studio. No credit card required. Free forever on the Starter plan.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href={isLoggedIn ? '/editor' : '/signup'}
              className="btn-primary !px-7 !py-3 text-sm font-semibold shadow-xl shadow-brand-500/25 flex items-center gap-2"
            >
              <span>{isLoggedIn ? 'Go to Studio Editor' : 'Get Started Free'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/templates"
              className="btn-ghost !px-7 !py-3 text-sm font-semibold border border-ink-700 hover:bg-ink-800"
            >
              Browse Templates
            </Link>
          </div>
        </Container>
      </section>
    </LayoutWrapper>
  );
}

