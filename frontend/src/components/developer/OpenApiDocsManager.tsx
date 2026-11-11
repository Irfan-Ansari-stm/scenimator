'use client';

import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  FileCode, Play, Copy, Check, Download,
  ExternalLink, Layers, Search
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { PageLoader, Empty, errMsg, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { ApiExplorerResult } from '@/lib/types';

export function OpenApiDocsManager() {
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // API Explorer state
  const [explorerEndpoint, setExplorerEndpoint] = useState('/api/v1/projects');
  const [explorerMethod, setExplorerMethod] = useState<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>('GET');
  const [explorerToken, setExplorerToken] = useState('');
  const [explorerBody, setExplorerBody] = useState('{\n  "title": "Interactive Explorer Project",\n  "fps": 60\n}');
  const [explorerResult, setExplorerResult] = useState<ApiExplorerResult | null>(null);

  // Queries
  const specQuery = useQuery({
    queryKey: ['developer', 'openapi'],
    queryFn: () => api.developer.getOpenApiSpec(),
  });

  const keysQuery = useQuery({
    queryKey: ['developer', 'keys', 'explorer-picker'],
    queryFn: () => api.developer.listKeys({ limit: 10 }),
  });

  // Explorer Execution Mutation
  const executeMutation = useMutation({
    mutationFn: (data: any) => api.developer.executeExplorer(data),
    onSuccess: (res) => {
      setExplorerResult(res);
      if (res.status < 400) {
        toast.success(`Request succeeded with HTTP ${res.status}`);
      } else {
        toast.error(`Request completed with HTTP ${res.status}`);
      }
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const spec = specQuery.data;
  const paths = spec?.paths || {};
  const activeKeys = keysQuery.data?.keys || [];

  // Group endpoints into flattened catalog
  const endpointList = React.useMemo(() => {
    const list: Array<{
      path: string;
      method: string;
      summary: string;
      tag: string;
      scopes?: string[];
      description?: string;
      parameters?: any[];
      requestBody?: any;
    }> = [];

    for (const [pathKey, methods] of Object.entries(paths)) {
      for (const [methodKey, details] of Object.entries(methods as Record<string, any>)) {
        list.push({
          path: pathKey,
          method: methodKey.toUpperCase(),
          summary: details.summary || `${methodKey.toUpperCase()} ${pathKey}`,
          tag: details.tags?.[0] || 'General',
          scopes: details.security?.[0]?.ApiKeyAuth || [],
          description: details.description,
          parameters: details.parameters,
          requestBody: details.requestBody,
        });
      }
    }
    return list;
  }, [paths]);

  const uniqueTags = React.useMemo(() => {
    const tags = new Set<string>();
    endpointList.forEach((e) => tags.add(e.tag));
    return Array.from(tags).sort();
  }, [endpointList]);

  const filteredEndpoints = endpointList.filter((e) => {
    const matchesTag = selectedTag === 'all' || e.tag === selectedTag;
    const matchesSearch =
      !searchQuery.trim() ||
      e.path.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.summary.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTag && matchesSearch;
  });

  const handleCopy = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(id);
    toast.success('Copied snippet to clipboard!');
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleDownloadSpec = () => {
    if (!spec) return;
    const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'animatepro-openapi-spec.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadIntoExplorer = (endpointPath: string, method: string) => {
    setExplorerEndpoint(endpointPath);
    setExplorerMethod(method as any);
    if (method === 'POST' && endpointPath.includes('render')) {
      setExplorerBody('{\n  "projectId": "YOUR_PROJECT_UUID",\n  "format": "mp4",\n  "resolution": "1080p"\n}');
    } else if (method === 'POST' && endpointPath.includes('ai')) {
      setExplorerBody('{\n  "prompt": "Liquid splash transition with elastic easing",\n  "model": "AnimateGen-v2"\n}');
    } else if (method === 'POST') {
      setExplorerBody('{\n  "name": "New Project"\n}');
    } else {
      setExplorerBody('');
    }
    window.scrollTo({ top: 350, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER & METRICS */}
      <div className="flex flex-col gap-4 rounded-2xl border border-ink-800 bg-ink-900/40 p-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="rounded bg-brand-500/20 border border-brand-500/30 px-2 py-0.5 font-mono text-[11px] font-bold text-brand-300">
              OpenAPI {spec?.openapi || '3.0.3'}
            </span>
            <span className="rounded bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
              v{spec?.info.version || '1.2.0'} Stable
            </span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            AnimatePro Developer API & Reference
          </h2>
          <p className="text-xs text-mist-400 max-w-2xl leading-relaxed">
            RESTful API standard covering scene construction, GPU cloud rendering pipelines, media assets, generative motion models, and real-time webhook telemetry.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSpec}
            className="btn-ghost flex items-center gap-1.5 text-xs text-mist-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>OpenAPI JSON</span>
          </button>
          <a
            href="http://localhost:4000/api/v1/developer/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="btn-primary flex items-center gap-1.5 text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Raw Spec Endpoint</span>
          </a>
        </div>
      </div>

      {/* 2. INTERACTIVE IN-DASHBOARD API EXPLORER */}
      <div className="rounded-2xl border border-ink-800 bg-ink-950 p-6 shadow-sm">
        <div className="flex items-center justify-between pb-4 border-b border-ink-850 mb-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <Play className="h-3.5 w-3.5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-mist-100">Live API Explorer & Sandbox</h3>
              <p className="text-[11px] text-mist-500">Execute real test calls against local AnimatePro API</p>
            </div>
          </div>

          {activeKeys.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-mist-500 hidden sm:inline">Use Credential:</span>
              <select
                onChange={(e) => setExplorerToken(e.target.value)}
                className="input text-xs py-1"
              >
                <option value="">Session Auth (Default)</option>
                {activeKeys.map((k) => (
                  <option key={k.id} value={k.key_prefix}>
                    {k.name} ({k.key_prefix}...)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Request Form */}
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <select
                value={explorerMethod}
                onChange={(e) => setExplorerMethod(e.target.value as any)}
                className={cn(
                  'input font-mono font-bold text-xs w-28 text-center',
                  explorerMethod === 'GET' ? 'text-emerald-400' : explorerMethod === 'POST' ? 'text-brand-400' : 'text-amber-400'
                )}
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>

              <input
                type="text"
                value={explorerEndpoint}
                onChange={(e) => setExplorerEndpoint(e.target.value)}
                placeholder="/api/v1/projects"
                className="input flex-1 font-mono text-xs"
              />
            </div>

            {['POST', 'PUT', 'PATCH'].includes(explorerMethod) && (
              <div>
                <span className="font-semibold text-mist-400 block mb-1">JSON Request Body:</span>
                <textarea
                  rows={6}
                  value={explorerBody}
                  onChange={(e) => setExplorerBody(e.target.value)}
                  className="input w-full font-mono text-[11px] leading-relaxed"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-mist-500">
                Target: <code className="text-mist-300">http://localhost:4000{explorerEndpoint}</code>
              </span>
              <button
                type="button"
                disabled={executeMutation.isPending}
                onClick={() => {
                  let parsedBody = undefined;
                  if (['POST', 'PUT', 'PATCH'].includes(explorerMethod) && explorerBody.trim()) {
                    try {
                      parsedBody = JSON.parse(explorerBody);
                    } catch {
                      toast.error('Invalid JSON body syntax');
                      return;
                    }
                  }
                  executeMutation.mutate({
                    endpoint: explorerEndpoint,
                    method: explorerMethod,
                    headers: explorerToken ? { Authorization: `Bearer ${explorerToken}` } : {},
                    body: parsedBody,
                  });
                }}
                className="btn-primary flex items-center gap-1.5 text-xs px-4"
              >
                {executeMutation.isPending ? <Spinner /> : <Play className="h-3.5 w-3.5" />}
                <span>Send Request</span>
              </button>
            </div>
          </div>

          {/* Response Inspector */}
          <div className="rounded-xl border border-ink-850 bg-ink-900/60 p-4 text-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2 border-b border-ink-800 mb-2">
                <span className="font-bold text-mist-300">Response Console</span>
                {explorerResult && (
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded font-bold',
                        explorerResult.status < 300
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      )}
                    >
                      HTTP {explorerResult.status}
                    </span>
                    <span className="text-mist-500">{explorerResult.durationMs}ms</span>
                  </div>
                )}
              </div>

              {!explorerResult ? (
                <div className="py-12 text-center text-mist-500 italic text-[11px]">
                  Click "Send Request" to inspect the live response body and HTTP headers.
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] uppercase font-semibold text-mist-500">JSON Body:</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(JSON.stringify(explorerResult.body, null, 2), 'body')}
                        className="text-mist-500 hover:text-white"
                      >
                        {copiedCode === 'body' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                    <pre className="rounded-lg border border-ink-800 bg-ink-950 p-2.5 font-mono text-[11px] text-emerald-400 overflow-x-auto max-h-48">
                      {JSON.stringify(explorerResult.body, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. API REFERENCE CATALOG */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTag('all')}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-semibold transition',
                selectedTag === 'all'
                  ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
                  : 'text-mist-400 hover:text-white'
              )}
            >
              All Categories ({endpointList.length})
            </button>
            {uniqueTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={cn(
                  'px-3 py-1 rounded-lg text-xs font-semibold transition',
                  selectedTag === tag
                    ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
                    : 'text-mist-400 hover:text-white'
                )}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-mist-500" />
            <input
              type="text"
              placeholder="Filter endpoints..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input pl-9 w-full text-xs"
            />
          </div>
        </div>

        {/* Endpoints Cards */}
        {specQuery.isLoading ? (
          <PageLoader />
        ) : filteredEndpoints.length === 0 ? (
          <Empty title="No endpoints found" body="Try relaxing your category or search filter." />
        ) : (
          <div className="space-y-3">
            {filteredEndpoints.map((ep) => {
              const snippetCurl = `curl -X ${ep.method} "http://localhost:4000/api/v1${ep.path}" \\\n  -H "Authorization: Bearer YOUR_API_KEY" \\\n  -H "Content-Type: application/json"`;

              return (
                <div
                  key={`${ep.method}-${ep.path}`}
                  className="rounded-xl border border-ink-800 bg-ink-950 p-4 shadow-sm hover:border-ink-750 transition"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 font-mono text-[11px] font-bold',
                            ep.method === 'GET'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : ep.method === 'POST'
                              ? 'bg-brand-500/20 text-brand-300'
                              : 'bg-amber-500/20 text-amber-300'
                          )}
                        >
                          {ep.method}
                        </span>
                        <code className="font-mono text-xs font-bold text-white">
                          /api/v1{ep.path}
                        </code>
                        <span className="rounded bg-ink-850 px-2 py-0.5 text-[10px] text-mist-400">
                          {ep.tag}
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-mist-300">{ep.summary}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadIntoExplorer(ep.path, ep.method)}
                        className="btn-ghost flex items-center gap-1 text-xs text-brand-300 hover:bg-brand-500/10"
                      >
                        <Play className="h-3 w-3" />
                        <span>Test in Explorer</span>
                      </button>
                    </div>
                  </div>

                  {/* Scopes & cURL Snippet */}
                  <div className="mt-3 pt-3 border-t border-ink-850 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-mist-500">
                      <span>Required Scope:</span>
                      {ep.scopes && ep.scopes.length > 0 ? (
                        ep.scopes.map((sc) => (
                          <code key={sc} className="rounded bg-ink-850 px-1.5 py-0.5 font-mono text-[10px] text-brand-400">
                            {sc}
                          </code>
                        ))
                      ) : (
                        <span className="italic text-mist-600">Bearer Auth</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy(snippetCurl, `${ep.method}-${ep.path}`)}
                      className="flex items-center gap-1 text-[11px] text-mist-400 hover:text-white"
                    >
                      {copiedCode === `${ep.method}-${ep.path}` ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>Copy cURL</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
