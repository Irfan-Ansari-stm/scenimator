'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AudioLines, Folder, LayoutTemplate, Shapes, Sparkles, Type, Upload, User, Image as Img } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useEditor } from '@/lib/editorStore';
import { api } from '@/lib/api';
import { AssetThumb } from '../AssetThumb';
import { UploadModal } from '../UploadModal';
import { Spinner } from '../ui';
import { TemplatesPanel } from './TemplatesPanel';
import { AssetsPanel } from './AssetsPanel';
import { TextPanel } from './TextPanel';
import { ShapesPanel } from './ShapesPanel';
import { ElementsPanel } from './ElementsPanel';
import { cn, timeAgo } from '@/lib/utils';
import { useUI, PANEL_DEFAULTS, PANEL_LIMITS } from '@/lib/uiStore';
import { ResizeHandle } from './ResizeHandle';
import type { Asset } from '@/lib/types';

const TABS = [['templates', 'Templates', LayoutTemplate], ['assets', 'Assets', User], ['text', 'Text', Type], ['shapes', 'Shapes', Shapes], ['audio', 'Audio', AudioLines], ['uploads', 'Uploads', Upload], ['elements', 'Elements', Sparkles], ['projects', 'Projects', Folder]] as const;
const SHAPE_KINDS = [['rect', 'Rectangle'], ['rounded', 'Rounded'], ['ellipse', 'Circle'], ['triangle', 'Triangle'], ['star', 'Star'], ['line', 'Line'], ['arrow', 'Arrow']];
const TEXT_PRESETS = [{ label: 'Heading', size: 96, weight: 800 }, { label: 'Subheading', size: 56, weight: 600 }, { label: 'Body text', size: 36, weight: 400 }, { label: 'Caption', size: 24, weight: 400 }];

function AssetGrid({ category, source, mine }: { category?: string; source?: string; mine?: boolean }) {
  const [q, setQ] = useState(''); const add = useEditor((s) => s.addAsset);
  const { data, isLoading } = useQuery({ queryKey: ['assets', 'panel', category, source, mine, q], queryFn: () => (mine ? api.assets.mine({ limit: 60 }) : api.assets.list({ category, source, search: q || undefined, limit: 60 })) });
  const items = category === 'character' && !data ? [] : data || [];
  return (
    <div className="flex min-h-0 flex-1 flex-col"><input className="field-sm mb-2" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search assets" />
      {isLoading ? <div className="flex justify-center py-8"><Spinner /></div> : !items.length ? <p className="py-6 text-center text-xs text-mist-500">Nothing here yet.</p> : (
        <div className="grid grid-cols-2 gap-2 overflow-y-auto">{items.map((a: Asset) => (
          <button key={a.id} onClick={() => add(a)} className="overflow-hidden rounded-lg border border-ink-700 bg-ink-800 text-left hover:border-brand-400" title={`Add ${a.name}`}><div className="aspect-square p-2"><AssetThumb a={a} /></div><p className="truncate px-2 pb-1.5 text-[11px]">{a.name}{a.is_rigged && ' · rigged'}</p></button>))}</div>)}
    </div>
  );
}

export function LeftPanel() {
  const { leftTab, leftNavWidth, assetBrowserWidth, set } = useUI();
  const s = useEditor();
  const router = useRouter();
  const [up, setUp] = useState(false);
  const projects = useQuery({
    queryKey: ['projects', 'panel'],
    queryFn: () => api.projects.list({ limit: 30, isArchived: false }),
    enabled: leftTab === 'projects',
  });

  return (
    <div className="flex h-full select-none">
      {/* 1. Left Icon Navigation Bar */}
      <nav
        style={{ width: leftNavWidth }}
        className="flex shrink-0 flex-col border-r border-ink-700 bg-ink-900 py-1 overflow-x-hidden overflow-y-auto"
        aria-label="Library"
      >
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => set({ leftTab: id })}
            className={cn(
              'flex flex-col items-center gap-0.5 py-2 px-1 text-center transition-colors',
              leftNavWidth < 74 ? 'text-[9px]' : 'text-[10px]',
              leftTab === id ? 'bg-brand-500/15 text-brand-600 dark:text-brand-300 font-medium' : 'text-mist-500 hover:text-mist-100'
            )}
            title={label}
            aria-pressed={leftTab === id}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span className="truncate w-full">{label}</span>
          </button>
        ))}
      </nav>

      {/* Resize separator between Left Navigation and Asset Browser content */}
      <ResizeHandle
        id="handle-left-nav"
        direction="horizontal"
        currentSize={leftNavWidth}
        minSize={PANEL_LIMITS.leftNav.min}
        maxSize={PANEL_LIMITS.leftNav.max}
        defaultSize={PANEL_DEFAULTS.leftNavWidth}
        onResize={(w) => set({ leftNavWidth: w })}
        onReset={() => set({ leftNavWidth: PANEL_DEFAULTS.leftNavWidth })}
        label="Left Navigation Bar Width"
      />

      {/* 2. Asset Browser Content Area */}
      <div
        style={{ width: assetBrowserWidth }}
        className="flex min-w-0 flex-col border-r border-ink-700 bg-ink-900 p-3 overflow-hidden select-text"
      >
        <h2 className="mb-2 font-display text-sm font-semibold capitalize">{leftTab}</h2>
        {leftTab === 'templates' && <TemplatesPanel />}
        {leftTab === 'assets' && <AssetsPanel />}
        {leftTab === 'text' && <TextPanel />}
        {leftTab === 'shapes' && <ShapesPanel />}
        {leftTab === 'audio' && (
          <div className="flex flex-col h-full overflow-hidden">
            <button
              className="btn-primary mb-2.5 w-full !py-1.5 text-xs flex items-center justify-center gap-1.5 shadow-sm"
              onClick={() => set({ right: true, rightTab: 'audio', studioMode: 'audio' })}
            >
              <AudioLines className="h-3.5 w-3.5" />
              <span>Record Voiceover / Audio Studio</span>
            </button>
            <AssetGrid category="audio" />
          </div>
        )}
        {leftTab === 'uploads' && (
          <>
            <button className="btn-primary mb-2 w-full !py-1.5 text-xs" onClick={() => setUp(true)}>
              <Upload className="h-3.5 w-3.5" />
              Upload file
            </button>
            <AssetGrid mine />
          </>
        )}
        {leftTab === 'elements' && <ElementsPanel />}
        {leftTab === 'projects' && (
          projects.isLoading ? (
            <Spinner />
          ) : (
            <ul className="space-y-1 overflow-y-auto text-xs">
              {projects.data?.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/editor/${p.id}`}
                    className={cn(
                      'block rounded px-2 py-1.5 hover:bg-ink-700',
                      p.id === s.project?.id && 'bg-brand-500/15'
                    )}
                  >
                    {p.name}
                    <span className="block text-mist-700">{timeAgo(p.last_opened_at ?? p.created_at)}</span>
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/projects" className="block px-2 py-1.5 text-brand-300">
                  All projects
                </Link>
              </li>
            </ul>
          )
        )}
      </div>
      <UploadModal open={up} onClose={() => setUp(false)} />
    </div>
  );
}
