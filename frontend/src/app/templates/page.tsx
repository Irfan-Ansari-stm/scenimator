'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { 
  LayoutTemplate, 
  Search, 
  Sparkles, 
  ArrowRight, 
  Play, 
  Eye, 
  Layers, 
  Film, 
  X, 
  Check, 
  Copy
} from 'lucide-react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PublicLayout } from '@/components/marketing/PublicLayout';
import { AppShell } from '@/components/AppShell';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { PageLoader, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import type { Template } from '@/lib/types';

const CATEGORIES = [
  { id: 'all', label: 'All Templates' },
  { id: 'social', label: 'Social & Reels' },
  { id: 'explainer', label: 'Explainer Scenes' },
  { id: 'character', label: 'Character Rigs' },
  { id: 'cards', label: 'Title Cards' },
  { id: 'product', label: 'Product UI' },
  { id: 'education', label: 'Educational' },
];

export default function TemplatesPage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);

  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [previewTemplate, setPreviewTemplate] = useState<Template | null>(null);

  // Fetch templates from PostgreSQL via API
  const { data: templates, isLoading, error } = useQuery({
    queryKey: ['public-templates', category, page],
    queryFn: () => api.templates.list({
      category: category === 'all' ? undefined : category,
      limit: 24,
      page
    }).catch(() => api.projects.templates({
      category: category === 'all' ? undefined : category,
      limit: 24,
      page
    })),
  });

  // Duplicate / Use Template Mutation
  const duplicateMutation = useMutation({
    mutationFn: async (t: any) => {
      try {
        const res = await api.templates.use(t.id, t.name);
        return { id: res.projectId || res.project?.id || t.id };
      } catch {
        return await api.projects.duplicate(t.id, t.name);
      }
    },
    onSuccess: (p) => {
      toast.success('Template cloned into your workspace!');
      router.push(`/editor/${p.id}`);
    },
    onError: (err) => {
      toast.error(errMsg(err));
    },
  });

  const handleUseTemplate = (template: Template) => {
    if (!isLoggedIn) {
      toast.info('Please sign in or create an account to copy this template into your workspace.');
      router.push(`/login?next=${encodeURIComponent('/templates')}`);
      return;
    }
    duplicateMutation.mutate(template);
  };

  // Client-side search filtering
  const filteredTemplates = templates?.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.name.toLowerCase().includes(q) ||
      (t.description && t.description.toLowerCase().includes(q)) ||
      (t.category && t.category.toLowerCase().includes(q))
    );
  }) ?? [];

  const LayoutWrapper = isLoggedIn ? AppShell : PublicLayout;

  return (
    <LayoutWrapper>
      {isLoggedIn ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-5">
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">Template Gallery</h1>
              <p className="text-sm text-mist-400">
                Production-ready animation scenes, social formats, and characters ready to clone and customize in Studio Canvas.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-mist-500" />
              <input
                type="text"
                placeholder="Search templates..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-ink-700 bg-ink-900/90 pl-10 pr-4 py-2 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
              />
            </div>
          </div>
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  setPage(1);
                }}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                  category === cat.id
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'bg-ink-800 text-mist-300 hover:bg-ink-700 hover:text-white'
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        /* Hero Header */
        <section className="relative overflow-hidden pt-16 pb-16 md:pt-24 md:pb-20 border-b border-ink-800">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(110,86,255,0.14),transparent)]" />
          <Container className="relative z-10 text-center">
            <span className="inline-block font-display text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-400 mb-3">
              Template Library
            </span>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-3xl mx-auto">
              Production-Ready Animation Templates
            </h1>
            <p className="mt-4 text-sm sm:text-base text-mist-300 max-w-xl mx-auto leading-relaxed">
              Jumpstart your projects with pre-rigged character cycles, social video formats, and motion transitions. Everything remains 100% editable on your timeline.
            </p>

            {/* Search Bar */}
            <div className="mt-8 max-w-md mx-auto relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-mist-500" />
              <input
                type="text"
                placeholder="Search templates by name, style, or format..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-ink-700 bg-ink-900/90 pl-10 pr-4 py-2.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 transition-colors shadow-inner"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-mist-500 hover:text-mist-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setPage(1);
                  }}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-150',
                    category === cat.id
                      ? 'border border-brand-500 bg-brand-500/20 text-brand-600 dark:text-white shadow-sm shadow-brand-500/20'
                      : 'border border-ink-800 bg-ink-900/60 text-mist-400 hover:text-mist-100 hover:bg-ink-800'
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* Templates Grid Content */}
      <section className="py-14 md:py-20">
        <Container>
          {isLoading ? (
            <div className="py-20">
              <PageLoader />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-bad/30 bg-bad/10 p-8 text-center max-w-md mx-auto text-bad text-xs">
              {errMsg(error)}
            </div>
          ) : filteredTemplates.length === 0 ? (
            <div className="rounded-2xl border border-ink-800 bg-ink-900/40 p-12 text-center max-w-md mx-auto space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-ink-800 flex items-center justify-center text-mist-400">
                <LayoutTemplate className="h-6 w-6" />
              </div>
              <h3 className="font-display text-base font-bold text-mist-100">No Templates Found</h3>
              <p className="text-xs text-mist-400">
                {search ? `No templates match "${search}". Try clearing your search.` : 'No templates published in this category yet.'}
              </p>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="btn-ghost !px-4 !py-2 text-xs"
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs text-mist-400 mb-6 pb-2 border-b border-ink-800">
                <span>Showing {filteredTemplates.length} templates</span>
                <span className="font-mono text-[11px]">Sub-pixel vector rigs ready</span>
              </div>

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredTemplates.map((t) => (
                  <article
                    key={t.id}
                    className="rounded-2xl border border-ink-800 bg-ink-900/60 overflow-hidden hover:border-brand-500/40 transition-all duration-200 flex flex-col group hover:shadow-xl hover:shadow-brand-500/5"
                  >
                    {/* Thumbnail Stage */}
                    <div className="relative aspect-video bg-ink-950 flex items-center justify-center border-b border-ink-800/80 overflow-hidden">
                      {t.thumbnail_url ? (
                        <img
                          src={t.thumbnail_url}
                          alt={t.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-2 text-ink-600 group-hover:text-brand-400 transition-colors">
                          <LayoutTemplate className="h-10 w-10 stroke-1" />
                          <span className="font-mono text-[10px] text-mist-600 tracking-wider">
                            {t.canvas_width || 1920} × {t.canvas_height || 1080}
                          </span>
                        </div>
                      )}

                      {/* Overlay Category Pill */}
                      <div className="absolute top-3 left-3">
                        <span className="rounded-md bg-ink-950/80 backdrop-blur-md border border-ink-700/80 px-2 py-0.5 text-[10px] font-mono text-brand-300 capitalize">
                          {t.category || 'General'}
                        </span>
                      </div>

                      {/* Quick Preview Hover Button */}
                      <button
                        type="button"
                        onClick={() => setPreviewTemplate(t)}
                        className="absolute inset-0 bg-ink-950/70 backdrop-blur-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 text-xs font-semibold text-white"
                      >
                        <Eye className="h-4 w-4 text-brand-400" />
                        <span>Inspect Template</span>
                      </button>
                    </div>

                    {/* Template Card Details */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div>
                        <h3 className="font-display text-base font-bold text-mist-100 group-hover:text-brand-500 dark:group-hover:text-brand-300 transition-colors">
                          {t.name}
                        </h3>
                        {t.description && (
                          <p className="mt-1 text-xs text-mist-400 line-clamp-2 leading-relaxed">
                            {t.description}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-ink-800/70 flex items-center justify-between text-[11px] text-mist-500">
                        <span>{t.canvas_width || 1920} × {t.canvas_height || 1080} · 60 FPS</span>
                        <span className="text-mist-400 font-mono">Used {t.usage_count || 0}×</span>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(t)}
                          className="btn-ghost flex-1 justify-center !py-2 text-xs border border-ink-700 hover:bg-ink-800"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          disabled={duplicateMutation.isPending}
                          onClick={() => handleUseTemplate(t)}
                          className="btn-primary flex-1 justify-center !py-2 text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-brand-500/20"
                        >
                          {duplicateMutation.isPending && duplicateMutation.variables?.id === t.id ? (
                            <Spinner />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>Use Template</span>
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {/* Pagination */}
              <div className="mt-12 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                  className="btn-ghost !px-4 !py-2 text-xs border border-ink-700 disabled:opacity-30"
                >
                  Previous
                </button>
                <span className="text-xs text-mist-400 font-mono">Page {page}</span>
                <button
                  type="button"
                  disabled={filteredTemplates.length < 24}
                  onClick={() => setPage(page + 1)}
                  className="btn-ghost !px-4 !py-2 text-xs border border-ink-700 disabled:opacity-30"
                >
                  Next
                </button>
              </div>
            </>
          )}
        </Container>
      </section>

      {/* Template Detail Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-950/80 backdrop-blur-md animate-in fade-in-50">
          <div className="relative w-full max-w-2xl rounded-2xl border border-ink-700 bg-ink-900 p-6 shadow-2xl space-y-5 animate-in zoom-in-95">
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded bg-brand-500/20 px-2.5 py-0.5 text-[10px] font-mono text-brand-300 uppercase">
                  {previewTemplate.category || 'General'}
                </span>
                <h2 className="mt-2 font-display text-2xl font-bold text-mist-100">
                  {previewTemplate.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                className="rounded-lg p-1.5 text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950 p-6 flex flex-col items-center justify-center text-center min-h-[160px]">
              <Film className="h-10 w-10 text-brand-400 mb-2" />
              <p className="text-xs text-mist-300 font-mono">
                Canvas Resolution: {previewTemplate.canvas_width || 1920} × {previewTemplate.canvas_height || 1080}
              </p>
              <p className="text-[11px] text-mist-500 mt-1">
                60 Frames Per Second · Sub-pixel Keyframe Hierarchy Included
              </p>
            </div>

            {previewTemplate.description && (
              <p className="text-xs text-mist-300 leading-relaxed">
                {previewTemplate.description}
              </p>
            )}

            <div className="grid grid-cols-3 gap-3 text-center text-xs">
              <div className="p-3 rounded-xl bg-ink-950 border border-ink-800">
                <span className="block text-[10px] text-mist-500">Dimensions</span>
                <span className="font-semibold text-mist-100 mt-0.5 block">{previewTemplate.canvas_width || 1920} × {previewTemplate.canvas_height || 1080}</span>
              </div>
              <div className="p-3 rounded-xl bg-ink-950 border border-ink-800">
                <span className="block text-[10px] text-mist-500">Total Usage</span>
                <span className="font-semibold text-mist-100 mt-0.5 block">{previewTemplate.usage_count || 0} times</span>
              </div>
              <div className="p-3 rounded-xl bg-ink-950 border border-ink-800">
                <span className="block text-[10px] text-mist-500">Playback</span>
                <span className="font-semibold text-mist-100 mt-0.5 block">60 FPS Native</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                className="btn-ghost !px-4 !py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={duplicateMutation.isPending}
                onClick={() => {
                  handleUseTemplate(previewTemplate);
                  setPreviewTemplate(null);
                }}
                className="btn-primary !px-5 !py-2 text-xs font-semibold flex items-center gap-2"
              >
                <Copy className="h-4 w-4" />
                <span>Clone Template & Open Studio</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </LayoutWrapper>
  );
}

