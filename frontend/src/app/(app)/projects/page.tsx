'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  FolderOpen,
  Plus,
  Search,
  Video,
  Download,
  CheckCircle2,
  Clock,
  AlertCircle,
  Archive,
  Trash2,
  RotateCcw,
  History,
  Copy,
  Users,
  Film,
  Sparkles,
  ExternalLink,
  Layers,
  LayoutTemplate,
  RefreshCw,
  Eye,
  X
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Empty, PageHeader, PageLoader, Badge } from '@/components/ui';
import { NewProjectModal, ProjectCard } from '@/components/ProjectParts';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, cn } from '@/lib/utils';
import type { Project, Template } from '@/lib/types';

type ProjectTab = 'active' | 'shared' | 'templates' | 'versions' | 'archived' | 'trash' | 'exports';

export default function ProjectsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const orgId = useAuth((s) => s.orgId);
  const user = useAuth((s) => s.user);

  const [activeTab, setActiveTab] = useState<ProjectTab>('active');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [openNewProject, setOpenNewProject] = useState(false);
  const [templateCategory, setTemplateCategory] = useState('all');
  const [inspectVersion, setInspectVersion] = useState<any | null>(null);

  // Sync tab from URL query params
  useEffect(() => {
    const filter = searchParams.get('filter');
    const tab = searchParams.get('tab');

    if (filter === 'shared') {
      setActiveTab('shared');
    } else if (tab === 'templates') {
      setActiveTab('templates');
    } else if (tab === 'versions') {
      setActiveTab('versions');
    } else if (filter === 'archived' || tab === 'archived') {
      setActiveTab('archived');
    } else if (tab === 'trash' || filter === 'trash') {
      setActiveTab('trash');
    } else if (tab === 'exports') {
      setActiveTab('exports');
    } else {
      setActiveTab('active');
    }
  }, [searchParams]);

  // Tab switcher that navigates with appropriate query params
  const handleTabChange = (tab: ProjectTab) => {
    setActiveTab(tab);
    setPage(1);
    setQ('');
    if (tab === 'active') router.push('/projects');
    else if (tab === 'shared') router.push('/projects?filter=shared');
    else if (tab === 'templates') router.push('/projects?tab=templates');
    else if (tab === 'versions') router.push('/projects?tab=versions');
    else if (tab === 'archived') router.push('/projects?filter=archived');
    else if (tab === 'trash') router.push('/projects?tab=trash');
    else if (tab === 'exports') router.push('/projects?tab=exports');
  };

  // Queries
  // 1. Projects Query (Active, Shared, Archived, Trash)
  const isArchived = activeTab === 'archived';
  const isTrash = activeTab === 'trash';
  const isShared = activeTab === 'shared';

  const projectsQuery = useQuery({
    queryKey: ['projects', orgId, activeTab, isArchived, isTrash, isShared, page],
    queryFn: () =>
      api.projects.list({
        isArchived: activeTab === 'archived',
        isTemplate: false,
        filter: isShared ? 'shared' : undefined,
        isTrash: activeTab === 'trash',
        limit: 30,
        page,
      }),
    enabled: Boolean(orgId && activeTab !== 'exports' && activeTab !== 'templates' && activeTab !== 'versions'),
  });

  // 2. Templates Query
  const templatesQuery = useQuery({
    queryKey: ['templates', orgId, templateCategory],
    queryFn: () =>
      api.projects.templates({
        category: templateCategory !== 'all' ? templateCategory : undefined,
        limit: 30,
      }),
    enabled: Boolean(activeTab === 'templates'),
  });

  // 3. Versions Query
  const versionsQuery = useQuery({
    queryKey: ['project-versions', orgId],
    queryFn: () => api.projects.listAllVersions(),
    enabled: Boolean(orgId && activeTab === 'versions'),
  });

  // 4. Exports Query
  const exportsQuery = useQuery({
    queryKey: ['export-jobs', orgId],
    queryFn: () => api.exports.listAll(),
    enabled: Boolean(orgId && activeTab === 'exports'),
    refetchInterval: activeTab === 'exports' ? 5000 : false,
  });

  // Mutations
  const restoreProjectMutation = useMutation({
    mutationFn: (id: string) => api.projects.restore(id),
    onSuccess: () => {
      toast.success('Project restored to active workspace.');
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to restore project'),
  });

  const unarchiveMutation = useMutation({
    mutationFn: (id: string) => api.projects.update(id, { isArchived: false }),
    onSuccess: () => {
      toast.success('Project unarchived.');
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to unarchive project'),
  });

  const restoreVersionMutation = useMutation({
    mutationFn: (id: string) => api.projects.restoreVersion(id),
    onSuccess: (data) => {
      toast.success(data?.message || 'Version snapshot restored.');
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to restore version'),
  });

  const cloneTemplateMutation = useMutation({
    mutationFn: async (template: any) => {
      return api.projects.duplicate(template.id, `${template.name} (from Template)`);
    },
    onSuccess: (newProj) => {
      toast.success('Template cloned to project!');
      qc.invalidateQueries({ queryKey: ['projects'] });
      router.push(`/dashboard?studio=canvas&projectId=${newProj.id}`);
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to clone template'),
  });

  // Filtered lists
  const shownProjects = useMemo(() => {
    const list = projectsQuery.data || [];
    if (!q.trim()) return list;
    const lower = q.toLowerCase();
    return list.filter((p) => p.name.toLowerCase().includes(lower));
  }, [projectsQuery.data, q]);

  const shownTemplates = useMemo(() => {
    const list = templatesQuery.data || [];
    if (!q.trim()) return list;
    const lower = q.toLowerCase();
    return list.filter(
      (t) =>
        t.name.toLowerCase().includes(lower) ||
        (t.description && t.description.toLowerCase().includes(lower))
    );
  }, [templatesQuery.data, q]);

  const shownVersions = useMemo(() => {
    const list = versionsQuery.data || [];
    if (!q.trim()) return list;
    const lower = q.toLowerCase();
    return list.filter(
      (v: any) =>
        (v.project_name || '').toLowerCase().includes(lower) ||
        (v.label || '').toLowerCase().includes(lower) ||
        (v.creator_name || '').toLowerCase().includes(lower)
    );
  }, [versionsQuery.data, q]);

  const shownExports = useMemo(() => {
    const list = exportsQuery.data || [];
    if (!q.trim()) return list;
    const lower = q.toLowerCase();
    return list.filter(
      (j: any) =>
        (j.project_name || '').toLowerCase().includes(lower) ||
        (j.format || '').toLowerCase().includes(lower)
    );
  }, [exportsQuery.data, q]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project Management"
        sub="Organize, collaborate on, version, and render animation projects across your workspace."
        actions={
          <button className="btn-primary" onClick={() => setOpenNewProject(true)}>
            <Plus className="h-4 w-4" />
            New project
          </button>
        }
      />

      {/* Tabs & Search Navigation Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-ink-800 pb-4">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-ink-950/80 border border-ink-800/80 text-xs">
          <button
            onClick={() => handleTabChange('active')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all',
              activeTab === 'active'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>All Projects</span>
          </button>

          <button
            onClick={() => handleTabChange('shared')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all',
              activeTab === 'shared'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Shared with Me</span>
          </button>

          <button
            onClick={() => handleTabChange('templates')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all',
              activeTab === 'templates'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
          >
            <LayoutTemplate className="h-3.5 w-3.5" />
            <span>Template Gallery</span>
          </button>

          <button
            onClick={() => handleTabChange('versions')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all',
              activeTab === 'versions'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
          >
            <History className="h-3.5 w-3.5" />
            <span>Version History</span>
          </button>

          <button
            onClick={() => handleTabChange('archived')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all',
              activeTab === 'archived'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Archived</span>
          </button>

          <button
            onClick={() => handleTabChange('trash')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all',
              activeTab === 'trash'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Trash & Recovery</span>
          </button>

          <button
            onClick={() => handleTabChange('exports')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all',
              activeTab === 'exports'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
          >
            <Video className="h-3.5 w-3.5" />
            <span>Render Queue</span>
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative w-full lg:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
          <input
            className="field pl-9 text-xs w-full"
            placeholder={
              activeTab === 'exports'
                ? 'Search render jobs...'
                : activeTab === 'templates'
                ? 'Search templates...'
                : activeTab === 'versions'
                ? 'Search versions...'
                : 'Search projects...'
            }
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      {/* TAB 1: ALL PROJECTS & SHARED WITH ME */}
      {(activeTab === 'active' || activeTab === 'shared') && (
        projectsQuery.isLoading ? (
          <PageLoader />
        ) : projectsQuery.error ? (
          <p className="text-bad">{(projectsQuery.error as Error).message}</p>
        ) : shownProjects.length === 0 ? (
          <Empty
            icon={<FolderOpen className="h-8 w-8 text-mist-500" />}
            title={activeTab === 'shared' ? 'No shared projects' : 'No projects yet'}
            body={
              activeTab === 'shared'
                ? 'Projects created by teammates in this organization will appear here.'
                : 'Create a blank canvas or clone from our template gallery.'
            }
            action={
              activeTab === 'active' && (
                <button className="btn-primary" onClick={() => setOpenNewProject(true)}>
                  Create project
                </button>
              )
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shownProjects.map((p: any) => (
              <div key={p.id} className="relative group">
                <ProjectCard p={p} />
                {activeTab === 'shared' && p.owner_name && (
                  <div className="absolute top-2 left-2 z-10">
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-brand-500/20 text-brand-300 border border-brand-500/30 backdrop-blur-md">
                      Shared by {p.owner_name}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* TAB 2: TEMPLATE GALLERY (INTERNAL DASHBOARD VIEW) */}
      {activeTab === 'templates' && (
        <div className="space-y-5">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Templates' },
              { id: 'social', label: 'Social & Reels (9:16)' },
              { id: 'explainer', label: 'Explainer Scenes' },
              { id: 'character', label: 'Character Rigs' },
              { id: 'cards', label: 'Title Cards' },
              { id: 'product', label: 'Product UI' },
              { id: 'education', label: 'Educational' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setTemplateCategory(cat.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                  templateCategory === cat.id
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'bg-ink-800 text-mist-300 hover:bg-ink-700 hover:text-white'
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {templatesQuery.isLoading ? (
            <PageLoader />
          ) : shownTemplates.length === 0 ? (
            <Empty
              icon={<LayoutTemplate className="h-8 w-8 text-mist-500" />}
              title="No templates found"
              body="No templates match the selected category or search filter."
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {shownTemplates.map((t: any) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-ink-800 bg-ink-900/60 hover:border-brand-500/50 p-5 shadow-sm transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-brand-500/20 text-brand-300">
                        {t.category || 'General'}
                      </span>
                      <span className="text-xs text-mist-400 font-mono">
                        {t.canvas_width} × {t.canvas_height}
                      </span>
                    </div>

                    <h3 className="font-bold text-white text-base line-clamp-1">{t.name}</h3>
                    <p className="text-xs text-mist-400 mt-1.5 line-clamp-2 min-h-[32px]">
                      {t.description || 'Pre-built production animation scene.'}
                    </p>

                    <div className="my-3 p-4 rounded-xl bg-ink-950/70 border border-ink-800/80 flex items-center justify-center">
                      <Film className="h-8 w-8 text-brand-400/60" />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-ink-800/80 flex gap-2">
                    <button
                      onClick={() => cloneTemplateMutation.mutate(t)}
                      disabled={cloneTemplateMutation.isPending}
                      className="w-full py-2 px-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-brand-500/20"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Use Template (Clone)</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: VERSION HISTORY */}
      {activeTab === 'versions' && (
        versionsQuery.isLoading ? (
          <PageLoader />
        ) : shownVersions.length === 0 ? (
          <Empty
            icon={<History className="h-8 w-8 text-mist-500" />}
            title="No project versions recorded"
            body="Create version checkpoints from the editor or automated backup triggers to view them here."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-900/40">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ink-800 bg-ink-950/60 text-mist-500 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-4">Project Name</th>
                  <th className="py-3 px-4">Version Label</th>
                  <th className="py-3 px-4">Author</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 text-mist-300">
                {shownVersions.map((v: any) => (
                  <tr key={v.id} className="hover:bg-ink-800/20 transition-colors">
                    <td className="py-3 px-4 font-semibold text-mist-100">
                      {v.project_name || 'Project'}
                    </td>
                    <td className="py-3 px-4 font-mono text-brand-300">
                      {v.label || 'Checkpoint Snapshot'}
                    </td>
                    <td className="py-3 px-4 text-mist-400">
                      {v.creator_name || 'Team Animator'}
                    </td>
                    <td className="py-3 px-4 text-mist-500 font-mono text-[11px]">
                      {fmtDateTime(v.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => restoreVersionMutation.mutate(v.id)}
                          disabled={restoreVersionMutation.isPending}
                          className="btn-ghost !py-1 !px-2.5 text-xs inline-flex items-center gap-1 text-brand-300 hover:text-white"
                          title="Restore this snapshot"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </button>
                        <Link
                          href={`/dashboard?studio=canvas&projectId=${v.project_id}`}
                          className="btn-ghost !py-1 !px-2.5 text-xs inline-flex items-center gap-1 text-mist-300 hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Canvas
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* TAB 4: ARCHIVED PROJECTS */}
      {activeTab === 'archived' && (
        projectsQuery.isLoading ? (
          <PageLoader />
        ) : shownProjects.length === 0 ? (
          <Empty
            icon={<Archive className="h-8 w-8 text-mist-500" />}
            title="No archived projects"
            body="Archived projects remain preserved and can be restored back to your active list at any time."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shownProjects.map((p: any) => (
              <div
                key={p.id}
                className="rounded-2xl border border-ink-800 bg-ink-900/60 p-5 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                      Archived
                    </span>
                    <span className="text-xs text-mist-400 font-mono">
                      {p.canvas_width} × {p.canvas_height}
                    </span>
                  </div>
                  <h3 className="font-bold text-mist-100 text-base">{p.name}</h3>
                  <p className="text-xs text-mist-400 mt-1 font-mono">
                    Updated: {fmtDateTime(p.updated_at || p.created_at)}
                  </p>
                </div>

                <div className="pt-3 border-t border-ink-800 flex gap-2">
                  <button
                    onClick={() => unarchiveMutation.mutate(p.id)}
                    disabled={unarchiveMutation.isPending}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-ink-800 hover:bg-ink-700 text-mist-100 text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Unarchive to Active</span>
                  </button>
                  <Link
                    href={`/dashboard?studio=canvas&projectId=${p.id}`}
                    className="py-1.5 px-3 rounded-lg border border-ink-700 text-mist-300 hover:text-white text-xs flex items-center justify-center"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* TAB 5: TRASH & RECOVERY */}
      {activeTab === 'trash' && (
        projectsQuery.isLoading ? (
          <PageLoader />
        ) : shownProjects.length === 0 ? (
          <Empty
            icon={<Trash2 className="h-8 w-8 text-mist-500" />}
            title="Trash is empty"
            body="Deleted projects are preserved here and can be recovered within 30 days."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-900/40">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ink-800 bg-ink-950/60 text-mist-500 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-4">Project Name</th>
                  <th className="py-3 px-4">Resolution</th>
                  <th className="py-3 px-4">Deleted Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 text-mist-300">
                {shownProjects.map((p: any) => (
                  <tr key={p.id} className="hover:bg-ink-800/20 transition-colors">
                    <td className="py-3 px-4 font-semibold text-mist-100">{p.name}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-mist-400">
                      {p.canvas_width} × {p.canvas_height}
                    </td>
                    <td className="py-3 px-4 text-mist-500 font-mono text-[11px]">
                      {fmtDateTime(p.deleted_at || p.updated_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => restoreProjectMutation.mutate(p.id)}
                        disabled={restoreProjectMutation.isPending}
                        className="btn-ghost !py-1 !px-2.5 text-xs inline-flex items-center gap-1 text-ok hover:text-white"
                        title="Restore Project"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore to Active
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* TAB 6: RENDER QUEUE */}
      {activeTab === 'exports' && (
        exportsQuery.isLoading ? (
          <PageLoader />
        ) : exportsQuery.error ? (
          <p className="text-bad">{(exportsQuery.error as Error).message}</p>
        ) : shownExports.length === 0 ? (
          <Empty
            icon={<Video className="h-8 w-8 text-mist-500" />}
            title="No render jobs yet"
            body="Render animation projects to MP4, WebM, GIF, or SVG sequences from Studio Canvas to see them here."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-900/40">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ink-800 bg-ink-950/60 text-mist-500">
                <tr>
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Resolution</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 text-mist-300">
                {shownExports.map((j: any) => {
                  const isDone = j.status === 'succeeded';
                  const isFailed = j.status === 'failed';
                  const isRendering = j.status === 'rendering' || j.status === 'queued';
                  return (
                    <tr key={j.id} className="hover:bg-ink-800/20 transition-colors">
                      <td className="py-3 px-4 font-medium text-mist-100">
                        {j.project_id ? (
                          <Link href={`/dashboard?studio=canvas&projectId=${j.project_id}`} className="hover:text-brand-300 hover:underline">
                            {j.project_name || 'Untitled Project'}
                          </Link>
                        ) : (
                          j.project_name || 'Untitled Project'
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono uppercase text-[11px]">
                        <span className="rounded bg-ink-800 px-2 py-0.5 border border-ink-700">
                          {j.format}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-mist-400">
                        {j.resolution_width && j.resolution_height ? `${j.resolution_width} × ${j.resolution_height}` : 'Canvas Default'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-ok" />}
                          {isRendering && <Clock className="h-3.5 w-3.5 text-amber-400 animate-spin" />}
                          {isFailed && <AlertCircle className="h-3.5 w-3.5 text-bad" />}
                          <span className={cn('capitalize font-medium', isDone ? 'text-ok' : isFailed ? 'text-bad' : 'text-amber-400')}>
                            {j.status}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-mist-500 font-mono text-[11px]">
                        {fmtDateTime(j.requested_at || j.created_at)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isDone && (
                          <a
                            href={`http://localhost:4000/api/v1/export/${j.id}/download`}
                            download
                            className="btn-ghost !py-1 !px-2.5 text-xs inline-flex items-center gap-1 text-brand-300 hover:text-mist-100"
                            title="Download rendered file"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      <NewProjectModal open={openNewProject} onClose={() => setOpenNewProject(false)} />
    </div>
  );
}
