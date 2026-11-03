'use client';
import { useRef, useState, useEffect } from 'react';
import { Pencil, Search, Trash2, Upload } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AssetThumb } from '@/components/AssetThumb';
import { ASSET_CATS, UploadModal } from '@/components/UploadModal';
import { Badge, Empty, Field, Modal, PageHeader, PageLoader, Spinner, Tabs, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtBytes } from '@/lib/utils';
import type { Asset } from '@/lib/types';

export default function AssetsPage() {
  const orgId = useAuth((s) => s.orgId);
  const qc = useQueryClient();
  const [tab, setTab] = useState<'library' | 'mine'>('library');
  const [cat, setCat] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [upload, setUpload] = useState(false);
  const [edit, setEdit] = useState<Asset | null>(null);
  const [editName, setEditName] = useState('');
  const [editTags, setEditTags] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const tabParam = sp.get('tab');
      const catParam = sp.get('category');
      if (tabParam === 'mine' || tabParam === 'library') setTab(tabParam);
      if (catParam) setCat(catParam);
    }
  }, []);
  const { data, isLoading, error } = useQuery({
    queryKey: ['assets', orgId, tab, cat, search, page],
    queryFn: () => (tab === 'mine' ? api.assets.mine({ limit: 30, page }) : api.assets.list({ category: cat || undefined, search: search || undefined, limit: 30, page })),
    enabled: !!orgId,
  });
  const del = useMutation({ mutationFn: (id: string) => api.assets.remove(id), onSuccess: () => { toast.success('Asset deleted'); qc.invalidateQueries({ queryKey: ['assets'] }); qc.invalidateQueries({ queryKey: ['usage'] }); }, onError: (e) => toast.error(errMsg(e)) });
  const save = useMutation({ mutationFn: () => api.assets.update(edit!.id, { name: editName, tags: editTags.split(',').map((t) => t.trim()).filter(Boolean) }), onSuccess: () => { toast.success('Saved'); setEdit(null); qc.invalidateQueries({ queryKey: ['assets'] }); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <>
      <PageHeader title="Assets" sub="Characters, backgrounds, props and your own uploads." actions={<button className="btn-primary" onClick={() => setUpload(true)}><Upload className="h-4 w-4" />Upload</button>} />
      <Tabs tabs={[{ id: 'library', label: 'Library' }, { id: 'mine', label: 'My uploads' }]} value={tab} onChange={(t) => { setTab(t); setPage(1); }} />
      {tab === 'library' && (
        <div className="mb-5 flex flex-wrap gap-3">
          <div className="relative w-full max-w-xs"><Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" /><input className="field pl-9" placeholder="Search assets" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search assets" /></div>
          <select className="field w-48" value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} aria-label="Category"><option value="">All categories</option>{ASSET_CATS.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}</select>
        </div>
      )}
      {isLoading ? <PageLoader /> : error ? <p className="text-bad">{errMsg(error)}</p> : !data?.length ? <Empty title={tab === 'mine' ? 'No uploads yet' : 'No assets found'} body="Try another category or upload your own." action={<button className="btn-primary" onClick={() => setUpload(true)}>Upload asset</button>} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {data.map((a) => (
              <div key={a.id} className="panel group relative overflow-hidden">
                <div className="flex aspect-square items-center justify-center bg-ink-800 p-3"><AssetThumb a={a} /></div>
                <div className="p-2.5"><p className="truncate text-sm font-medium">{a.name}</p><div className="mt-1 flex flex-wrap gap-1"><Badge>{a.category.replace('_', ' ')}</Badge>{a.is_rigged && <Badge tone="key">rigged</Badge>}</div></div>
                {a.source === 'upload' && (
                  <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                    <button className="rounded bg-ink-950/80 p-1.5" aria-label="Edit asset" onClick={() => { setEdit(a); setEditName(a.name); setEditTags((a.tags || []).join(', ')); }}><Pencil className="h-3.5 w-3.5" /></button>
                    <button className="rounded bg-ink-950/80 p-1.5 text-bad" aria-label="Delete asset" onClick={() => confirm(`Delete "${a.name}"?`) && del.mutate(a.id)}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-6 flex justify-center gap-2"><button className="btn-ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-ghost" disabled={data.length < 30} onClick={() => setPage(page + 1)}>Next</button></div>
        </>
      )}
      <UploadModal open={upload} onClose={() => setUpload(false)} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit asset" footer={<><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Save changes</button></>}>
        <div className="space-y-4"><Field label="Name"><input className="field" value={editName} onChange={(e) => setEditName(e.target.value)} /></Field><Field label="Tags" hint="Comma separated"><input className="field" value={editTags} onChange={(e) => setEditTags(e.target.value)} /></Field></div>
      </Modal>
    </>
  );
}
