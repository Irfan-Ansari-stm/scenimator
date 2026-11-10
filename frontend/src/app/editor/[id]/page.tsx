'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Plus, X } from 'lucide-react';
import { useQueries } from '@tanstack/react-query';
import { Canvas } from '@/components/editor/Canvas';
import { Timeline } from '@/components/editor/Timeline';
import { TopBar } from '@/components/editor/TopBar';
import { LeftPanel } from '@/components/editor/LeftPanel';
import { PropertiesPanel } from '@/components/editor/PropertiesPanel';
import { AnimatePanel } from '@/components/editor/AnimatePanel';
import { EffectsPanel } from '@/components/editor/EffectsPanel';
import { AiPanel } from '@/components/editor/AiPanel';
import { RiggingLab } from '@/components/editor/RiggingLab';
import { CameraManager } from '@/components/editor/CameraManager';
import { AudioStudio } from '@/components/editor/AudioStudio';
import { ExportModal } from '@/components/editor/ExportModal';
import { PublishTemplateModal, VersionsModal } from '@/components/editor/SidePanels';
import { SceneView } from '@/components/editor/SceneView';
import { ResizeHandle } from '@/components/editor/ResizeHandle';
import { NewProjectModal } from '@/components/ProjectParts';
import { Modal, PageLoader } from '@/components/ui';
import { useEditor } from '@/lib/editorStore';
import { useUI, PANEL_DEFAULTS, PANEL_LIMITS } from '@/lib/uiStore';
import { useAuth, canEdit } from '@/lib/auth';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

const RTABS = [
  ['properties', 'Properties'],
  ['animate', 'Animate'],
  ['rigging', 'Rigging'],
  ['camera', 'Camera'],
  ['audio', 'Audio'],
  ['effects', 'Effects'],
  ['ai', 'AI Animate'],
] as const;
const SHORTCUTS = [
  ['Space', 'Play / pause'],
  ['Ctrl/⌘ Z', 'Undo'],
  ['Ctrl/⌘ Shift Z', 'Redo'],
  ['Ctrl/⌘ C / X / V', 'Copy / cut / paste'],
  ['Ctrl/⌘ D', 'Duplicate'],
  ['Ctrl/⌘ G', 'Group selected objects'],
  ['Ctrl/⌘ Shift G', 'Ungroup selection'],
  ['Delete', 'Delete selection'],
  ['← / →', 'Step one frame'],
  ['Home / End', 'Jump to start / end'],
  ['K', 'Add keyframe on selection (X position)'],
  ['0', 'Fit canvas'],
  ['Esc', 'Deselect / close preview'],
  ['?', 'Show shortcuts'],
];

