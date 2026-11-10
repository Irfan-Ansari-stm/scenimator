'use client';

import Link from 'next/link';
import { 
  Sliders, 
  Layers, 
  RotateCw, 
  Sparkles, 
  Wand2, 
  Film, 
  Download, 
  CheckCircle2, 
  ArrowRight, 
  Play, 
  Code2, 
  Cpu, 
  Grid, 
  SlidersHorizontal,
  Compass,
  Zap
} from 'lucide-react';
import { PublicLayout } from '@/components/marketing/PublicLayout';
import { AppShell } from '@/components/AppShell';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { useAuth } from '@/lib/auth';

const FEATURE_PILLARS = [
  {
    id: 'timeline',
    icon: Sliders,
    eyebrow: 'Core Animation Engine',
    title: 'Visual Keyframe Timeline with Sub-Pixel Precision',
    description: 'Place diamond keyframes across independent transform tracks. Scrub playback smoothly at 60 frames per second with instant visual feedback on canvas.',
    details: [
      'Multi-track timeline with independent X/Y position, rotation, scale, and opacity channels',
      'Frame rates selectable between 24 FPS (cinematic), 30 FPS (broadcast), and 60 FPS (ultra-fluid)',
      'Timeline ruler with millisecond and frame count readouts',
      'Instant playhead scrub with keyboard shortcut stepping (J / K / L and Left / Right arrows)',
      'Snap-to-keyframe magnetic alignment for clean loop synchronization'
    ],
    badge: '60 FPS Engine'
  },
  {
    id: 'rigging',
    icon: Layers,
    eyebrow: 'Character Systems',
    title: 'Hierarchical Character Rigging & Joint Articulation',
    description: 'Transform static vector drawings into living, expressive characters. Connect head, torso, upper limbs, and lower joints in parent-child hierarchies.',
    details: [
      'Parent-child bone articulation links where children follow parent coordinate space',
      'Interactive rotational pivot points that can be placed anywhere on a layer',
      'Visual joint nodes indicating rotation angles and forward kinematics constraints',
      'Multi-layer z-index management for natural overlapping limbs and clothing',
      'Reusable rig templates: copy character walk cycles and poses across scenes'
    ],
    badge: 'Articulated Joints'
  },
  {
    id: 'physics',
    icon: RotateCw,
    eyebrow: 'Physics & Interpolation',
    title: 'Custom Cubic Bezier Easing & Dynamic Motion Curves',
    description: 'Escape robotic linear movement. Dial in natural acceleration curves, physical spring overshoot, and elastic bounce dynamics for lifelike weight.',
    details: [
      'Interactive Cubic Bezier editor with tangent handles and preset curves',
      'Standard easing presets: Linear, Ease In, Ease Out, Ease In-Out, and Smooth Stepped',
      'Physics simulation presets: Bounce Damping, Elastic Spring, and High-Gravity Drop',
      'Real-time velocity curve inspection directly alongside keyframe tracks',
      'Apply easing globally or customize individual keyframe intervals'
    ],
    badge: 'Cubic Bezier'
  },
  {
    id: 'effects',
    icon: Sparkles,
    eyebrow: 'Post-Processing',
    title: 'Stackable Timeline Effects & Dynamic Shaders',
    description: 'Enrich vector artwork with real-time SVG canvas filters. Animate filter properties directly on timeline tracks to create atmospheric depth.',
    details: [
      'Neon Glow & Bloom filter with adjustable radius, color tint, and pulse intensity',
      'Gaussian Blur filter for simulated camera depth of field and motion blurring',
      'Drop Shadow engine with adjustable angle, distance, blur radius, and spread opacity',
      'Color Grading matrix: hue rotation, saturation boost, contrast, and brightness',
      'Every effect parameter can be keyframed alongside transforms'
    ],
    badge: 'SVG Filter Graph'
  },
  {
    id: 'scenes',
    icon: Film,
    eyebrow: 'Storyboarding & Direction',
    title: 'Multi-Scene Sequencing & Story Pacing',
    description: 'Construct full-length animated stories by combining sequential scenes. Manage individual scene durations, camera viewpoints, and transitions.',
    details: [
      'Seamless multi-scene navigation from the scene storyboard panel',
      'Independent canvas dimensions and background color presets per scene',
      'Scene reordering with drag-and-drop sequencing',
      'Shared asset libraries across all scenes in a project',
      'Unified project render compiling all scenes into a single cohesive video'
    ],
    badge: 'Sequencing'
  },
  {
    id: 'ai',
    icon: Wand2,
    eyebrow: 'Generative Intelligence',
    title: 'AI Animate: Prompt-to-Keyframe Motion Generator',
    description: 'Speed up rough blocking and repetitive secondary motion. Describe the movement you need in plain English and let the AI pipeline generate keyframes.',
    details: [
      'Natural language prompting: "Make the character wave excitedly" or "Float like a feather"',
      'Automated keyframe generation placed directly on your selected layer tracks',
      'Non-destructive: every generated keyframe remains 100% editable on the timeline',
      'Style presets for cartoon bounce, slow-motion drift, mechanical jitter, and realistic ease',
      'Integrated with AnimatePro backend token quotas and usage metering'
    ],
    badge: 'AI Pipeline'
  },
  {
    id: 'export',
    icon: Download,
    eyebrow: 'Delivery Engine',
    title: 'High-Resolution Multi-Format Rendering',
    description: 'Export channel-ready master files directly from the browser or through our high-performance background render queue.',
    details: [
      'MP4 Video encoded with industry-standard H.264 for YouTube, TikTok, and Instagram',
      'WebM Video with VP9 alpha transparency for website overlays and game engines',
      'Looped Animated GIF with optimized color palette quantizer for Discord and Slack',
      'Lossless PNG Image Sequence for post-production compositing in After Effects or Premiere',
      'Scalable Vector Graphics (SVG) export for lightweight web animations'
    ],
    badge: 'Multi-Format'
  }
];

