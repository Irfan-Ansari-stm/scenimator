'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LayoutTemplate } from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Empty, PageHeader, PageLoader, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Template } from '@/lib/types';

const CATS = ['all', 'social', 'explainer', 'cards', 'education', 'product', 'other'];
export default function TemplatesPage() {
  const router = useRouter(); const [cat, setCat] = useState('all'); const [page, setPage] = useState(1);
  const { data, isLoading, error } = useQuery({ queryKey: ['templates', cat, page], queryFn: () => api.projects.templates({ category: cat === 'all' ? undefined : cat, limit: 24, page }) });
  const use = useMutation({
    mutationFn: (t: Template) => api.projects.duplicate(t.id, t.name),
    onSuccess: (p) => { toast.success('Template copied into your workspace'); router.push(`/editor/${p.id}`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <>
      <PageHeader title="Templates" sub="Start from a finished scene. Everything stays fully editable." />
      <div className="mb-5 flex flex-wrap gap-2">{CATS.map((c) => <button key={c} onClick={() => { setCat(c); setPage(1); }} className={cn('rounded-full border px-3.5 py-1 text-sm capitalize', cat === c ? 'border-brand-400 bg-brand-500/15' : 'border-ink-600 text-mist-300 hover:bg-ink-800')}>{c}</button>)}</div>
      {isLoading ? <PageLoader /> : error ? <p className="text-bad">{errMsg(error)}</p> : !data?.length ? <Empty icon={<LayoutTemplate className="h-8 w-8" />} title="No templates here yet" body="Publish one of your own projects from the editor's File menu." /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((t) => (
              <article key={t.id} className="panel overflow-hidden">
                <div className="flex aspect-video items-center justify-center bg-ink-800">{t.thumbnail_url ? <img src={t.thumbnail_url} alt="" className="h-full w-full object-cover" /> : <LayoutTemplate className="h-8 w-8 text-ink-500" />}</div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{t.name}</h3><Badge tone="brand">{t.category}</Badge></div>
                  {t.description && <p className="line-clamp-2 text-sm text-mist-500">{t.description}</p>}
                  <p className="text-xs text-mist-700">{t.canvas_width}×{t.canvas_height} · used {t.usage_count}×</p>
                  <button className="btn-primary w-full" disabled={use.isPending} onClick={() => use.mutate(t)}>{use.isPending && use.variables?.id === t.id && <Spinner />}Use template</button>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-6 flex justify-center gap-2"><button className="btn-ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-ghost" disabled={data.length < 24} onClick={() => setPage(page + 1)}>Next</button></div>
        </>
      )}
    </>
  );
}
