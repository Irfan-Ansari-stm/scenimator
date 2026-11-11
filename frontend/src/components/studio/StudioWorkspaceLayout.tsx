'use client';

import { useEffect, useState, useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Film,
  Layers,
  UserCheck,
  Sliders,
  Volume2,
  Video,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Repeat,
  Save,
  Plus,
  Copy,
  FolderOpen,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Download,
  Settings,
  Maximize2,
  Undo2,
  Redo2,
  Share2,
  Eye,
  Check,
  Link as LinkIcon,
  Keyboard,
  HelpCircle
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useEditor } from '@/lib/editorStore';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Spinner, Modal, Field } from '@/components/ui';
import { ExportModal } from '@/components/editor/ExportModal';
import { NewProjectModal } from '@/components/ProjectParts';
import { SceneView } from '@/components/editor/SceneView';
import type { Project } from '@/lib/types';

export const STUDIO_MODULES = [
  { id: 'canvas', href: '/studio/canvas', label: 'Studio Canvas', icon: Film, shortDesc: 'Visual canvas & objects' },
  { id: 'timeline', href: '/studio/timeline', label: 'Timeline & Keyframes', icon: Layers, shortDesc: 'Keyframes, tracks & easing' },
  { id: 'character-rigging', href: '/studio/character-rigging', label: 'Character Rigging Lab', icon: UserCheck, shortDesc: 'Bones, FK/IK & poses' },
  { id: 'scene-camera', href: '/studio/scene-camera', label: 'Scene & Camera Manager', icon: Sliders, shortDesc: 'Cinematic framing & multi-scenes' },
  { id: 'audio', href: '/studio/audio', label: 'Audio & Voice Tracks', icon: Volume2, shortDesc: 'Voiceover, SFX & audio sync' },
  { id: 'render-queue', href: '/studio/render-queue', label: 'Export & Render Queue', icon: Video, shortDesc: 'Production renders & downloads' },
] as const;

