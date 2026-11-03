'use client';
import { useMemo, useState, useEffect } from 'react';
import { FolderOpen, Plus, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Empty, PageHeader, PageLoader } from '@/components/ui';
import { NewProjectModal, ProjectCard } from '@/components/ProjectParts';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function ProjectsPage() {
  const orgId = useAuth((s) => s.orgId);
  const [archived, setArchived] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('filter') === 'archived' || sp.get('tab') === 'archived') {
        setArchived(true);
      }
    }
  }, []);
  const { data, isLoading, error } = useQuery({ queryKey: ['projects', orgId, archived, page], queryFn: () => api.projects.list({ isArchived: archived, isTemplate: false, limit: 24, page }), enabled: !!orgId });
  const shown = useMemo(() => (data || []).filter((p) => p.name.toLowerCase().includes(q.toLowerCase())), [data, q]);
  return (
    <>
      <PageHeader title="Projects" sub="Everything you've made in this workspace." actions={<button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New project</button>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs"><Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" /><input className="field pl-9" placeholder="Search projects" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search projects" /></div>
        <div className="flex rounded-md border border-ink-600 p-0.5 text-sm">{[false, true].map((a) => <button key={String(a)} onClick={() => { setArchived(a); setPage(1); }} className={`rounded px-3 py-1 ${archived === a ? 'bg-ink-600' : 'text-mist-500'}`}>{a ? 'Archived' : 'Active'}</button>)}</div>
      </div>
      {isLoading ? <PageLoader /> : error ? <p className="text-bad">{(error as Error).message}</p> : shown.length === 0 ? <Empty icon={<FolderOpen className="h-8 w-8" />} title={archived ? 'Nothing archived' : 'No projects yet'} body="Create a blank canvas or start from a template." action={!archived && <button className="btn-primary" onClick={() => setOpen(true)}>Create project</button>} /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((p) => <ProjectCard key={p.id} p={p} />)}</div>
          <div className="mt-6 flex justify-center gap-2"><button className="btn-ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-ghost" disabled={(data?.length ?? 0) < 24} onClick={() => setPage(page + 1)}>Next</button></div>
        </>
      )}
      <NewProjectModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