function EditorPageContent() {
  const { id } = useParams<{ id: string }>(); const router = useRouter(); const searchParams = useSearchParams(); const s = useEditor(); const ui = useUI(); const { ready, user } = useAuth(); const role = useAuth((a) => a.role)();
  const [exp, setExp] = useState(false), [ver, setVer] = useState(false), [tpl, setTpl] = useState(false), [nw, setNw] = useState(false), [keys, setKeys] = useState(false);
  useEffect(() => { if (ready && !user) router.replace(`/login?next=/editor/${id}`); }, [ready, user, router, id]);
  useEffect(() => { if (ready && user) s.load(id); /* eslint-disable-next-line */ }, [ready, user, id]);

  // Sync studio mode from query parameters (?mode=rigging / timeline / scenes / audio)
  useEffect(() => {
    const mode = searchParams.get('mode');
    if (mode && ['canvas', 'timeline', 'rigging', 'scenes', 'audio'].includes(mode)) {
      ui.setStudioMode(mode as any);
    }
  }, [searchParams]);

  // Viewport tracking for dynamic panel constraints
  const [viewport, setViewport] = useState({ width: 1440, height: 900 });
  useEffect(() => {
    const handleResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const maxAssetBrowserWidth = Math.max(
    PANEL_LIMITS.assetBrowser.min,
    Math.min(
      PANEL_LIMITS.assetBrowser.max,
      viewport.width - (ui.left ? ui.leftNavWidth : 0) - (ui.right ? ui.propertiesPanelWidth : 0) - 340
    )
  );

  const maxPropertiesWidth = Math.max(
    PANEL_LIMITS.propertiesPanel.min,
    Math.min(
      PANEL_LIMITS.propertiesPanel.max,
      viewport.width - (ui.left ? ui.leftNavWidth + ui.assetBrowserWidth : 0) - 340
    )
  );

  const maxTimelineHeight = Math.max(
    PANEL_LIMITS.timeline.min,
    Math.min(PANEL_LIMITS.timeline.max, viewport.height - 240)
  );

  // asset lookup for images / rigged character art
  const assetIds = useMemo(() => [...new Set(s.objects.map((o) => o.asset_id).filter(Boolean) as string[])], [s.objects]);
  const assetQs = useQueries({ queries: assetIds.map((aid) => ({ queryKey: ['asset', aid], queryFn: () => api.assets.get(aid), staleTime: 300_000 })) });
  const assetMap = useMemo(() => Object.fromEntries(assetQs.filter((q) => q.data).map((q) => [q.data!.id, q.data])), [assetQs]);

  // playback clock
  const raf = useRef(0);
  useEffect(() => {
    if (!s.playing) return; let last = performance.now();
    const total = () => { const st = useEditor.getState(); return st.scenes.find((x) => x.id === st.sceneId)?.duration_ms ?? st.project?.duration_ms ?? 10000; };
    const f = (now: number) => { const st = useEditor.getState(); const dt = (now - last) * st.speed; last = now; let t = st.time + dt; const T = total();
      if (t >= T) { if (st.loop) t = t % T; else { st.setTime(T); st.setPlaying(false); return; } } st.setTime(t); raf.current = requestAnimationFrame(f); };
    if (useEditor.getState().time >= total() - 5) useEditor.getState().setTime(0);
    raf.current = requestAnimationFrame(f); return () => cancelAnimationFrame(raf.current);
  }, [s.playing]);

  // audio playback synchronization
  const audioElementsRef = useRef<Record<string, HTMLAudioElement>>({});
  useEffect(() => {
    const audioObjs = s.objects.filter((o) => o.object_type === 'audio' && o.properties?.src);
    const elements = audioElementsRef.current;

    // Clean up removed audio elements
    Object.keys(elements).forEach((id) => {
      if (!audioObjs.some((o) => o.id === id)) {
        elements[id].pause();
        delete elements[id];
      }
    });

    // Sync active audio objects
    audioObjs.forEach((o) => {
      const src = o.properties?.src as string;
      const vol = typeof o.properties?.volume === 'number' ? o.properties.volume : 1;
      const muted = Boolean(o.properties?.muted) || !o.is_visible || (s.soloId ? s.soloId !== o.id : false);
      const isLoop = Boolean(o.properties?.loop);

      let el = elements[o.id];
      if (!el || el.src !== src) {
        if (el) el.pause();
        el = new Audio(src);
        elements[o.id] = el;
      }

      el.volume = Math.max(0, Math.min(1, vol));
      el.muted = muted;
      el.loop = isLoop;
      el.playbackRate = s.speed || 1;

      if (s.playing) {
        const targetSec = s.time / 1000;
        if (Math.abs(el.currentTime - targetSec) > 0.15) {
          el.currentTime = targetSec;
        }
        if (el.paused) {
          el.play().catch(() => {});
        }
      } else {
        if (!el.paused) {
          el.pause();
        }
        el.currentTime = s.time / 1000;
      }
    });

    return () => {
      if (!s.playing) {
        Object.values(elements).forEach((el) => {
          if (!el.paused) el.pause();
        });
      }
    };
  }, [s.objects, s.playing, s.time, s.speed, s.soloId]);

  // keyboard shortcuts
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable) return; const st = useEditor.getState(); const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase(); const fps = st.project?.frame_rate ?? 30;
      if (e.key === ' ') { e.preventDefault(); st.setPlaying(!st.playing); }
      else if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); } else if (mod && k === 'y') { e.preventDefault(); st.redo(); }
      else if (mod && k === 'c') { if (st.selectedKfs.length) st.copyKfs(); else st.copy(); } else if (mod && k === 'x') { e.preventDefault(); st.cut(); }
      else if (mod && k === 'v') { e.preventDefault(); st.clipboardKfs.length && !st.clipboardObj ? st.pasteKfs() : st.paste(); } else if (mod && k === 'd') { e.preventDefault(); st.duplicateObject(); }
      else if (mod && k === 'g') { e.preventDefault(); if (e.shiftKey) st.ungroup(); else st.groupSelected(); }
      else if (mod && k === 's') { e.preventDefault(); st.updateProject({}); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (st.selectedKfs.length) st.removeKfs(st.selectedKfs); else if (st.selectedId) st.removeObject(st.selectedId); }
      else if (e.key === 'ArrowLeft') st.stepFrame(-1); else if (e.key === 'ArrowRight') st.stepFrame(1);
      else if (e.key === 'Home') st.setTime(0); else if (e.key === 'End') st.setTime(st.scenes.find((x) => x.id === st.sceneId)?.duration_ms ?? 10000);
      else if (k === 'k' && st.selectedId) st.addKeyframeHere(st.selectedId, 'position_x'); else if (e.key === '0') ui.set({ zoom: 'fit' }); else if (e.key === 'Escape') { if (ui.preview) ui.set({ preview: false }); else st.select(null); } else if (e.key === '?') setKeys(true);
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [ui]);

  if (!ready || !user || s.loading) return <div className="flex h-screen items-center justify-center"><PageLoader /></div>;
  if (s.error || !s.project) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-ink-950 p-6 text-center">
        <div className="w-full max-w-md rounded-2xl border border-ink-800 bg-ink-900 p-8 shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-bad/10 text-bad mb-4">
            <X className="h-6 w-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-white mb-2">Project Not Found</h2>
          <p className="text-sm text-mist-400 mb-6">
            {s.error || 'The requested project could not be found or you do not have permission to view it.'}
          </p>
          <div className="flex flex-col gap-2.5">
            <button className="btn-primary w-full" onClick={() => router.push('/editor')}>
              Open Studio (New Project)
            </button>
            <button className="btn-ghost w-full border border-ink-700" onClick={() => router.push('/projects')}>
              Back to Projects
            </button>
          </div>
        </div>
      </div>
    );
  }
  const readOnly = !canEdit(role);

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <TopBar onExport={() => setExp(true)} onVersions={() => setVer(true)} onTemplate={() => setTpl(true)} onNew={() => setNw(true)} onPreview={() => { s.setTime(0); s.setPlaying(true); ui.set({ preview: true }); }} onShortcuts={() => setKeys(true)} />
      {readOnly && <p className="bg-key-500/10 px-4 py-1 text-center text-xs text-key-400">You have view-only access to this workspace. Changes may be rejected by the server.</p>}
      <div className="flex min-h-0 flex-1 relative overflow-hidden">
        {/* LEFT SIDEBAR (Icon Nav + Asset Browser) */}
        {ui.left && (
          <div
            style={{ width: ui.leftNavWidth + ui.assetBrowserWidth + 9 }}
            className="flex shrink-0 h-full overflow-hidden"
          >
            <LeftPanel />
          </div>
        )}

        {/* Separator between Asset Browser and Central Canvas */}
        {ui.left ? (
          <ResizeHandle
            id="handle-asset-browser"
            direction="horizontal"
            currentSize={ui.assetBrowserWidth}
            minSize={PANEL_LIMITS.assetBrowser.min}
            maxSize={maxAssetBrowserWidth}
            defaultSize={PANEL_DEFAULTS.assetBrowserWidth}
            onResize={(w) => ui.set({ assetBrowserWidth: w })}
            onReset={() => ui.set({ assetBrowserWidth: PANEL_DEFAULTS.assetBrowserWidth })}
            onToggleCollapse={() => ui.set({ left: false })}
            showCollapseButton
            label="Asset Browser Width"
          />
        ) : (
          <button
            type="button"
            onClick={() => ui.set({ left: true })}
            className="absolute left-0 top-1/2 z-40 -translate-y-1/2 flex h-10 w-4 items-center justify-center rounded-r bg-ink-800 border-y border-r border-ink-600 text-mist-400 hover:text-white hover:bg-brand-500 shadow-md transition-colors"
            title="Expand library panel"
          >
            <ChevronRight className="h-3 w-3" />
          </button>
        )}

        {/* CENTRAL CANVAS & TIMELINE */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden relative">
          <Canvas assetMap={assetMap} />

          {/* Separator between Canvas and Timeline */}
          {ui.timeline ? (
            <ResizeHandle
              id="handle-timeline"
              direction="vertical"
              reverse // Dragging up increases height
              currentSize={ui.timelineHeight}
              minSize={PANEL_LIMITS.timeline.min}
              maxSize={maxTimelineHeight}
              defaultSize={PANEL_DEFAULTS.timelineHeight}
              onResize={(h) => ui.set({ timelineHeight: h })}
              onReset={() => ui.set({ timelineHeight: PANEL_DEFAULTS.timelineHeight })}
              onToggleCollapse={() => ui.set({ timeline: false })}
              showCollapseButton
              label="Timeline Height"
            />
          ) : (
            <button
              type="button"
              onClick={() => ui.set({ timeline: true })}
              className="absolute bottom-0 left-1/2 z-40 -translate-x-1/2 flex h-4 w-12 items-center justify-center rounded-t bg-ink-800 border-x border-t border-ink-600 text-mist-400 hover:text-white hover:bg-brand-500 shadow-md transition-colors"
              title="Expand timeline panel"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
          )}

          {ui.timeline && (
            <div
              style={{ height: ui.timelineHeight }}
              className="shrink-0 border-t border-ink-700 overflow-hidden"
            >
              <Timeline />
            </div>
          )}
        </div>

        {/* Separator between Canvas and Right Properties Panel */}
        {ui.right ? (
          <ResizeHandle
            id="handle-properties"
            direction="horizontal"
            reverse // Dragging left increases width
            currentSize={ui.propertiesPanelWidth}
            minSize={PANEL_LIMITS.propertiesPanel.min}
            maxSize={maxPropertiesWidth}
            defaultSize={PANEL_DEFAULTS.propertiesPanelWidth}
            onResize={(w) => ui.set({ propertiesPanelWidth: w })}
            onReset={() => ui.set({ propertiesPanelWidth: PANEL_DEFAULTS.propertiesPanelWidth })}
            onToggleCollapse={() => ui.set({ right: false })}
            showCollapseButton
            label="Properties Inspector Width"
          />
        ) : (
          <button
            type="button"
            onClick={() => ui.set({ right: true })}
            className="absolute right-0 top-1/2 z-40 -translate-y-1/2 flex h-10 w-4 items-center justify-center rounded-l bg-ink-800 border-y border-l border-ink-600 text-mist-400 hover:text-white hover:bg-brand-500 shadow-md transition-colors"
            title="Expand properties inspector"
          >
            <ChevronLeft className="h-3 w-3" />
          </button>
        )}

        {/* RIGHT PROPERTIES PANEL */}
        {ui.right && (
          <aside
            style={{ width: ui.propertiesPanelWidth }}
            className="flex shrink-0 flex-col border-l border-ink-700 bg-ink-900 overflow-hidden"
          >
            <div className="flex border-b border-ink-700 shrink-0" role="tablist">
              {RTABS.map(([k, l]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={ui.rightTab === k}
                  onClick={() => ui.set({ rightTab: k })}
                  className={cn(
                    'flex-1 px-1 py-2.5 text-[11px] font-medium transition-colors',
                    ui.rightTab === k
                      ? 'border-b-2 border-brand-400 text-white'
                      : 'text-mist-500 hover:text-white'
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {ui.rightTab === 'properties' && <PropertiesPanel />}
              {ui.rightTab === 'animate' && <AnimatePanel />}
              {ui.rightTab === 'rigging' && <RiggingLab />}
              {ui.rightTab === 'camera' && <CameraManager />}
              {ui.rightTab === 'audio' && <AudioStudio />}
              {ui.rightTab === 'effects' && <EffectsPanel />}
              {ui.rightTab === 'ai' && <AiPanel />}
            </div>
          </aside>
        )}
      </div>

      {ui.preview && (
        <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black/95 p-6">
          <button className="absolute right-4 top-4 rounded-full bg-ink-700 p-2" onClick={() => { s.setPlaying(false); ui.set({ preview: false }); }} aria-label="Close preview"><X className="h-5 w-5" /></button>
          <div className="max-h-[80vh] max-w-full overflow-hidden"><SceneView interactive={false} scale={Math.min((window.innerWidth - 80) / s.project.canvas_width, (window.innerHeight * 0.8) / s.project.canvas_height)} assetMap={assetMap} /></div>
          <div className="mt-4 flex items-center gap-3"><button className="btn-primary" onClick={() => s.setPlaying(!s.playing)}>{s.playing ? 'Pause' : 'Play'}</button><input type="range" className="w-80" min={0} max={s.scenes.find((x) => x.id === s.sceneId)?.duration_ms ?? 10000} value={s.time} onChange={(e) => s.setTime(+e.target.value)} aria-label="Scrub" /></div>
        </div>)}
      <ExportModal open={exp} onClose={() => setExp(false)} /><VersionsModal open={ver} onClose={() => setVer(false)} /><PublishTemplateModal open={tpl} onClose={() => setTpl(false)} /><NewProjectModal open={nw} onClose={() => setNw(false)} />
      <Modal open={keys} onClose={() => setKeys(false)} title="Keyboard shortcuts"><dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">{SHORTCUTS.map(([k, d]) => <div key={k} className="contents"><dt><kbd className="rounded bg-ink-700 px-1.5 py-0.5 text-xs">{k}</kbd></dt><dd className="text-mist-300">{d}</dd></div>)}</dl></Modal>
    </div>
  );
}

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-ink-950">
          <PageLoader />
        </div>
      }
    >
      <EditorPageContent />
    </Suspense>
  );
}