export function StudioWorkspaceLayout({
  activeModule,
  children,
}: {
  activeModule: 'canvas' | 'timeline' | 'character-rigging' | 'scene-camera' | 'audio' | 'render-queue';
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { orgId, user } = useAuth();
  const s = useEditor();

  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Settings form states
  const [projName, setProjName] = useState('');
  const [canvasW, setCanvasW] = useState(1920);
  const [canvasH, setCanvasH] = useState(1080);
  const [projFps, setProjFps] = useState(30);
  const [projDuration, setProjDuration] = useState(10);
  const [projBg, setProjBg] = useState('#FFFFFF');

  // Load project list
  const projectsQuery = useQuery({
    queryKey: ['projects', 'studio-layout', orgId],
    queryFn: () => api.projects.list({ limit: 40, isArchived: false, isTemplate: false }),
    enabled: !!orgId,
  });

  const projects = projectsQuery.data || [];

  // Determine active project ID from URL query or store or first available project
  const requestedProjectId = searchParams.get('projectId');

  useEffect(() => {
    if (!orgId) return;

    if (requestedProjectId && s.project?.id !== requestedProjectId) {
      s.load(requestedProjectId);
      return;
    }

    if (!s.project && projects.length > 0) {
      const targetId = requestedProjectId || projects[0].id;
      s.load(targetId);
    }
  }, [requestedProjectId, s.project?.id, projects, orgId]);

  // Sync settings modal fields when project loads
  useEffect(() => {
    if (s.project) {
      setProjName(s.project.name);
      setCanvasW(s.project.canvas_width);
      setCanvasH(s.project.canvas_height);
      setProjFps(s.project.frame_rate);
      setProjDuration(Math.round(s.project.duration_ms / 1000));
      setProjBg(s.project.background_color);
    }
  }, [s.project]);

  // Duplicate Project Mutation
  const duplicateMutation = useMutation({
    mutationFn: async () => {
      if (!s.project) throw new Error('No project selected');
      return api.studio.duplicateProject(s.project.id, { name: `${s.project.name} (Copy)` });
    },
    onSuccess: (copy) => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success(`Project duplicated: ${copy.name}`);
      router.push(`${pathname}?projectId=${copy.id}`);
      s.load(copy.id);
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to duplicate project');
    },
  });

  // Save Settings Mutation
  const saveSettingsMutation = useMutation({
    mutationFn: async () => {
      if (!s.project) return;
      return s.updateProject({
        name: projName,
        canvasWidth: canvasW,
        canvasHeight: canvasH,
        frameRate: projFps,
        durationMs: projDuration * 1000,
        backgroundColor: projBg,
      });
    },
    onSuccess: () => {
      setSettingsOpen(false);
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Project settings updated');
    },
  });

  // Calculate playback times
  const totalDurationMs = s.scenes.find((x) => x.id === s.sceneId)?.duration_ms ?? s.project?.duration_ms ?? 10000;
  const fps = s.project?.frame_rate || 30;
  const currentFrame = Math.round((s.time / 1000) * fps);
  const totalFrames = Math.round((totalDurationMs / 1000) * fps);

  // Playhead interval clock
  useEffect(() => {
    if (!s.playing) return;
    let last = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const delta = (now - last) * s.speed;
      last = now;
      const nextTime = s.time + delta;

      if (nextTime >= totalDurationMs) {
        if (s.loop) {
          s.setTime(nextTime % totalDurationMs);
          frameId = requestAnimationFrame(tick);
        } else {
          s.setTime(totalDurationMs);
          s.setPlaying(false);
        }
      } else {
        s.setTime(nextTime);
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [s.playing, s.time, s.speed, s.loop, totalDurationMs]);

  // Global Studio Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = /INPUT|TEXTAREA|SELECT/.test(target.tagName) || target.isContentEditable;
      if (isInput) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Undo: Ctrl+Z
      if (mod && !e.shiftKey && key === 'z') {
        e.preventDefault();
        s.undo();
      }
      // Redo: Ctrl+Shift+Z or Ctrl+Y
      else if ((mod && e.shiftKey && key === 'z') || (mod && key === 'y')) {
        e.preventDefault();
        s.redo();
      }
      // Save: Ctrl+S
      else if (mod && key === 's') {
        e.preventDefault();
        s.updateProject({});
        toast.success('Project saved');
      }
      // Duplicate: Ctrl+D
      else if (mod && key === 'd') {
        e.preventDefault();
        if (s.selectedId) {
          s.duplicateObject(s.selectedId);
        }
      }
      // Copy: Ctrl+C
      else if (mod && key === 'c') {
        if (s.selectedId) {
          e.preventDefault();
          s.copy();
          toast.info('Object copied to clipboard');
        }
      }
      // Paste: Ctrl+V
      else if (mod && key === 'v') {
        e.preventDefault();
        s.paste();
      }
      // Play/Pause: Space
      else if (e.code === 'Space') {
        e.preventDefault();
        s.setPlaying(!s.playing);
      }
      // Frame back / forward: ArrowLeft / ArrowRight
      else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        s.stepFrame(e.shiftKey ? -5 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        s.stepFrame(e.shiftKey ? 5 : 1);
      }
      // Home / End: jump to start / end
      else if (e.key === 'Home') {
        e.preventDefault();
        s.setTime(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        s.setTime(totalDurationMs);
      }
      // Delete / Backspace: remove selected keyframes or object
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (s.selectedKfs.length > 0) {
          e.preventDefault();
          s.removeKfs(s.selectedKfs);
        } else if (s.selectedId) {
          e.preventDefault();
          s.removeObject(s.selectedId);
        }
      }
      // Escape: deselect
      else if (e.key === 'Escape') {
        s.select(null);
      }
      // Question mark (?): toggle shortcuts help modal
      else if (e.key === '?' && !mod) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [s, totalDurationMs]);

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-ink-950 text-mist-100 overflow-hidden">
      {/* 1. TOP STUDIO COMMAND BAR */}
      <header className="shrink-0 border-b border-ink-800 bg-ink-900/90 px-4 py-2.5 backdrop-blur-md z-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Project Selector & Context */}
          <div className="flex items-center gap-3">
            <div className="relative">
              <button
                onClick={() => setProjectPickerOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-800 px-3 py-1.5 text-xs font-semibold text-mist-100 hover:border-brand-500/50 hover:bg-ink-750 transition"
                title="Switch active animation project"
              >
                <FolderOpen className="h-3.5 w-3.5 text-brand-400" />
                <span className="max-w-[180px] truncate">{s.project ? s.project.name : 'Select Project...'}</span>
                <ChevronDown className="h-3 w-3 text-mist-400" />
              </button>

              {/* Project Dropdown Menu */}
              {projectPickerOpen && (
                <div
                  className="absolute left-0 mt-1.5 w-72 rounded-xl border border-ink-700 bg-ink-900 p-2 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-100"
                  onClick={() => setProjectPickerOpen(false)}
                >
                  <div className="flex items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-mist-400 border-b border-ink-800">
                    <span>Active Projects</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setNewProjectOpen(true);
                        setProjectPickerOpen(false);
                      }}
                      className="text-brand-400 hover:text-brand-300 font-medium"
                    >
                      + New Project
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto py-1 space-y-0.5">
                    {projects.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          router.push(`${pathname}?projectId=${p.id}`);
                          s.load(p.id);
                        }}
                        className={cn(
                          'w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition flex items-center justify-between',
                          s.project?.id === p.id
                            ? 'bg-brand-500/20 text-brand-300 font-semibold'
                            : 'text-mist-300 hover:bg-ink-800 hover:text-mist-100'
                        )}
                      >
                        <span className="truncate">{p.name}</span>
                        <span className="text-[10px] text-mist-500 font-mono shrink-0 ml-2">
                          {p.canvas_width}×{p.canvas_height}
                        </span>
                      </button>
                    ))}
                    {projects.length === 0 && (
                      <p className="px-3 py-4 text-center text-xs text-mist-500">No projects yet. Create one!</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Project Specs Tag */}
            {s.project && (
              <div className="hidden sm:flex items-center gap-2 text-[11px] text-mist-400 border-l border-ink-800 pl-3">
                <span className="font-mono bg-ink-800/80 px-2 py-0.5 rounded border border-ink-700/60">
                  {s.project.canvas_width}×{s.project.canvas_height}
                </span>
                <span className="font-mono bg-ink-800/80 px-2 py-0.5 rounded border border-ink-700/60">
                  {fps} FPS
                </span>
                <span className="font-mono bg-ink-800/80 px-2 py-0.5 rounded border border-ink-700/60">
                  {(totalDurationMs / 1000).toFixed(1)}s
                </span>
              </div>
            )}
          </div>

          {/* Center: Six Module Navigation Links */}
          <nav className="flex items-center gap-1 rounded-lg bg-ink-950 p-1 border border-ink-800 overflow-x-auto max-w-full">
            {STUDIO_MODULES.map((mod) => {
              const Icon = mod.icon;
              const isActive = activeModule === mod.id;
              const targetUrl = s.project ? `${mod.href}?projectId=${s.project.id}` : mod.href;

              return (
                <Link
                  key={mod.id}
                  href={targetUrl}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition shrink-0',
                    isActive
                      ? 'bg-brand-500 text-white shadow-md shadow-brand-500/20 font-semibold'
                      : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
                  )}
                  title={mod.shortDesc}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{mod.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Autosave Status, Actions & Export */}
          <div className="flex items-center gap-2">
            {/* Save Status Indicator */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-ink-950 border border-ink-800 text-[11px] font-mono">
              {s.save === 'saving' ? (
                <>
                  <Spinner className="h-3 w-3 text-amber-400" />
                  <span className="text-amber-400">Saving...</span>
                </>
              ) : s.save === 'error' ? (
                <>
                  <AlertCircle className="h-3 w-3 text-rose-400" />
                  <span className="text-rose-400">Save failed</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  <span className="text-mist-400 hidden sm:inline">Autosaved</span>
                </>
              )}
            </div>

            {/* Undo / Redo Actions */}
            <div className="hidden sm:flex items-center gap-1 border-r border-ink-800 pr-2">
              <button
                onClick={() => s.undo()}
                disabled={s.past.length === 0}
                className="p-1.5 rounded-lg border border-ink-700 bg-ink-800 text-mist-300 hover:text-mist-100 hover:bg-ink-700 disabled:opacity-40 transition"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => s.redo()}
                disabled={s.future.length === 0}
                className="p-1.5 rounded-lg border border-ink-700 bg-ink-800 text-mist-300 hover:text-mist-100 hover:bg-ink-700 disabled:opacity-40 transition"
                title="Redo (Ctrl+Shift+Z)"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Preview Button */}
            <button
              onClick={() => setPreviewOpen(true)}
              disabled={!s.project}
              className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-ink-700 bg-ink-800 text-mist-300 hover:text-mist-100 hover:bg-ink-700 disabled:opacity-40 transition text-xs font-medium"
              title="Full Preview Modal"
            >
              <Eye className="h-3.5 w-3.5 text-brand-400" />
              <span>Preview</span>
            </button>

            {/* Share Button */}
            <button
              onClick={() => setShareOpen(true)}
              disabled={!s.project}
              className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-ink-700 bg-ink-800 text-mist-300 hover:text-mist-100 hover:bg-ink-700 disabled:opacity-40 transition text-xs font-medium"
              title="Share Project"
            >
              <Share2 className="h-3.5 w-3.5 text-cyan-400" />
              <span>Share</span>
            </button>

            {/* Quick Actions: Shortcuts, Duplicate & Settings */}
            <button
              onClick={() => setShortcutsOpen(true)}
              className="p-1.5 rounded-lg border border-ink-700 bg-ink-800 text-mist-300 hover:text-mist-100 hover:bg-ink-700 transition"
              title="Keyboard Shortcuts (?)"
            >
              <Keyboard className="h-3.5 w-3.5 text-brand-300" />
            </button>

            <button
              onClick={() => duplicateMutation.mutate()}
              disabled={duplicateMutation.isPending || !s.project}
              className="p-1.5 rounded-lg border border-ink-700 bg-ink-800 text-mist-300 hover:text-mist-100 hover:bg-ink-700 disabled:opacity-50 transition"
              title="Duplicate Project"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              disabled={!s.project}
              className="p-1.5 rounded-lg border border-ink-700 bg-ink-800 text-mist-300 hover:text-mist-100 hover:bg-ink-700 disabled:opacity-50 transition"
              title="Project Settings (Canvas, FPS, Duration)"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            {/* Render / Export Button */}
            <button
              onClick={() => setExportOpen(true)}
              disabled={!s.project}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-brand-500 to-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg shadow-brand-500/25 hover:from-brand-400 hover:to-indigo-500 transition disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export & Render</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. MAIN ACTIVE MODULE VIEWPORT */}
      <main className="min-h-0 flex-1 relative overflow-hidden bg-ink-950">
        {s.loading ? (
          <div className="flex h-full items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <Spinner className="h-8 w-8 text-brand-400" />
              <p className="text-xs text-mist-400">Loading Animation Studio workspace...</p>
            </div>
          </div>
        ) : s.error ? (
          <div className="flex h-full items-center justify-center p-8">
            <div className="max-w-md rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
              <AlertCircle className="mx-auto h-8 w-8 text-rose-400 mb-2" />
              <h3 className="text-sm font-semibold text-rose-200">Failed to load project</h3>
              <p className="mt-1 text-xs text-rose-300/80">{s.error}</p>
              <button
                onClick={() => projects[0] && s.load(projects[0].id)}
                className="btn-sm btn-subtle mt-4"
              >
                Load Default Project
              </button>
            </div>
          </div>
        ) : (
          children
        )}
      </main>

      {/* 3. SHARED BOTTOM PLAYBACK BAR */}
      <footer className="shrink-0 border-t border-ink-800 bg-ink-900/95 px-4 py-2 backdrop-blur-md z-20">
        <div className="flex items-center justify-between gap-4">
          {/* Transport Controls */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => s.setTime(0)}
              className="p-1.5 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100 transition"
              title="Jump to Start (Home)"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={() => s.stepFrame(-1)}
              className="px-2 py-1 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100 text-xs font-mono transition"
              title="Previous Frame (Left Arrow)"
            >
              -1f
            </button>
            <button
              onClick={() => s.setPlaying(!s.playing)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white hover:bg-brand-400 shadow-md shadow-brand-500/20 transition mx-1"
              title={s.playing ? 'Pause (Space)' : 'Play (Space)'}
            >
              {s.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
            </button>
            <button
              onClick={() => {
                s.setPlaying(false);
                s.setTime(0);
              }}
              className="p-1.5 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100 transition"
              title="Stop"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => s.stepFrame(1)}
              className="px-2 py-1 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100 text-xs font-mono transition"
              title="Next Frame (Right Arrow)"
            >
              +1f
            </button>
            <button
              onClick={() => s.setTime(totalDurationMs)}
              className="p-1.5 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100 transition"
              title="Jump to End (End)"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              onClick={() => s.setLoop(!s.loop)}
              className={cn(
                'p-1.5 rounded transition ml-1',
                s.loop ? 'bg-brand-500/20 text-brand-400' : 'text-mist-400 hover:bg-ink-800 hover:text-mist-100'
              )}
              title={s.loop ? 'Looping enabled' : 'Loop playback'}
            >
              <Repeat className="h-4 w-4" />
            </button>
          </div>

          {/* Time & Frame Counter */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5 rounded-md bg-ink-950 px-2.5 py-1 border border-ink-800 font-mono text-xs">
              <span className="text-mist-400">FRAME</span>
              <span className="text-brand-300 font-bold tabular-nums">{currentFrame}</span>
              <span className="text-ink-600">/</span>
              <span className="text-mist-500 tabular-nums">{totalFrames}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-md bg-ink-950 px-2.5 py-1 border border-ink-800 font-mono text-xs">
              <span className="text-mist-400">TIME</span>
              <span className="text-brand-300 font-bold tabular-nums">{(s.time / 1000).toFixed(2)}s</span>
              <span className="text-ink-600">/</span>
              <span className="text-mist-500 tabular-nums">{(totalDurationMs / 1000).toFixed(2)}s</span>
            </div>
          </div>

          {/* Playhead Scrubber Range */}
          <div className="flex-1 max-w-xl mx-2 flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={totalDurationMs}
              step={10}
              value={s.time}
              onChange={(e) => s.setTime(Number(e.target.value))}
              className="w-full h-1.5 bg-ink-800 rounded-lg appearance-none cursor-pointer accent-brand-500 focus:outline-none"
            />
          </div>

          {/* Playback Speed selector */}
          <div className="flex items-center gap-1 text-xs">
            <span className="text-mist-500 text-[11px] mr-1 hidden lg:inline">Speed:</span>
            {[0.5, 1, 1.5, 2].map((spd) => (
              <button
                key={spd}
                onClick={() => s.setSpeed(spd)}
                className={cn(
                  'px-1.5 py-0.5 rounded text-[11px] font-mono transition',
                  s.speed === spd
                    ? 'bg-brand-500/20 text-brand-300 font-semibold'
                    : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800'
                )}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* New Project Modal */}
      {newProjectOpen && (
        <NewProjectModal
          open={newProjectOpen}
          onClose={() => setNewProjectOpen(false)}
        />
      )}

      {/* Export Modal */}
      {exportOpen && s.project && (
        <ExportModal
          open={exportOpen}
          onClose={() => setExportOpen(false)}
        />
      )}

      {/* Project Settings Modal */}
      {settingsOpen && s.project && (
        <Modal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          title="Project Settings"
        >
          <div className="space-y-4">
            <p className="text-xs text-mist-400 -mt-2">
              Configure canvas aspect ratio, framerate, and timing for this animation project.
            </p>
            <Field label="Project Name">
              <input
                className="field"
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
                placeholder="My Animation"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Canvas Width (px)">
                <input
                  type="number"
                  className="field"
                  value={canvasW}
                  onChange={(e) => setCanvasW(Number(e.target.value))}
                />
              </Field>
              <Field label="Canvas Height (px)">
                <input
                  type="number"
                  className="field"
                  value={canvasH}
                  onChange={(e) => setCanvasH(Number(e.target.value))}
                />
              </Field>
            </div>

            {/* Quick aspect ratio presets */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-mist-400">Presets:</span>
              <button
                type="button"
                className="btn-xs btn-subtle"
                onClick={() => {
                  setCanvasW(1920);
                  setCanvasH(1080);
                }}
              >
                16:9 (1080p)
              </button>
              <button
                type="button"
                className="btn-xs btn-subtle"
                onClick={() => {
                  setCanvasW(1080);
                  setCanvasH(1920);
                }}
              >
                9:16 (Shorts)
              </button>
              <button
                type="button"
                className="btn-xs btn-subtle"
                onClick={() => {
                  setCanvasW(1080);
                  setCanvasH(1080);
                }}
              >
                1:1 (Square)
              </button>
              <button
                type="button"
                className="btn-xs btn-subtle"
                onClick={() => {
                  setCanvasW(3840);
                  setCanvasH(2160);
                }}
              >
                4K UHD
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Frame Rate (FPS)">
                <select
                  className="field"
                  value={projFps}
                  onChange={(e) => setProjFps(Number(e.target.value))}
                >
                  <option value={24}>24 FPS (Cinematic)</option>
                  <option value={30}>30 FPS (Standard)</option>
                  <option value={60}>60 FPS (Ultra Smooth)</option>
                </select>
              </Field>
              <Field label="Total Duration (seconds)">
                <input
                  type="number"
                  min={1}
                  max={600}
                  className="field"
                  value={projDuration}
                  onChange={(e) => setProjDuration(Number(e.target.value))}
                />
              </Field>
            </div>

            <Field label="Background Color">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  className="h-9 w-12 rounded cursor-pointer border border-ink-700 bg-transparent"
                  value={projBg}
                  onChange={(e) => setProjBg(e.target.value)}
                />
                <input
                  className="field font-mono text-xs uppercase"
                  value={projBg}
                  onChange={(e) => setProjBg(e.target.value)}
                />
              </div>
            </Field>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="btn-subtle"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => saveSettingsMutation.mutate()}
                disabled={saveSettingsMutation.isPending}
                className="btn-primary"
              >
                {saveSettingsMutation.isPending ? 'Saving...' : 'Apply Settings'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Share Modal */}
      {shareOpen && s.project && (
        <Modal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          title="Share Project"
        >
          <div className="space-y-4">
            <p className="text-xs text-mist-400 -mt-2">
              Share this animation project with your organization team members or copy the direct studio link.
            </p>

            <Field label="Direct Project Link">
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  className="field text-xs font-mono select-all bg-ink-950"
                  value={typeof window !== 'undefined' ? `${window.location.origin}/studio/canvas?projectId=${s.project.id}` : ''}
                />
                <button
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      navigator.clipboard.writeText(`${window.location.origin}/studio/canvas?projectId=${s.project!.id}`);
                      setCopiedLink(true);
                      toast.success('Project link copied to clipboard!');
                      setTimeout(() => setCopiedLink(false), 2000);
                    }
                  }}
                  className="btn-sm btn-primary shrink-0 gap-1.5"
                >
                  {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </Field>

            <div className="rounded-lg bg-ink-950/70 p-3 border border-ink-800 text-xs space-y-1 text-mist-300">
              <div className="font-semibold text-mist-100 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Workspace Collaboration
              </div>
              <p className="text-[11px] text-mist-400">
                All members in your current workspace have view and edit permissions according to their assigned RBAC role.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={() => setShareOpen(false)} className="btn-subtle">
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Live Full Preview Modal */}
      {previewOpen && s.project && (
        <Modal
          open={previewOpen}
          onClose={() => {
            setPreviewOpen(false);
            s.setPlaying(false);
          }}
          title={`Preview: ${s.project.name}`}
          wide
        >
          <div className="space-y-4">
            <div className="relative aspect-video w-full rounded-xl bg-ink-950 border border-ink-800 overflow-hidden flex items-center justify-center">
              <SceneView interactive={false} scale={Math.min(720 / s.project.canvas_width, 400 / s.project.canvas_height)} assetMap={{}} />
            </div>

            {/* Playback Controls inside Preview */}
            <div className="flex items-center justify-between gap-3 bg-ink-900/90 p-2.5 rounded-xl border border-ink-800">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => s.setPlaying(!s.playing)}
                  className="btn-sm btn-primary gap-1"
                >
                  {s.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{s.playing ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  onClick={() => {
                    s.setPlaying(false);
                    s.setTime(0);
                  }}
                  className="btn-sm btn-subtle"
                >
                  <Square className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex-1 max-w-md mx-2">
                <input
                  type="range"
                  min={0}
                  max={totalDurationMs}
                  step={10}
                  value={s.time}
                  onChange={(e) => s.setTime(Number(e.target.value))}
                  className="w-full h-1.5 bg-ink-800 rounded-lg appearance-none cursor-pointer accent-brand-500"
                />
              </div>

              <div className="font-mono text-xs text-mist-300">
                {(s.time / 1000).toFixed(2)}s / {(totalDurationMs / 1000).toFixed(2)}s
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Keyboard Shortcuts Cheatsheet Modal */}
      {shortcutsOpen && (
        <Modal
          open={shortcutsOpen}
          onClose={() => setShortcutsOpen(false)}
          title="Animation Studio Keyboard Shortcuts"
        >
          <div className="space-y-4">
            <p className="text-xs text-mist-400 -mt-2">
              Accelerate your animation workflow with industry standard hotkeys.
            </p>

            <div className="space-y-3">
              {/* Playback & Navigation */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-brand-400 mb-2">
                  Playback & Navigation
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Play / Pause</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Space</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Step ±1 Frame</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">← / →</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Step ±5 Frames</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Shift + ← / →</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Jump to Start / End</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Home / End</kbd>
                  </div>
                </div>
              </div>

              {/* Editing & Objects */}
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-brand-400 mb-2">
                  Editing & Objects
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Undo Action</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Ctrl + Z</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Redo Action</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Ctrl + Shift + Z</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Copy Selected</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Ctrl + C</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Paste Object</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Ctrl + V</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Duplicate</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Ctrl + D</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Delete Object/Keyframe</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Del / Backspace</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Save Project</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Ctrl + S</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-ink-950 border border-ink-800">
                    <span className="text-mist-300">Deselect / Cancel</span>
                    <kbd className="px-2 py-0.5 rounded bg-ink-800 border border-ink-700 font-mono text-[10px] text-brand-300">Esc</kbd>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="btn-sm btn-subtle"
              >
                Close (Esc)
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
