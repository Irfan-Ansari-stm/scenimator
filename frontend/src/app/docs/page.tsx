'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Command, 
  BookOpen, 
  FileCode, 
  Layers, 
  Sliders, 
  RotateCw, 
  Film, 
  Terminal, 
  Search, 
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Check
} from 'lucide-react';
import { PublicLayout } from '@/components/marketing/PublicLayout';
import { AppShell } from '@/components/AppShell';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { id: 'quickstart', label: 'Quick Start Guide' },
  { id: 'shortcuts', label: 'Keyboard Shortcuts' },
  { id: 'rigging', label: 'Character Rigging & Joints' },
  { id: 'physics', label: 'Easing Curves & Physics' },
  { id: 'effects', label: 'SVG Effects & Shaders' },
  { id: 'api', label: 'Developer API & Webhooks' },
];

const SHORTCUTS = [
  { key: 'Space', action: 'Play / Pause', desc: 'Toggle real-time 60 FPS playback' },
  { key: '← / →', action: 'Step 1 Frame', desc: 'Nudge the playhead one frame left or right' },
  { key: 'Home / End', action: 'Jump Start / End', desc: 'Move playhead to frame 0 or end of active scene' },
  { key: 'K', action: 'Insert Keyframe', desc: 'Add diamond keyframe on active transform track' },
  { key: 'Ctrl + D', action: 'Duplicate Layer', desc: 'Clone the selected layer, pivots, and rig' },
  { key: 'Ctrl + Z', action: 'Undo', desc: 'Revert the last canvas, keyframe, or rig action' },
  { key: 'Ctrl + Y', action: 'Redo', desc: 'Re-apply previously undone studio action' },
  { key: 'Delete / Backspace', action: 'Delete Selection', desc: 'Remove selected layer or highlighted keyframe' },
  { key: 'Ctrl + 0', action: 'Fit to Screen', desc: 'Center and scale the canvas to fill the viewport' },
  { key: 'Shift + Drag', action: 'Constrain Angle', desc: 'Snap rotation angles to 15-degree increments' },
  { key: 'Ctrl + J', action: 'AI Generator', desc: 'Open the natural language animation prompt assistant' },
  { key: '?', action: 'Shortcuts Cheat Sheet', desc: 'Toggle the in-studio quick reference modal' },
];

