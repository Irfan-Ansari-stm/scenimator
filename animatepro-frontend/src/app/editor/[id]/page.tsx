'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Plus, X } from 'lucide-react';
import { useQueries } from '@tanstack/react-query';
import { Canvas } from '@/components/editor/Canvas';
import { Timeline } from '@/components/editor/Timeline';
import { TopBar } from '@/components/editor/TopBar';
import { LeftPanel } from '@/components/editor/LeftPanel';
import { PropertiesPanel } from '@/components/editor/PropertiesPanel';
import { AnimatePanel } from '@/components/editor/AnimatePanel';
import { EffectsPanel } from '@/components/editor/EffectsPanel';
import { AiPanel } from '@/components/editor/AiPanel';
import { ExportModal } from '@/components/editor/ExportModal';
import { CommentsPanel, PublishTemplateModal, VersionsModal } from '@/components/editor/SidePanels';
import { SceneView } from '@/components/editor/SceneView';
import { NewProjectModal } from '@/components/ProjectParts';
import { Modal, PageLoader } from '@/components/ui';
import { useEditor } from '@/lib/editorStore';
import { useUI } from '@/lib/uiStore';
import { useAuth, canEdit } from '@/lib/auth';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

const RTABS = [['properties', 'Properties'], ['animate', 'Animate'], ['effects', 'Effects'], ['ai', 'AI Animate'], ['comments', 'Comments']] as const;
const SHORTCUTS = [['Space', 'Play / pause'], ['Ctrl/⌘ Z', 'Undo'], ['Ctrl/⌘ Shift Z', 'Redo'], ['Ctrl/⌘ C / X / V', 'Copy / cut / paste'], ['Ctrl/⌘ D', 'Duplicate'], ['Delete', 'Delete selection'], ['← / →', 'Step one frame'], ['Home / End', 'Jump to start / end'], ['K', 'Add keyframe on selection (X position)'], ['0', 'Fit canvas'], ['Esc', 'Deselect / close preview'], ['?', 'Show shortcuts']];