export default function FeaturesPage() {
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);

  const LayoutWrapper = isLoggedIn ? AppShell : PublicLayout;

  return (
    <LayoutWrapper>
      {/* Header Banner */}
      <section className="relative overflow-hidden pt-20 pb-20 md:pt-28 md:pb-28 border-b border-ink-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(110,86,255,0.15),transparent)]" />
        <Container className="relative z-10 text-center">
          <span className="inline-block font-display text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-400 mb-3">
            Features & Tooling
          </span>
          <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-3xl mx-auto">
            Every Tool You Need to Animate at 60 FPS
          </h1>
          <p className="mt-5 text-base sm:text-lg text-mist-300 max-w-2xl mx-auto leading-relaxed">
            From skeletal character joint rigs to sub-pixel cubic bezier easing and AI-generated motions, AnimatePro brings studio-grade animation directly to the web.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href={isLoggedIn ? '/editor' : '/signup'}
              className="btn-primary !px-6 !py-2.5 text-xs font-semibold flex items-center gap-2"
            >
              <span>{isLoggedIn ? 'Launch Studio Editor' : 'Start Creating Free'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/pricing"
              className="btn-ghost !px-6 !py-2.5 text-xs font-semibold border border-ink-700"
            >
              View Plan Quotas
            </Link>
          </div>
        </Container>
      </section>

      {/* Feature Pillars Detailed Breakdown */}
      <section className="py-20 md:py-28">
        <Container>
          <div className="space-y-24">
            {FEATURE_PILLARS.map((pillar, idx) => {
              const Icon = pillar.icon;
              const isEven = idx % 2 === 1;

              return (
                <div
                  key={pillar.id}
                  id={pillar.id}
                  className={`grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center ${
                    isEven ? 'lg:flex-row-reverse' : ''
                  }`}
                >
                  {/* Left Column: Text & Features List */}
                  <div className={`lg:col-span-6 space-y-5 ${isEven ? 'lg:order-2' : 'lg:order-1'}`}>
                    <div className="flex items-center gap-2">
                      <div className="rounded-lg bg-brand-500/15 p-2 text-brand-400">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-display text-xs font-semibold uppercase tracking-wider text-brand-400">
                        {pillar.eyebrow}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-mist-100 dark:text-white tracking-tight">
                      {pillar.title}
                    </h2>

                    <p className="text-sm text-mist-300 leading-relaxed">
                      {pillar.description}
                    </p>

                    <ul className="space-y-2.5 pt-2 text-xs text-mist-300">
                      {pillar.details.map((detail) => (
                        <li key={detail} className="flex items-start gap-2.5">
                          <CheckCircle2 className="h-4 w-4 text-ok shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{detail}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="pt-3">
                      <Link
                        href="/editor"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-500 dark:text-brand-300 hover:text-mist-100 transition-colors"
                      >
                        <span>Try this feature in the editor</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* Right Column: Visual Mockup / Feature Card */}
                  <div className={`lg:col-span-6 ${isEven ? 'lg:order-1' : 'lg:order-2'}`}>
                    <div className="rounded-2xl border border-ink-700 bg-ink-900/90 p-5 shadow-xl relative overflow-hidden group">
                      <div className="flex items-center justify-between pb-3 border-b border-ink-800 text-xs text-mist-400">
                        <span className="font-mono text-[11px] text-brand-300">FEATURE SPECIFICATION</span>
                        <span className="rounded bg-brand-500/20 px-2 py-0.5 text-[10px] font-mono text-brand-300">
                          {pillar.badge}
                        </span>
                      </div>

                      {/* Dynamic Graphic Preview Container */}
                      <div className="mt-4 rounded-xl border border-ink-800 bg-ink-950 p-6 min-h-[220px] flex flex-col justify-center items-center text-center">
                        {pillar.id === 'timeline' && (
                          <div className="w-full space-y-4">
                            <div className="flex justify-between text-[11px] font-mono text-mist-400">
                              <span>00:01:00</span>
                              <span className="text-brand-300 font-bold">FRAME 60 (PLAYHEAD)</span>
                              <span>00:04:00</span>
                            </div>
                            <div className="h-2 rounded-full bg-ink-800 relative overflow-hidden">
                              <div className="absolute top-0 bottom-0 left-0 w-1/3 bg-brand-500" />
                            </div>
                            <div className="grid grid-cols-4 gap-2 pt-2 text-[10px] font-mono text-mist-400">
                              <div className="p-2 rounded bg-ink-900 border border-ink-800">Transform X/Y</div>
                              <div className="p-2 rounded bg-ink-900 border border-ink-800">Rotation (deg)</div>
                              <div className="p-2 rounded bg-ink-900 border border-ink-800">Scale Uniform</div>
                              <div className="p-2 rounded bg-ink-900 border border-ink-800">Opacity (%)</div>
                            </div>
                          </div>
                        )}

                        {pillar.id === 'rigging' && (
                          <div className="space-y-3 w-full">
                            <div className="inline-flex items-center gap-2 rounded-lg bg-ink-900 px-3 py-1.5 border border-ink-800 text-xs text-brand-300 font-mono">
                              <span>Root: Torso</span>
                              <span>→</span>
                              <span>Arm</span>
                              <span>→</span>
                              <span>Forearm</span>
                            </div>
                            <p className="text-xs text-mist-400 max-w-sm mx-auto">
                              Parent-child kinematics guarantee that when the torso rotates, connected limbs naturally follow their specified joint pivots.
                            </p>
                          </div>
                        )}

                        {pillar.id === 'physics' && (
                          <div className="space-y-3 w-full">
                            <div className="h-16 flex items-end justify-center gap-3">
                              <div className="w-12 h-14 rounded-t bg-brand-500/30 border-t-2 border-brand-400 flex items-center justify-center text-[10px] text-white">Ease In</div>
                              <div className="w-12 h-16 rounded-t bg-brand-500/60 border-t-2 border-brand-300 flex items-center justify-center text-[10px] text-white">Bezier</div>
                              <div className="w-12 h-10 rounded-t bg-brand-500/30 border-t-2 border-brand-400 flex items-center justify-center text-[10px] text-white">Bounce</div>
                            </div>
                            <span className="text-[11px] font-mono text-mist-400">cubic-bezier(0.25, 0.1, 0.25, 1.0)</span>
                          </div>
                        )}

                        {pillar.id === 'effects' && (
                          <div className="space-y-3 w-full">
                            <div className="flex justify-center gap-4">
                              <span className="px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-semibold shadow-[0_0_15px_rgba(255,176,32,0.3)]">
                                Neon Glow
                              </span>
                              <span className="px-3 py-1.5 rounded-lg border border-brand-500/40 bg-brand-500/10 text-brand-300 text-xs font-semibold backdrop-blur-sm">
                                Gaussian Blur
                              </span>
                              <span className="px-3 py-1.5 rounded-lg border border-ink-700 bg-ink-900 text-mist-300 text-xs font-semibold">
                                Color Matrix
                              </span>
                            </div>
                          </div>
                        )}

                        {pillar.id === 'scenes' && (
                          <div className="flex gap-2 w-full justify-center">
                            <div className="p-3 rounded-lg border border-brand-500/50 bg-ink-900 text-xs font-mono text-white">Scene 01: Intro</div>
                            <div className="p-3 rounded-lg border border-ink-800 bg-ink-900/60 text-xs font-mono text-mist-400">Scene 02: Climax</div>
                            <div className="p-3 rounded-lg border border-ink-800 bg-ink-900/60 text-xs font-mono text-mist-400">Scene 03: Outro</div>
                          </div>
                        )}

                        {pillar.id === 'ai' && (
                          <div className="space-y-2 w-full max-w-sm">
                            <div className="rounded-lg bg-ink-900 border border-ink-800 p-2.5 text-xs text-left font-mono text-mist-300">
                              <span className="text-brand-400 font-bold">&gt; </span>
                              &quot;Animate character bouncing into scene with energetic elastic ease&quot;
                            </div>
                            <span className="text-[11px] text-ok flex items-center justify-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Generated 12 keyframes on timeline
                            </span>
                          </div>
                        )}

                        {pillar.id === 'export' && (
                          <div className="flex flex-wrap justify-center gap-2">
                            <span className="rounded bg-ink-900 border border-ink-700 px-3 py-1 text-xs font-mono text-white">.MP4 (H.264)</span>
                            <span className="rounded bg-ink-900 border border-ink-700 px-3 py-1 text-xs font-mono text-brand-300">.WEBM (Alpha)</span>
                            <span className="rounded bg-ink-900 border border-ink-700 px-3 py-1 text-xs font-mono text-amber-300">.GIF (Looped)</span>
                            <span className="rounded bg-ink-900 border border-ink-700 px-3 py-1 text-xs font-mono text-mist-400">.PNG Sequence</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      {/* Bottom CTA Banner */}
      <section className="py-20 border-t border-ink-800 bg-ink-900/40">
        <Container className="text-center">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-mist-100 dark:text-white">
            Experience the Tools Live in the Studio
          </h2>
          <p className="mt-3 text-sm text-mist-400 max-w-lg mx-auto">
            Test the timeline, drag keyframe diamonds, and build articulated rigs directly in your browser.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href={isLoggedIn ? '/editor' : '/signup'} className="btn-primary !px-6 !py-2.5 text-xs font-semibold">
              {isLoggedIn ? 'Open Studio Editor' : 'Get Started Free'}
            </Link>
            <Link href="/templates" className="btn-ghost !px-6 !py-2.5 text-xs font-semibold border border-ink-700">
              Browse Pre-rigged Templates
            </Link>
          </div>
        </Container>
      </section>
    </LayoutWrapper>
  );
}

