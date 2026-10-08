'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Plus, Sparkles } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Meter, PageHeader, PageLoader, Badge } from '@/components/ui';
import { NewProjectModal, ProjectCard } from '@/components/ProjectParts';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate } from '@/lib/utils';

export default function Dashboard() {
  const { user, orgId } = useAuth(); const [open, setOpen] = useState(false);
  const projects = useQuery({ queryKey: ['projects', orgId, 'recent'], queryFn: () => api.projects.list({ isTemplate: false, isArchived: false, limit: 6 }), enabled: !!orgId });
  const usage = useQuery({ queryKey: ['usage', orgId], queryFn: () => api.billing.usage(orgId!), enabled: !!orgId });
  const sub = useQuery({ queryKey: ['sub', orgId], queryFn: () => api.billing.subscription(orgId!), enabled: !!orgId });
  return (
    <>
      <PageHeader title={`Hi, ${user?.displayName.split(' ')[0]}`} sub="Pick up a project or start something new." actions={<button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New project</button>} />
      {user && !user.emailVerified && <p className="mb-5 rounded-md bg-key-500/10 px-4 py-2.5 text-sm text-key-400">Your email isn't verified yet. Check your inbox for the verification link.</p>}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-xl font-semibold">Recent projects</h2><Link href="/projects" className="text-sm text-brand-300 hover:underline">View all</Link></div>
          {projects.isLoading ? <PageLoader /> : (projects.data?.length ?? 0) === 0 ? (
            <div className="panel flex flex-col items-center px-6 py-14 text-center"><Sparkles className="mb-3 h-8 w-8 text-key-500" /><p className="font-display text-lg font-semibold">Your first animation starts here</p><p className="mt-1 max-w-sm text-sm text-mist-500">Open a blank canvas, or browse templates to start from a finished scene.</p><div className="mt-4 flex gap-2"><button className="btn-primary" onClick={() => setOpen(true)}>Blank canvas</button><Link href="/templates" className="btn-ghost">Browse templates</Link></div></div>
          ) : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{projects.data!.map((p) => <ProjectCard key={p.id} p={p} />)}</div>}
        </section>
        <aside className="panel h-fit space-y-4 p-5">
          <div className="flex items-center justify-between"><h2 className="font-display text-lg font-semibold">This cycle</h2>{sub.data && <Badge tone="brand">{sub.data.plan_name}</Badge>}</div>
          {usage.data ? (
            <>
              <Meter label="AI generations" used={usage.data.ai_generations_used} limit={usage.data.ai_generation_limit} />
              <Meter label="Export minutes" used={usage.data.export_minutes_used} limit={usage.data.export_minutes_limit} />
              <Meter label="Storage" used={usage.data.storage_mb_used} limit={usage.data.storage_limit_mb} unit=" MB" />
              <p className="text-xs text-mist-700">Resets {fmtDate(usage.data.current_period_end)}</p>
              <Link href="/billing" className="btn-ghost w-full">Manage plan</Link>
            </>
          ) : <PageLoader />}
        </aside>
      </div>
      <NewProjectModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
