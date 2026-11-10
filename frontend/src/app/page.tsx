'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  ArrowRight, 
  Check, 
  Clock, 
  Download, 
  Film, 
  FolderOpen, 
  Layers, 
  MessageSquare, 
  Play, 
  Pause, 
  RotateCw, 
  ShieldCheck, 
  Sparkles, 
  Sliders, 
  Wand2, 
  Users, 
  LayoutTemplate
} from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { FeatureCard } from '@/components/marketing/FeatureCard';
import { WorkflowStepCard } from '@/components/marketing/WorkflowStepCard';
import { useAuth } from '@/lib/auth';

export default function LandingPage() {
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);

  // Interactive showcase state
  const [isPlaying, setIsPlaying] = useState(true);

  return (
    <div className="min-h-screen flex flex-col bg-ink-950 text-mist-100 selection:bg-brand-500/30 selection:text-brand-500 dark:selection:text-brand-200">
      {/* Global Production Header */}
      <SiteHeader />

      <main className="flex-1">
        {/* ========================================================
            SECTION 1: HERO
        ======================================================== */}
        <section className="relative overflow-hidden pt-12 pb-20 md:pt-20 md:pb-32">
          {/* Ambient Lighting Gradients */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[400px] bg-brand-600/15 blur-[120px] rounded-full pointer-events-none" />
          <div className="absolute top-1/3 left-1/4 w-[350px] h-[350px] bg-key-500/10 blur-[100px] rounded-full pointer-events-none" />

          <Container className="relative z-10 text-center space-y-8">
            {/* Version Announcement Pill */}
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-3.5 py-1.5 text-xs font-medium text-brand-600 dark:text-brand-300 shadow-sm backdrop-blur-md">
              <span className="flex h-2 w-2 rounded-full bg-brand-400 animate-pulse" />
              <span>AnimatePro 2.0 Studio is Live</span>
              <span className="text-mist-500">&middot;</span>
              <Link href="/editor" className="flex items-center gap-1 hover:text-mist-100 transition-colors">
                <span>Try the Editor</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {/* Main Headline */}
            <h1 className="mx-auto max-w-4xl font-display text-4xl font-extrabold tracking-tight sm:text-6xl lg:text-7xl leading-[1.08]">
              Set two keyframes.{' '}
              <br className="hidden sm:inline" />
              <span className="bg-gradient-to-r from-brand-600 via-mist-100 to-key-500 dark:from-brand-300 dark:via-white dark:to-key-400 bg-clip-text text-transparent">
                We handle every frame between.
              </span>
            </h1>

            {/* Subtitle Description */}
            <p className="mx-auto max-w-2xl text-base text-mist-300 sm:text-lg leading-relaxed">
              AnimatePro is a modern 2D animation studio that runs right in your browser. Build articulate scenes, rig character hierarchies, sculpt custom easing curves, and render channel-ready video without installing heavy desktop software.
            </p>

            {/* Primary Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                href="/editor"
                className="btn-primary !px-7 !py-3.5 text-base font-semibold shadow-xl shadow-brand-500/25 flex items-center gap-2.5 transition-all hover:scale-105 active:scale-95"
              >
                <Film className="h-5 w-5" />
                <span>{isLoggedIn ? 'Open Studio Editor' : 'Start Creating Free'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href="/templates"
                className="btn-ghost !px-6 !py-3.5 text-base font-medium border border-ink-700 hover:border-ink-600 hover:bg-ink-900/80 flex items-center gap-2"
              >
                <LayoutTemplate className="h-4 w-4 text-mist-400" />
                <span>Explore Templates</span>
              </Link>
            </div>

            {/* Verified Feature Trust Badges */}
            <div className="pt-8 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs text-mist-400">
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-ok" />
                <span>No software install needed</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-ok" />
                <span>Full 60 FPS visual canvas</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-ok" />
                <span>MP4, WebM & GIF video export</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-ok" />
                <span>Free Starter plan included</span>
              </div>
            </div>
          </Container>
        </section>

        {/* ========================================================
            SECTION 2: REALISTIC INTERACTIVE STUDIO SHOWCASE
        ======================================================== */}
        <section className="pb-24">
          <Container>
            <div className="rounded-2xl border border-ink-700 bg-ink-900/90 shadow-2xl overflow-hidden backdrop-blur-sm">
              {/* Studio Editor Top Window Chrome */}
              <div className="flex h-11 items-center justify-between border-b border-ink-700 bg-ink-950 px-4">
                <div className="flex items-center gap-3">
                  <div className="flex gap-1.5">
                    <div className="h-3 w-3 rounded-full bg-bad/80" />
                    <div className="h-3 w-3 rounded-full bg-key-500/80" />
                    <div className="h-3 w-3 rounded-full bg-ok/80" />
                  </div>
                  <span className="hidden sm:inline-block h-3.5 w-px bg-ink-800" />
                  <span className="text-xs font-semibold text-mist-200 truncate">
                    Cyberpunk Neon Hero &middot; Scene 1
                  </span>
                  <span className="rounded bg-brand-500/20 px-1.5 py-0.5 text-[10px] font-mono text-brand-300 hidden md:inline">
                    1920 &times; 1080 (30 fps)
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="flex items-center gap-1.5 rounded bg-ink-800 px-2.5 py-1 text-xs font-medium text-mist-100 hover:bg-ink-700 transition-colors"
                  >
                    {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <Link
                    href="/editor"
                    className="btn-primary !px-3 !py-1 text-xs font-medium flex items-center gap-1"
                  >
                    <Download className="h-3 w-3" />
                    <span>Launch Live</span>
                  </Link>
                </div>
              </div>

              {/* Editor Workspace Split View */}
              <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr_260px] min-h-[460px] bg-ink-950/60">
                {/* Left Layers & Object Hierarchy Panel */}
                <div className="hidden lg:flex flex-col border-r border-ink-800 bg-ink-900/40 p-3 text-xs space-y-3">
                  <div className="flex items-center justify-between font-semibold text-mist-300 pb-2 border-b border-ink-800">
                    <span>Character Hierarchy</span>
                    <span className="text-[10px] text-mist-500">Rig v2</span>
                  </div>
                  <div className="space-y-1 text-mist-300 font-mono text-[11px]">
                    <div className="flex items-center gap-1.5 rounded bg-brand-500/15 text-brand-300 px-2 py-1">
                      <Layers className="h-3.5 w-3.5" />
                      <span>Torso (Root)</span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-4 px-2 py-1 hover:bg-ink-800/40 rounded">
                      <span>├─ Head & Neck</span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-4 px-2 py-1 hover:bg-ink-800/40 rounded">
                      <span>├─ Shoulder.L</span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-8 px-2 py-1 text-key-400 font-semibold bg-ink-800/60 rounded">
                      <span>└─ Forearm & Hand [Active]</span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-4 px-2 py-1 hover:bg-ink-800/40 rounded">
                      <span>├─ Hip & Leg.L</span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-4 px-2 py-1 hover:bg-ink-800/40 rounded">
                      <span>└─ Glowing Light Trail</span>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-ink-800">
                    <span className="block text-[10px] font-semibold uppercase text-mist-500 tracking-wider mb-2">
                      Timeline Effects
                    </span>
                    <div className="space-y-1 text-[11px] text-mist-400">
                      <div className="flex items-center justify-between px-2 py-1 rounded bg-ink-800/30">
                        <span>Neon Glow</span>
                        <span className="text-ok text-[10px]">Active</span>
                      </div>
                      <div className="flex items-center justify-between px-2 py-1 rounded bg-ink-850">
                        <span>Motion Blur</span>
                        <span className="text-ok text-[10px]">Ease In</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Center Canvas Viewport */}
                <div className="relative flex flex-col items-center justify-center p-4 sm:p-8 bg-ink-950">
                  {/* SVG Animated Canvas Preview */}
                  <div className="relative w-full max-w-[540px] aspect-video rounded-xl border border-ink-700 bg-ink-900 shadow-inner overflow-hidden flex items-center justify-center">
                    {/* Grid Lines */}
                    <svg className="absolute inset-0 h-full w-full stroke-ink-800/80" width="100%" height="100%">
                      <defs>
                        <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
                          <path d="M 30 0 L 0 0 0 30" fill="none" strokeWidth="0.8" />
                        </pattern>
                      </defs>
                      <rect width="100%" height="100%" fill="url(#grid)" />
                    </svg>

                    {/* Dynamic Motion Preview with Real Keyframe Animations */}
                    <svg viewBox="0 0 540 300" className="w-full h-full relative z-10">
                      {/* Motion Curve Path */}
                      <path
                        d="M 60 210 C 140 50, 290 50, 480 210"
                        stroke="#8B78FF"
                        strokeWidth="2.5"
                        strokeDasharray="4 6"
                        fill="none"
                        opacity="0.75"
                      />

                      {/* Ground Reference Baseline */}
                      <line x1="30" y1="240" x2="510" y2="240" stroke="#2F3549" strokeWidth="2" strokeDasharray="6 4" />

                      {/* Timeline Keyframe Diamond Points Along the Path */}
                      {[60, 180, 310, 480].map((x, i) => (
                        <g key={x}>
                          <rect
                            x={x - 6}
                            y={i === 0 || i === 3 ? 204 : i === 1 ? 94 : 114}
                            width="12"
                            height="12"
                            rx="2"
                            transform={`rotate(45 ${x} ${i === 0 || i === 3 ? 210 : i === 1 ? 100 : 120})`}
                            fill="#FFB020"
                            stroke="#141722"
                            strokeWidth="2"
                          />
                        </g>
                      ))}

                      {/* Animated Rigged Character / Motion Orb Following Path */}
                      {isPlaying && (
                        <g>
                          <circle r="18" fill="#6E56FF" opacity="0.95">
                            <animateMotion
                              dur="3.2s"
                              repeatCount="indefinite"
                              path="M 60 210 C 140 50, 290 50, 480 210"
                            />
                          </circle>
                          {/* Glow halo */}
                          <circle r="28" fill="#8B78FF" opacity="0.3">
                            <animateMotion
                              dur="3.2s"
                              repeatCount="indefinite"
                              path="M 60 210 C 140 50, 290 50, 480 210"
                            />
                          </circle>
                        </g>
                      )}

                      {/* Character Joint Demonstration Box */}
                      <g transform="translate(380, 80)">
                        <rect x="0" y="0" width="85" height="110" rx="8" fill="#1B1F2D" stroke="#6E56FF" strokeWidth="1.5" />
                        <circle cx="42" cy="24" r="14" fill="#A797FF" />
                        <line x1="42" y1="38" x2="42" y2="78" stroke="#EEF0F8" strokeWidth="3" />
                        <line x1="42" y1="52" x2="16" y2="68" stroke="#FFB020" strokeWidth="2.5">
                          <animateTransform attributeName="transform" type="rotate" from="0 42 52" to="40 42 52" dur="1.6s" repeatCount="indefinite" />
                        </line>
                        <line x1="42" y1="52" x2="68" y2="72" stroke="#FFB020" strokeWidth="2.5" />
                        <line x1="42" y1="78" x2="26" y2="102" stroke="#8189A6" strokeWidth="2.5" />
                        <line x1="42" y1="78" x2="58" y2="102" stroke="#8189A6" strokeWidth="2.5" />
                      </g>
                    </svg>

                    {/* Real-time coordinates overlay */}
                    <div className="absolute bottom-2 left-2 flex items-center gap-2 rounded bg-ink-950/80 px-2 py-1 font-mono text-[10px] text-mist-400 backdrop-blur">
                      <span>X: 380px</span>
                      <span>&middot;</span>
                      <span>Y: 142px</span>
                      <span>&middot;</span>
                      <span>Rot: 32&deg;</span>
                      <span>&middot;</span>
                      <span className="text-ok">Curve: EaseInOutCubic</span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-mist-500">
                    Interactive real-time canvas preview &bull; 60 FPS playback with GPU-accelerated bezier interpolation
                  </p>
                </div>

                {/* Right Inspector & Easing Curves Panel */}
                <div className="hidden lg:flex flex-col border-l border-ink-800 bg-ink-900/40 p-3 text-xs space-y-4">
                  <div className="font-semibold text-mist-200 pb-2 border-b border-ink-800 flex items-center justify-between">
                    <span>Inspector</span>
                    <span className="text-[10px] text-brand-300 font-mono">Transform</span>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-mist-400">Position X / Y</span>
                      <span className="font-mono text-mist-100 bg-ink-800 px-2 py-0.5 rounded text-[11px]">380 &middot; 142</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-mist-400">Scale X / Y</span>
                      <span className="font-mono text-mist-100 bg-ink-800 px-2 py-0.5 rounded text-[11px]">1.00 &middot; 1.00</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-mist-400">Rotation</span>
                      <span className="font-mono text-mist-100 bg-ink-800 px-2 py-0.5 rounded text-[11px]">32.0&deg;</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-mist-400">Opacity</span>
                      <span className="font-mono text-mist-100 bg-ink-800 px-2 py-0.5 rounded text-[11px]">100%</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-ink-800 space-y-2">
                    <span className="block text-[10px] font-semibold uppercase text-mist-500 tracking-wider">
                      Easing Curve
                    </span>
                    <div className="rounded-lg border border-brand-500/40 bg-brand-500/10 p-2 space-y-1">
                      <div className="flex items-center justify-between text-brand-600 dark:text-brand-300 font-semibold">
                        <span>ease_in_out</span>
                        <span className="text-[10px]">Custom Cubic</span>
                      </div>
                      <p className="text-[10px] text-mist-400 leading-tight">
                        Smooth acceleration and deceleration with velocity dampening.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Timeline Strip Representation */}
              <div className="border-t border-ink-700 bg-ink-900 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-mist-400 pb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-mist-100">00:01:24</span>
                    <span className="text-mist-600">/ 00:10:00</span>
                  </div>
                  <div className="flex gap-4 font-mono text-[10px] text-mist-500">
                    <span>0.0s</span>
                    <span>2.0s</span>
                    <span>4.0s</span>
                    <span>6.0s</span>
                    <span>8.0s</span>
                    <span>10.0s</span>
                  </div>
                </div>

                {/* Timeline Tracks */}
                <div className="space-y-1.5 font-mono text-[11px]">
                  <div className="flex items-center gap-2 rounded bg-ink-800/80 px-2 py-1">
                    <span className="w-24 shrink-0 text-mist-300 text-xs">Arm Rotation</span>
                    <div className="flex-1 relative h-3 bg-ink-950 rounded flex items-center px-4">
                      <div className="absolute left-[15%] h-2.5 w-2.5 rotate-45 rounded-sm bg-key-500" />
                      <div className="absolute left-[45%] h-2.5 w-2.5 rotate-45 rounded-sm bg-key-500" />
                      <div className="absolute left-[80%] h-2.5 w-2.5 rotate-45 rounded-sm bg-key-500" />
                      {/* Playhead bar */}
                      <div className="absolute left-[38%] h-5 w-0.5 bg-brand-400 shadow-sm" />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded bg-ink-800/40 px-2 py-1">
                    <span className="w-24 shrink-0 text-mist-400 text-xs">Neon Glow</span>
                    <div className="flex-1 relative h-3 bg-ink-950 rounded flex items-center px-4">
                      <div className="absolute left-[10%] h-2.5 w-2.5 rotate-45 rounded-sm bg-brand-400" />
                      <div className="absolute left-[65%] h-2.5 w-2.5 rotate-45 rounded-sm bg-brand-400" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Container>
        </section>

        {/* ========================================================
            SECTION 3: CORE PRODUCT FEATURES (6 DOCUMENTED PILLARS)
        ======================================================== */}
        <section id="features" className="py-16 scroll-mt-20">
          <Container>
            <SectionHeading
              eyebrow="Complete Animation Suite"
              title="Every tool you need to bring vectors to life."
              subtitle="Built from the ground up for animators, motion designers, and content teams who demand precision and speed."
              className="mb-14"
            />

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <FeatureCard
                icon={<Sliders className="h-5 w-5" />}
                title="Visual Keyframe Timeline"
                description="Place diamonds directly on properties with millisecond accuracy. Scrub the playhead, multi-select keyframes, adjust playback speed, copy/paste motion patterns, and switch between loop and ping-pong modes."
                tag="Millisecond Timing"
                iconTone="brand"
              />

              <FeatureCard
                icon={<Layers className="h-5 w-5" />}
                title="Rigged Character Hierarchies"
                description="Build articulating figures with real parent-child part chains. Move a character's shoulder and the forearm, hand, and fingers follow naturally with inherited transformations and localized pivots."
                tag="Part Chains"
                iconTone="key"
              />

              <FeatureCard
                icon={<RotateCw className="h-5 w-5" />}
                title="Physics Easing Curves"
                description="Choose from linear, ease-in, ease-out, bounce, elastic, or construct custom cubic bezier curves. Give your motions natural weight, spring, deceleration, and authentic physical presence."
                tag="Bézier Control"
                iconTone="brand"
              />

              <FeatureCard
                icon={<Sparkles className="h-5 w-5" />}
                title="Keyframeable Timeline Effects"
                description="Animate visual effects with the exact same diamond keyframe model. Morph blur, glow intensity, drop shadows, brightness, contrast, and color grades seamlessly across any scene."
                tag="Visual Effects"
                iconTone="ok"
              />

              <FeatureCard
                icon={<Film className="h-5 w-5" />}
                title="Multi-Scene Sequencing"
                description="Segment complex productions into modular scenes with custom durations and seamless reordering. Manage project pacing and switch between scenes without losing timeline context."
                tag="Scene Manager"
                iconTone="brand"
              />

              <FeatureCard
                icon={<Wand2 className="h-5 w-5" />}
                title="AI Animate Generative Motion"
                description="Describe desired movements in plain English and let AI Animate generate foundational keyframes on your objects. Nothing is locked: nudge, retime, or delete any generated diamond at will."
                tag="Generative"
                iconTone="key"
              />
            </div>
          </Container>
        </section>

        {/* ========================================================
            SECTION 4: HOW IT WORKS (4-STEP PRODUCTION WORKFLOW)
        ======================================================== */}
        <section id="how-it-works" className="py-16 scroll-mt-20">
          <Container>
            <div className="rounded-2xl border border-ink-800 bg-ink-900/50 p-8 sm:p-12 space-y-12">
              <SectionHeading
                eyebrow="Intuitive Workflow"
                title="From blank canvas to finished video in 4 steps."
                subtitle="A streamlined studio pipeline designed to get you from concept to export without technical friction."
              />

              <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                <WorkflowStepCard
                  stepNumber="01"
                  title="Pick Your Canvas"
                  description="Start with 16:9 Landscape, 9:16 Vertical Reel, or 1:1 Square, or enter custom dimensions with 24, 30, or 60 fps timing."
                />

                <WorkflowStepCard
                  stepNumber="02"
                  title="Assemble & Rig"
                  description="Drop in vector shapes, upload custom graphics, and link parts together into hierarchical character rigs with custom pivots."
                />

                <WorkflowStepCard
                  stepNumber="03"
                  title="Keyframe & Ease"
                  description="Place keyframe diamonds on position, scale, rotation, and effects tracks. Tweak bezier curves for natural movement."
                />

                <WorkflowStepCard
                  stepNumber="04"
                  title="Export & Share"
                  description="Render directly to MP4, WebM, animated GIF, or SVG files ready for YouTube, Instagram, web apps, or client delivery."
                />
              </div>
            </div>
          </Container>
        </section>

        {/* ========================================================
            SECTION 5: TEMPLATES & PRESETS SHOWCASE
        ======================================================== */}
        <section className="py-16">
          <Container>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div className="space-y-2">
                <span className="font-display text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-400">
                  Kickstart Your Workflow
                </span>
                <h3 className="font-display text-3xl font-bold tracking-tight text-mist-100">
                  Pre-built animation templates.
                </h3>
                <p className="text-sm text-mist-400 max-w-lg">
                  Jumpstart your productions with fully customizable motion templates built by professional animators.
                </p>
              </div>
              <Link
                href="/templates"
                className="btn-ghost !px-4 !py-2 text-xs font-medium border border-ink-700 hover:border-ink-600 self-start sm:self-auto flex items-center gap-1.5"
              >
                <span>Explore All Templates</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Template Card 1 */}
              <div className="panel overflow-hidden group hover:border-brand-500/50 transition-colors">
                <div className="aspect-video bg-ink-950 flex items-center justify-center relative overflow-hidden">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-500/20 text-brand-500 dark:text-brand-300 group-hover:scale-110 transition-transform">
                    <Film className="h-8 w-8" />
                  </div>
                  <span className="absolute bottom-2 right-2 rounded bg-ink-900/90 px-2 py-0.5 text-[10px] font-mono text-mist-400">
                    1920 &times; 1080
                  </span>
                </div>
                <div className="p-4 space-y-2">
                  <h4 className="font-semibold text-sm text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors">
                    Character Walk Cycle Rig
                  </h4>
                  <p className="text-xs text-mist-400">
                    Pre-rigged humanoid joints with looping walk cycle keyframes and secondary motion on arms and head.
                  </p>
                  <div className="pt-2">
                    <Link href="/templates" className="text-xs font-semibold text-brand-500 dark:text-brand-400 hover:text-brand-600 dark:hover:text-brand-300 flex items-center gap-1">
                      <span>Use template &rarr;</span>
                    </Link>
                  </div>
                </div>
              </div>

              {/* Template Card 2 */}
              <div className="panel overflow-hidden group hover:border-brand-500/50 transition-colors">
                <div className="aspect-video bg-ink-950 flex items-center justify-center relative overflow-hidden">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-key-500/20 text-key-500 dark:text-key-400 group-hover:scale-110 transition-transform">
                    <Sparkles className="h-8 w-8" />
                  </div>
                  <span className="absolute bottom-2 right-2 rounded bg-ink-900/90 px-2 py-0.5 text-[10px] font-mono text-mist-400">
                    1080 &times; 1920
                  </span>
                </div>
                <div className="p-4 space-y-2">
                  <h4 className="font-semibold text-sm text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors">
                    Social Media Lower Thirds
                  </h4>
                  <p className="text-xs text-mist-400">
                    Snappy text intro badges with ease-out springs and neon border reveals tailored for Reels and Shorts.
                  </p>
                  <div className="pt-2">
                    <Link href="/templates" className="text-xs font-semibold text-brand-500 dark:text-brand-400 hover:text-brand-600 dark:hover:text-brand-300 flex items-center gap-1">
                      <span>Use template &rarr;</span>
                    </Link>
                  </div>
                </div>
              </div>

              {/* Template Card 3 */}
              <div className="panel overflow-hidden group hover:border-brand-500/50 transition-colors">
                <div className="aspect-video bg-ink-950 flex items-center justify-center relative overflow-hidden">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-ok/20 text-ok group-hover:scale-110 transition-transform">
                    <Layers className="h-8 w-8" />
                  </div>
                  <span className="absolute bottom-2 right-2 rounded bg-ink-900/90 px-2 py-0.5 text-[10px] font-mono text-mist-400">
                    1080 &times; 1080
                  </span>
                </div>
                <div className="p-4 space-y-2">
                  <h4 className="font-semibold text-sm text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors">
                    Product UI Explainer Transitions
                  </h4>
                  <p className="text-xs text-mist-400">
                    Smooth UI card slide-ins, simulated cursor clicks, and camera zooms for modern SaaS feature demos.
                  </p>
                  <div className="pt-2">
                    <Link href="/templates" className="text-xs font-semibold text-brand-500 dark:text-brand-400 hover:text-brand-600 dark:hover:text-brand-300 flex items-center gap-1">
                      <span>Use template &rarr;</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </Container>
        </section>

        {/* ========================================================
            SECTION 6: BUILT FOR TEAMS & COLLABORATION
        ======================================================== */}
        <section className="py-16">
          <Container>
            <div className="grid gap-8 lg:grid-cols-2 items-center">
              <div className="space-y-6">
                <SectionHeading
                  eyebrow="Team Collaboration"
                  title="Built for creative studios and production teams."
                  subtitle="AnimatePro includes shared multi-user workspaces with distinct roles, timeline-pinned comments, version snapshots, and enterprise security management."
                  align="left"
                />

                <div className="space-y-3.5 text-xs text-mist-300">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-ink-800 p-2 text-brand-400 shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-mist-100">Workspace Role Permissions</h4>
                      <p className="text-mist-400 mt-0.5">Control access with Owner, Admin, Editor, and Viewer permissions enforced via PostgreSQL row-level security.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-ink-800 p-2 text-brand-400 shrink-0">
                      <MessageSquare className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-mist-100">Pinned Timeline Comments</h4>
                      <p className="text-mist-400 mt-0.5">Leave actionable feedback attached to exact milliseconds on the animation timeline.</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-ink-800 p-2 text-brand-400 shrink-0">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-mist-100">Enterprise SSO & SCIM Provisioning</h4>
                      <p className="text-mist-400 mt-0.5">Support for SAML/OIDC identity providers, automated user sync tokens, and scoped API keys.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Team Graphic Card */}
              <div className="panel p-6 sm:p-8 bg-ink-900 space-y-4 border-ink-700">
                <div className="flex items-center justify-between pb-3 border-b border-ink-800">
                  <span className="font-display text-sm font-semibold text-mist-100">Active Workspace: Studio Team</span>
                  <span className="rounded bg-ok/10 text-ok px-2 py-0.5 text-xs font-mono font-medium">Enterprise RLS</span>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-lg bg-ink-800/80 p-3">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-brand-600 flex items-center justify-center font-bold text-xs text-white">
                        JD
                      </div>
                      <div>
                        <span className="block font-semibold text-xs text-mist-100">Jessica Diaz</span>
                        <span className="block text-[11px] text-mist-400">jessica@studio.example</span>
                      </div>
                    </div>
                    <span className="rounded bg-brand-500/20 px-2 py-0.5 text-[10px] font-mono text-brand-300">
                      Owner
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-lg bg-ink-800/80 p-3">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-xs text-white">
                        MK
                      </div>
                      <div>
                        <span className="block font-semibold text-xs text-mist-100">Marcus Kim</span>
                        <span className="block text-[11px] text-mist-400">marcus@studio.example</span>
                      </div>
                    </div>
                    <span className="rounded bg-ink-700 px-2 py-0.5 text-[10px] font-mono text-mist-300">
                      Lead Animator
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-ink-800 bg-ink-950 p-3 flex items-center gap-3 text-xs text-mist-400">
                  <Clock className="h-4 w-4 text-brand-400 shrink-0" />
                  <span>Version Snapshot &quot;v2.4 - Director Cut&quot; saved automatically</span>
                </div>
              </div>
            </div>
          </Container>
        </section>

        {/* ========================================================
            SECTION 7: CLOSING CALL TO ACTION
        ======================================================== */}
        <section className="py-20">
          <Container>
            <div className="relative overflow-hidden rounded-3xl border border-brand-500/30 bg-gradient-to-r from-brand-950 via-ink-900 to-ink-900 p-8 sm:p-14 text-center space-y-6 shadow-2xl">
              {/* Glow light */}
              <div className="absolute top-0 right-1/4 h-64 w-64 rounded-full bg-brand-500/20 blur-3xl pointer-events-none" />

              <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl text-mist-100 dark:text-white max-w-2xl mx-auto leading-tight">
                Ready to bring your 2D ideas into motion?
              </h2>

              <p className="mx-auto max-w-xl text-sm text-mist-300 sm:text-base leading-relaxed">
                Open the editor right in your browser or explore our flexible starter and pro subscription tiers.
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/editor"
                  className="btn-primary !px-7 !py-3.5 text-base font-semibold shadow-xl shadow-brand-500/25 flex items-center gap-2 transition-all hover:scale-105 active:scale-95"
                >
                  <Film className="h-5 w-5" />
                  <span>Open Studio & Start Animating</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  href="/pricing"
                  className="btn-ghost !px-6 !py-3.5 text-base font-medium border border-ink-700 hover:border-ink-600 hover:bg-ink-800"
                >
                  View Plans & Pricing
                </Link>
              </div>
            </div>
          </Container>
        </section>
      </main>

      {/* Global Production Footer */}
      <SiteFooter />
    </div>
  );
}