export default function EditorPage() {
  const { id } = useParams<{ id: string }>(); const router = useRouter(); const s = useEditor(); const ui = useUI(); const { ready, user } = useAuth(); const role = useAuth((a) => a.role)();
  const [exp, setExp] = useState(false), [ver, setVer] = useState(false), [tpl, setTpl] = useState(false), [nw, setNw] = useState(false), [keys, setKeys] = useState(false);
  useEffect(() => { if (ready && !user) router.replace(`/login?next=/editor/${id}`); }, [ready, user, router, id]);
  useEffect(() => { if (ready && user) s.load(id); /* eslint-disable-next-line */ }, [ready, user, id]);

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

  // keyboard shortcuts
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable) return; const st = useEditor.getState(); const mod = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase(); const fps = st.project?.frame_rate ?? 30;
      if (e.key === ' ') { e.preventDefault(); st.setPlaying(!st.playing); }
      else if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); } else if (mod && k === 'y') { e.preventDefault(); st.redo(); }
      else if (mod && k === 'c') { if (st.selectedKfs.length) st.copyKfs(); else st.copy(); } else if (mod && k === 'x') { e.preventDefault(); st.cut(); }
      else if (mod && k === 'v') { e.preventDefault(); st.clipboardKfs.length && !st.clipboardObj ? st.pasteKfs() : st.paste(); } else if (mod && k === 'd') { e.preventDefault(); st.duplicateObject(); }
      else if (mod && k === 's') { e.preventDefault(); st.updateProject({}); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (st.selectedKfs.length) st.removeKfs(st.selectedKfs); else if (st.selectedId) st.removeObject(st.selectedId); }
      else if (e.key === 'ArrowLeft') st.setTime(st.time - 1000 / fps); else if (e.key === 'ArrowRight') st.setTime(st.time + 1000 / fps);
      else if (e.key === 'Home') st.setTime(0); else if (e.key === 'End') st.setTime(st.scenes.find((x) => x.id === st.sceneId)?.duration_ms ?? 10000);
      else if (k === 'k' && st.selectedId) st.addKeyframeHere(st.selectedId, 'position_x'); else if (e.key === '0') ui.set({ zoom: 'fit' }); else if (e.key === 'Escape') { if (ui.preview) ui.set({ preview: false }); else st.select(null); } else if (e.key === '?') setKeys(true);
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [ui]);

  if (!ready || !user || s.loading) return <div className="flex h-screen items-center justify-center"><PageLoader /></div>;
  if (s.error || !s.project) return <div className="flex h-screen flex-col items-center justify-center gap-3"><p className="text-bad">{s.error || 'Project not found'}</p><button className="btn-primary" onClick={() => router.push('/projects')}>Back to projects</button></div>;
  const readOnly = !canEdit(role);

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <TopBar onExport={() => setExp(true)} onVersions={() => setVer(true)} onTemplate={() => setTpl(true)} onNew={() => setNw(true)} onPreview={() => { s.setTime(0); s.setPlaying(true); ui.set({ preview: true }); }} onShortcuts={() => setKeys(true)} />
      {readOnly && <p className="bg-key-500/10 px-4 py-1 text-center text-xs text-key-400">You have view-only access to this workspace. Changes may be rejected by the server.</p>}
      <div className="flex min-h-0 flex-1">
        {ui.left && <LeftPanel />}
        <div className="flex min-w-0 flex-1 flex-col">
          <Canvas assetMap={assetMap} />
          {ui.timeline && (
            <div className="h-[290px] shrink-0">
              <div className="flex h-8 items-center gap-1 border-t border-ink-700 bg-ink-900 px-2 text-xs">
                {s.scenes.map((sc) => <div key={sc.id} className={cn('group flex items-center rounded-t px-2 py-1', sc.id === s.sceneId ? 'bg-ink-700' : 'text-mist-500 hover:bg-ink-800')}>
                  <button onClick={() => s.loadScene(sc.id)} onDoubleClick={() => { const n = prompt('Rename scene', sc.name); if (n) s.updateScene(sc.id, { name: n }); }}>{sc.name}</button>
                  {sc.id === s.sceneId && <button className="ml-2 text-mist-500 hover:text-white" title="Scene length (seconds)" onClick={() => { const n = prompt('Scene length in seconds', String(sc.duration_ms / 1000)); if (n && +n > 0) s.updateScene(sc.id, { durationMs: Math.round(+n * 1000) }); }}>{sc.duration_ms / 1000}s</button>}
                  {s.scenes.length > 1 && <button className="ml-1 hidden text-mist-700 hover:text-bad group-hover:block" aria-label={`Delete ${sc.name}`} onClick={() => confirm(`Delete ${sc.name}?`) && s.removeScene(sc.id)}><X className="h-3 w-3" /></button>}
                  {sc.id === s.sceneId && s.scenes.length > 1 && <span className="ml-1 flex"><button disabled={sc.position === 0} className="px-0.5 disabled:opacity-30" aria-label="Move scene earlier" onClick={() => s.updateScene(sc.id, { position: sc.position - 1 })}>‹</button><button disabled={sc.position === s.scenes.length - 1} className="px-0.5 disabled:opacity-30" aria-label="Move scene later" onClick={() => s.updateScene(sc.id, { position: sc.position + 1 })}>›</button></span>}
                </div>)}
                <button className="rounded p-1 hover:bg-ink-700" onClick={() => s.addScene()} aria-label="Add scene"><Plus className="h-3.5 w-3.5" /></button>
              </div>
              <div className="h-[calc(100%-32px)]"><Timeline /></div>
            </div>)}
        </div>
        {ui.right && (
          <aside className="flex w-[300px] shrink-0 flex-col border-l border-ink-700 bg-ink-900">
            <div className="flex border-b border-ink-700" role="tablist">{RTABS.map(([k, l]) => <button key={k} role="tab" aria-selected={ui.rightTab === k} onClick={() => ui.set({ rightTab: k })} className={cn('flex-1 px-1 py-2.5 text-[11px] font-medium', ui.rightTab === k ? 'border-b-2 border-brand-400 text-white' : 'text-mist-500 hover:text-white')}>{l}</button>)}</div>
            <div className="min-h-0 flex-1 overflow-y-auto">{ui.rightTab === 'properties' && <PropertiesPanel />}{ui.rightTab === 'animate' && <AnimatePanel />}{ui.rightTab === 'effects' && <EffectsPanel />}{ui.rightTab === 'ai' && <AiPanel />}{ui.rightTab === 'comments' && <CommentsPanel />}</div>
          </aside>)}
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