export default function DocsPage() {
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);
  const LayoutWrapper = isLoggedIn ? AppShell : PublicLayout;

  const [activeTab, setActiveTab] = useState('quickstart');

  return (
    <LayoutWrapper>
      <section className="relative overflow-hidden pt-16 pb-12 md:pt-24 md:pb-16 border-b border-ink-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(110,86,255,0.14),transparent)]" />
        <Container className="relative z-10 text-center">
          <span className="inline-block font-display text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-400 mb-3">
            Documentation & Studio Reference
          </span>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-3xl mx-auto">
            AnimatePro Handbook & API
          </h1>
          <p className="mt-4 text-sm sm:text-base text-mist-300 max-w-xl mx-auto leading-relaxed">
            Everything you need to master 60 FPS keyframing, skeletal character rigging, physics easing curves, and automated video render pipelines.
          </p>
        </Container>
      </section>

      {/* Docs Body with Navigation Tabs */}
      <section className="py-12 md:py-16">
        <Container>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Sidebar Navigation */}
            <aside className="lg:col-span-3 sticky top-24 rounded-2xl border border-ink-800 bg-ink-900/60 p-4 space-y-1">
              <span className="text-[10px] font-mono font-semibold uppercase text-mist-500 px-3 pb-2 block border-b border-ink-800">
                Studio Documentation
              </span>
              {SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveTab(sec.id)}
                  className={cn(
                    'w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    activeTab === sec.id
                      ? 'bg-brand-500/20 text-brand-600 dark:text-brand-300 font-semibold'
                      : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800'
                  )}
                >
                  {sec.label}
                </button>
              ))}

              <div className="pt-4 mt-4 border-t border-ink-800 px-3">
                <Link
                  href="/editor"
                  className="btn-primary w-full justify-center !py-2 text-xs font-semibold"
                >
                  Open Studio
                </Link>
              </div>
            </aside>

            {/* Main Content Area */}
            <main className="lg:col-span-9 space-y-10">
              {/* Tab 1: Quickstart */}
              {activeTab === 'quickstart' && (
                <div className="panel p-6 sm:p-8 space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-mist-100">Studio Quick Start Guide</h2>
                    <p className="mt-2 text-xs text-mist-400 leading-relaxed">
                      Learn the fundamentals of creating, staging, and exporting animations in under five minutes.
                    </p>
                  </div>

                  <div className="space-y-4 text-xs text-mist-300 leading-relaxed">
                    <div className="p-4 rounded-xl border border-ink-800 bg-ink-950 space-y-2">
                      <h3 className="font-bold text-mist-100 text-sm">1. Canvas Dimensions & Scene Setup</h3>
                      <p>
                        When creating a new project in the editor, choose your canvas aspect ratio: 16:9 (1920×1080) for widescreen desktop or YouTube video, 9:16 (1080×1920) for Instagram Reels or TikTok, 1:1 for square social posts, or 4:5 for portrait feeds.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl border border-ink-800 bg-ink-950 space-y-2">
                      <h3 className="font-bold text-mist-100 text-sm">2. Adding Layers and Articulation Rigs</h3>
                      <p>
                        Use the Left Tools panel to add vector shapes, paths, text labels, or imported SVG assets. Organize layers with the Layers list. Place rotational pivot points by dragging the center crosshair to joints like shoulders or elbows.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl border border-ink-800 bg-ink-950 space-y-2">
                      <h3 className="font-bold text-mist-100 text-sm">3. Dropping Keyframe Diamonds</h3>
                      <p>
                        Move the playhead to any frame and change layer properties (Position X/Y, Rotation, Scale, Opacity). A diamond keyframe is automatically inserted on that property track. Press <kbd className="px-1.5 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[11px] text-mist-100">Space</kbd> to preview the animation in real time.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl border border-ink-800 bg-ink-950 space-y-2">
                      <h3 className="font-bold text-mist-100 text-sm">4. Exporting Video Master Files</h3>
                      <p>
                        Click the Export button on the top right. Choose your format: MP4 (H.264) for maximum compatibility, WebM for transparent alpha animations on websites, or animated GIF for social loops.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Keyboard Shortcuts */}
              {activeTab === 'shortcuts' && (
                <div id="shortcuts" className="panel p-6 sm:p-8 space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-mist-100">Keyboard Shortcuts Reference</h2>
                    <p className="mt-2 text-xs text-mist-400">
                      Master hotkeys to navigate the timeline and edit keyframes without lifting your hands from the keyboard.
                    </p>
                  </div>

                  <div className="rounded-xl border border-ink-800 overflow-hidden">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-ink-800 bg-ink-900/80 text-mist-400">
                          <th className="py-3 px-4 font-semibold">Hotkey</th>
                          <th className="py-3 px-4 font-semibold">Action</th>
                          <th className="py-3 px-4 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink-800/60">
                        {SHORTCUTS.map((s) => (
                          <tr key={s.key} className="hover:bg-ink-900/40">
                            <td className="py-3 px-4 font-mono">
                              <kbd className="px-2 py-1 rounded bg-ink-800 border border-ink-700 text-brand-300 font-semibold shadow-xs">
                                {s.key}
                              </kbd>
                            </td>
                            <td className="py-3 px-4 font-semibold text-mist-100">{s.action}</td>
                            <td className="py-3 px-4 text-mist-400">{s.desc}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 3: Rigging */}
              {activeTab === 'rigging' && (
                <div className="panel p-6 sm:p-8 space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-mist-100">Character Rigging & Joint Articulation</h2>
                    <p className="mt-2 text-xs text-mist-400">
                      Build parent-child bone articulation hierarchies for organic character poses and fluid locomotion.
                    </p>
                  </div>

                  <div className="space-y-4 text-xs text-mist-300 leading-relaxed">
                    <p>
                      In AnimatePro, every layer can act as a parent or child in a skeletal hierarchy. When a parent node rotates or translates, all linked children preserve their local offset relative to the parent’s coordinate space.
                    </p>
                    <div className="p-4 rounded-xl bg-ink-950 border border-ink-800 space-y-2">
                      <span className="font-mono text-brand-500 dark:text-brand-300 font-bold block text-[11px]">Parent-Child Linking Example:</span>
                      <pre className="font-mono text-[11px] text-mist-400 overflow-x-auto p-2 bg-ink-900 rounded">
{`Torso (Root Body)
 ├── Head (Pivot: Neck joint)
 ├── Upper Arm L (Pivot: Shoulder joint)
 │    └── Forearm & Hand L (Pivot: Elbow joint)
 └── Upper Arm R (Pivot: Shoulder joint)
      └── Forearm & Hand R (Pivot: Elbow joint)`}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Physics & Easing */}
              {activeTab === 'physics' && (
                <div className="panel p-6 sm:p-8 space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-mist-100">Easing Curves & Motion Physics</h2>
                    <p className="mt-2 text-xs text-mist-400">
                      Fine-tune acceleration, friction, and bounce dynamics using the Cubic Bezier inspector.
                    </p>
                  </div>

                  <div className="space-y-4 text-xs text-mist-300 leading-relaxed">
                    <p>
                      AnimatePro uses standardized mathematical cubic bezier curves <code className="font-mono text-brand-500 dark:text-brand-300">cubic-bezier(x1, y1, x2, y2)</code> for velocity interpolation between keyframe timestamps.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div className="p-3 rounded-lg bg-ink-950 border border-ink-800">
                        <span className="font-bold text-mist-100 block">Linear</span>
                        <span className="font-mono text-[11px] text-mist-400">(0.0, 0.0, 1.0, 1.0)</span>
                        <p className="mt-1 text-[11px] text-mist-500">Constant velocity with zero acceleration.</p>
                      </div>
                      <div className="p-3 rounded-lg bg-ink-950 border border-ink-800">
                        <span className="font-bold text-mist-100 block">Ease In-Out</span>
                        <span className="font-mono text-[11px] text-mist-400">(0.42, 0.0, 0.58, 1.0)</span>
                        <p className="mt-1 text-[11px] text-mist-500">Gradual startup accelerating into smooth deceleration.</p>
                      </div>
                      <div className="p-3 rounded-lg bg-ink-950 border border-ink-800">
                        <span className="font-bold text-mist-100 block">Spring Elastic</span>
                        <span className="font-mono text-[11px] text-brand-500 dark:text-brand-300">(0.68, -0.55, 0.27, 1.55)</span>
                        <p className="mt-1 text-[11px] text-mist-500">Snappy overshoot that oscillates back into resting position.</p>
                      </div>
                      <div className="p-3 rounded-lg bg-ink-950 border border-ink-800">
                        <span className="font-bold text-mist-100 block">Bounce Decay</span>
                        <span className="font-mono text-[11px] text-amber-500 dark:text-amber-300">Physics Simulation</span>
                        <p className="mt-1 text-[11px] text-mist-500">Simulates physical gravity impacts and rebounds.</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 5: SVG Effects */}
              {activeTab === 'effects' && (
                <div className="panel p-6 sm:p-8 space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-mist-100">Stackable Timeline Effects</h2>
                    <p className="mt-2 text-xs text-mist-400">
                      Layer real-time hardware-accelerated SVG filter graphs on any timeline track.
                    </p>
                  </div>

                  <div className="space-y-4 text-xs text-mist-300 leading-relaxed">
                    <p>
                      All effects in AnimatePro compile down to native SVG filter specifications. Each parameter can be assigned keyframes on the timeline ruler to dynamically animate bloom intensity, blur radius, or color shifts.
                    </p>
                    <ul className="space-y-2">
                      <li className="flex items-start gap-2">
                        <Check className="h-4 w-4 text-ok shrink-0 mt-0.5" />
                        <span><strong>Neon Glow / Bloom:</strong> Adds radial luminescence around vector strokes.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="h-4 w-4 text-ok shrink-0 mt-0.5" />
                        <span><strong>Gaussian Blur:</strong> Creates camera depth-of-field and focus transitions.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="h-4 w-4 text-ok shrink-0 mt-0.5" />
                        <span><strong>Drop Shadow:</strong> Casts realistic directional shadows with blur and opacity controls.</span>
                      </li>
                    </ul>
                  </div>
                </div>
              )}

              {/* Tab 6: API */}
              {activeTab === 'api' && (
                <div id="api" className="panel p-6 sm:p-8 space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-mist-100">Developer REST API & Webhooks</h2>
                    <p className="mt-2 text-xs text-mist-400">
                      Automate video generation, fetch project data, and integrate AnimatePro into CI/CD pipelines.
                    </p>
                  </div>

                  <div className="space-y-4 text-xs text-mist-300 leading-relaxed">
                    <p>
                      Authenticate all API requests by providing your API key or Bearer token in the <code className="font-mono text-brand-300">Authorization</code> header.
                    </p>
                    <div className="p-4 rounded-xl bg-ink-950 border border-ink-800 space-y-2">
                      <span className="font-mono text-[11px] text-brand-300 font-semibold block">Core Endpoints:</span>
                      <pre className="font-mono text-[11px] text-mist-400 overflow-x-auto p-2 bg-ink-900 rounded space-y-1">
GET    /api/v1/projects            # List user projects
POST   /api/v1/projects            # Create a new project
GET    /api/v1/projects/:id        # Fetch project with scenes
POST   /api/v1/projects/:id/duplicate # Duplicate a template
GET    /api/v1/billing/plans       # List available subscription tiers
POST   /api/v1/ai/generate         # Generate keyframes from text prompt
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </main>
          </div>
        </Container>
      </section>
    </LayoutWrapper>
  );
}

