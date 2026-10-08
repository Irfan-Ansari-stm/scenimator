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
import { cn, timeAgo } from '@/lib/utils';
import { useUI } from '@/lib/uiStore';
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
  const { leftTab, set } = useUI(); const s = useEditor(); const router = useRouter(); const [up, setUp] = useState(false);
  const templates = useQuery({ queryKey: ['templates', 'panel'], queryFn: () => api.projects.templates({ limit: 30 }), enabled: leftTab === 'templates' });
  const projects = useQuery({ queryKey: ['projects', 'panel'], queryFn: () => api.projects.list({ limit: 30, isArchived: false }), enabled: leftTab === 'projects' });
  const W = s.project?.canvas_width ?? 1920, H = s.project?.canvas_height ?? 1080;
  return (
    <div className="flex h-full">
      <nav className="flex w-[60px] shrink-0 flex-col border-r border-ink-700 bg-ink-900 py-1" aria-label="Library">
        {TABS.map(([id, label, Icon]) => <button key={id} onClick={() => set({ leftTab: id })} className={cn('flex flex-col items-center gap-0.5 py-2 text-[10px]', leftTab === id ? 'bg-brand-500/15 text-white' : 'text-mist-500 hover:text-white')} aria-pressed={leftTab === id}><Icon className="h-[18px] w-[18px]" />{label}</button>)}
      </nav>
      <div className="flex w-[230px] min-w-0 flex-col border-r border-ink-700 bg-ink-900 p-3">
        <h2 className="mb-2 font-display text-sm font-semibold capitalize">{leftTab}</h2>
        {leftTab === 'templates' && (templates.isLoading ? <Spinner /> : <ul className="space-y-2 overflow-y-auto">{templates.data?.map((t) => <li key={t.id}><button className="w-full rounded-lg border border-ink-700 p-2 text-left text-xs hover:border-brand-400" onClick={async () => { const p = await api.projects.duplicate(t.id, t.name).catch((e) => (toast.error(e.message), null)); if (p) router.push(`/editor/${p.id}`); }}><span className="font-medium">{t.name}</span><span className="block text-mist-500">{t.category} · opens as a new project</span></button></li>)}{!templates.data?.length && <p className="text-xs text-mist-500">No templates published yet.</p>}</ul>)}
        {leftTab === 'assets' && <AssetGrid category="character" />}
        {leftTab === 'text' && <div className="space-y-2">{TEXT_PRESETS.map((t) => <button key={t.label} className="w-full rounded-lg border border-ink-700 bg-ink-800 px-3 py-3 text-left hover:border-brand-400" style={{ fontSize: Math.min(t.size / 3, 26), fontWeight: t.weight }} onClick={() => s.addObject({ objectType: 'text', name: t.label, width: Math.round(W * 0.6), height: Math.round(t.size * 1.3), positionX: Math.round(W * 0.2), positionY: Math.round(H / 2 - t.size / 2), fillColor: '#111111', properties: { text: t.label, fontSize: t.size, fontWeight: t.weight, align: 'left' } })}>{t.label}</button>)}</div>}
        {leftTab === 'shapes' && <div className="grid grid-cols-2 gap-2">{SHAPE_KINDS.map(([k, l]) => <button key={k} className="rounded-lg border border-ink-700 bg-ink-800 py-4 text-xs hover:border-brand-400" onClick={() => s.addObject({ objectType: 'shape', name: l, width: 240, height: k === 'line' || k === 'arrow' ? 40 : 240, positionX: Math.round(W / 2 - 120), positionY: Math.round(H / 2 - 120), fillColor: '#6E56FF', properties: { shape: k } })}>{l}</button>)}</div>}
        {leftTab === 'audio' && <AssetGrid category="audio" />}
        {leftTab === 'uploads' && <><button className="btn-primary mb-2 w-full !py-1.5 text-xs" onClick={() => setUp(true)}><Upload className="h-3.5 w-3.5" />Upload file</button><AssetGrid mine /></>}
        {leftTab === 'elements' && <><div className="mb-2 grid grid-cols-2 gap-2"><button className="rounded-lg border border-ink-700 bg-ink-800 py-3 text-xs hover:border-brand-400" onClick={() => s.addObject({ objectType: 'camera', name: 'Camera', width: W, height: H, positionX: 0, positionY: 0 })} disabled={s.objects.some((o) => o.object_type === 'camera')}>Camera</button><button className="rounded-lg border border-ink-700 bg-ink-800 py-3 text-xs hover:border-brand-400" onClick={() => s.addObject({ objectType: 'group', name: 'Group', width: 400, height: 300, positionX: 100, positionY: 100 })}>Group</button></div><AssetGrid category="prop" /></>}
        {leftTab === 'projects' && (projects.isLoading ? <Spinner /> : <ul className="space-y-1 overflow-y-auto text-xs">{projects.data?.map((p) => <li key={p.id}><Link href={`/editor/${p.id}`} className={cn('block rounded px-2 py-1.5 hover:bg-ink-700', p.id === s.project?.id && 'bg-brand-500/15')}>{p.name}<span className="block text-mist-700">{timeAgo(p.last_opened_at ?? p.created_at)}</span></Link></li>)}<li><Link href="/projects" className="block px-2 py-1.5 text-brand-300">All projects</Link></li></ul>)}
      </div>
      <UploadModal open={up} onClose={() => setUp(false)} />
    </div>
  );
}
