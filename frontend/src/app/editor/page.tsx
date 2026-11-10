'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  ArrowRight, 
  Clock, 
  ExternalLink, 
  Film, 
  FolderOpen, 
  LayoutTemplate, 
  Monitor, 
  Plus, 
  Smartphone, 
  Sparkles, 
  Square 
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { Logo } from '@/components/Logo';
import { HeaderProfile } from '@/components/HeaderProfile';
import { NewProjectModal, ProjectCard, RATIOS } from '@/components/ProjectParts';
import { PageLoader, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const PRESET_ICONS = {
  '16:9': Monitor,
  '9:16': Smartphone,
  '1:1': Square,
  '4:5': Film,
} as const;

function EditorEmptyStateContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode');
  const qc = useQueryClient();
  const { user, ready, orgId, orgs } = useAuth();
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [creatingPreset, setCreatingPreset] = useState<string | null>(null);

  // Authentication check
  useEffect(() => {
    if (ready && !user) {
      router.replace(mode ? `/login?next=/editor?mode=${mode}` : '/login?next=/editor');
    }
  }, [ready, user, router, mode]);

  // Fetch recent projects
  const { data: projects, isLoading: projectsLoading } = useQuery({
    queryKey: ['projects', 'recent', orgId],
    queryFn: () => api.projects.list({ limit: 6, isArchived: false, isTemplate: false }),
    enabled: Boolean(ready && user && orgId),
  });

  // When user is authenticated, redirect directly into the Dashboard Studio Workspace
  useEffect(() => {
    if (ready && user) {
      router.replace(`/dashboard?studio=${mode || 'canvas'}`);
    }
  }, [ready, user, mode, router]);

  // Fast direct project creation mutation
  const createMutation = useMutation({
    mutationFn: (params?: { name?: string; canvasWidth?: number; canvasHeight?: number }) => {
      return api.projects.create({
        name: params?.name || 'Untitled Project',
        canvasWidth: params?.canvasWidth || 1920,
        canvasHeight: params?.canvasHeight || 1080,
        frameRate: 30,
        durationMs: 10000,
        backgroundColor: '#FFFFFF',
      });
    },
    onSuccess: (newProject) => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success(`Created "${newProject.name}"`);
      router.push(mode ? `/editor/${newProject.id}?mode=${mode}` : `/editor/${newProject.id}`);
    },
    onError: (err) => {
      setCreatingPreset(null);
      toast.error(errMsg(err));
    },
  });

  const handleQuickCreate = (ratioId?: string) => {
    if (createMutation.isPending) return;
    if (ratioId) {
      setCreatingPreset(ratioId);
      const r = RATIOS.find((item) => item.id === ratioId) || RATIOS[0];
      createMutation.mutate({
        name: `${r.label.split(' ')[0]} Animation`,
        canvasWidth: r.w,
        canvasHeight: r.h,
      });
    } else {
      setCreatingPreset('default');
      createMutation.mutate();
    }
  };

  const currentOrg = orgs.find((o) => o.id === orgId);
  const isBusy = createMutation.isPending;

  return (
    <div className="min-h-screen flex flex-col bg-ink-950 text-mist-100">
      {/* Studio Top Navigation Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-ink-800 bg-ink-900/90 px-4 sm:px-6 backdrop-blur">
        <div className="flex items-center gap-4">
          <Logo href="/dashboard" size={26} />
          <span className="hidden sm:inline-block h-4 w-px bg-ink-700" />
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-mist-400">
            <span className="text-mist-500">Workspace:</span>
            <span className="font-medium text-mist-100 truncate max-w-[160px]">{currentOrg?.name ?? 'Studio'}</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-mist-300 hover:text-mist-100 transition-colors"
          >
            Dashboard
          </Link>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-mist-300 hover:text-mist-100 transition-colors"
          >
            All Projects
          </Link>
          <div className="h-4 w-px bg-ink-700" />
          <HeaderProfile />
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 space-y-12">
        {/* Hero Section: "Let's Get Started" */}
        <section className="relative overflow-hidden rounded-2xl border border-ink-800 bg-gradient-to-br from-ink-900 via-ink-900/70 to-brand-950/30 p-6 sm:p-10 shadow-2xl">
          {/* Subtle decorative glow */}
          <div className="absolute right-0 top-0 -mr-16 -mt-16 h-72 w-72 rounded-full bg-brand-500/10 blur-3xl pointer-events-none" />

          <div className="max-w-2xl relative z-10 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-300">
              <Sparkles className="h-3.5 w-3.5 text-brand-400" />
              <span>AnimatePro Studio Editor</span>
            </div>

            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl text-mist-100">
              Let&apos;s Get Started
            </h1>

            <p className="text-base text-mist-300 leading-relaxed">
              Create a new 2D animation project with keyframes, rigged characters, and timeline effects, or pick up where you left off from your recent work.
            </p>

            {/* Main Action Buttons */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleQuickCreate()}
                disabled={isBusy}
                className="btn-primary !px-5 !py-2.5 text-sm font-semibold shadow-lg shadow-brand-500/20 flex items-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                {isBusy && creatingPreset === 'default' ? <Spinner /> : <Plus className="h-4 w-4" />}
                <span>Create New Project</span>
              </button>

              <button
                type="button"
                onClick={() => setCustomModalOpen(true)}
                disabled={isBusy}
                className="btn-ghost !px-4 !py-2.5 text-sm font-medium border border-ink-700 hover:border-ink-600 hover:bg-ink-800"
              >
                Custom Dimensions…
              </button>

              <Link
                href="/projects"
                className="btn-ghost !px-4 !py-2.5 text-sm font-medium text-mist-300 hover:text-mist-100 flex items-center gap-1.5"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Open Existing Projects</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Quick Canvas Presets */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-mist-100">Choose a Canvas Preset</h2>
              <p className="text-xs text-mist-400">Launch directly into the editor with preconfigured aspect ratios</p>
            </div>
            <Link
              href="/templates"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-300 hover:text-brand-200 transition-colors"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              <span>Browse Template Library &rarr;</span>
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {RATIOS.map((preset) => {
              const Icon = PRESET_ICONS[preset.id as keyof typeof PRESET_ICONS] || Monitor;
              const isPresetBusy = isBusy && creatingPreset === preset.id;

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleQuickCreate(preset.id)}
                  disabled={isBusy}
                  className="group flex flex-col items-start rounded-xl border border-ink-800 bg-ink-900/60 p-4 text-left transition-all hover:border-brand-500/60 hover:bg-ink-850 hover:shadow-lg disabled:opacity-50"
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="rounded-lg bg-ink-800 p-2.5 text-mist-300 group-hover:bg-brand-500/20 group-hover:text-brand-300 transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-[11px] font-mono text-mist-500 group-hover:text-mist-400">
                      {preset.w} × {preset.h}
                    </span>
                  </div>

                  <h3 className="mt-3 font-semibold text-sm text-mist-100 group-hover:text-brand-300 transition-colors">
                    {preset.label}
                  </h3>

                  <div className="mt-2 flex w-full items-center justify-between text-xs text-mist-400">
                    <span>
                      {preset.id === '16:9' ? 'YouTube / Desktop' : 
                       preset.id === '9:16' ? 'Reels / Shorts / TikTok' : 
                       preset.id === '1:1' ? 'Social Square' : 'Instagram Portrait'}
                    </span>
                    <span className="font-medium text-brand-400 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                      {isPresetBusy ? <Spinner /> : <>Start &rarr;</>}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent Projects Section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-brand-400" />
              <h2 className="font-display text-lg font-semibold text-mist-100">Recent Projects</h2>
            </div>
            {projects && projects.length > 0 && (
              <Link
                href="/projects"
                className="text-xs font-medium text-mist-400 hover:text-mist-100 transition-colors"
              >
                View all ({projects.length}) &rarr;
              </Link>
            )}
          </div>

          {projectsLoading ? (
            <div className="py-8">
              <PageLoader />
            </div>
          ) : !projects || projects.length === 0 ? (
            /* Friendly Empty State */
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-700/80 bg-ink-900/40 p-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ink-800 text-mist-400 border border-ink-700">
                <FolderOpen className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-mist-100">
                No projects in this workspace yet
              </h3>
              <p className="mt-1.5 max-w-sm text-xs text-mist-400 leading-relaxed">
                Your workspace is ready. Click the button below to create your very first 2D animation project.
              </p>
              <button
                type="button"
                onClick={() => handleQuickCreate()}
                disabled={isBusy}
                className="btn-primary mt-5 !px-5 !py-2 text-xs font-semibold flex items-center gap-2"
              >
                {isBusy && creatingPreset === 'default' ? <Spinner /> : <Plus className="h-3.5 w-3.5" />}
                <span>Create Your First Project</span>
              </button>
            </div>
          ) : (
            /* Grid of Recent Projects */
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.slice(0, 6).map((project) => (
                <ProjectCard key={project.id} p={project} />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* New Project Custom Modal */}
      <NewProjectModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
      />
    </div>
  );
}

export default function EditorEmptyState() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-ink-950">
          <PageLoader />
        </div>
      }
    >
      <EditorEmptyStateContent />
    </Suspense>
  );
}
