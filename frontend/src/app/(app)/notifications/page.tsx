'use client';
import { Bell, Check } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Empty, PageHeader, PageLoader, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { notifText } from '@/lib/notif';
import { fmtDateTime } from '@/lib/utils';

export default function NotificationsPage() {
  const qc = useQueryClient(); const [tab, setTab] = useState<'all' | 'unread'>('unread');
  const { data, isLoading } = useQuery({ queryKey: ['notifications', tab], queryFn: () => api.notifications.list(tab === 'unread') });
  const read = useMutation({ mutationFn: api.notifications.read, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const markAll = () => Promise.all((data || []).filter((n) => !n.read_at).map((n) => read.mutateAsync(n.id)));
  return (
    <>
      <PageHeader title="Notifications" actions={<button className="btn-ghost" onClick={markAll} disabled={!data?.some((n) => !n.read_at)}><Check className="h-4 w-4" />Mark all read</button>} />
      <Tabs tabs={[{ id: 'unread', label: 'Unread' }, { id: 'all', label: 'All' }]} value={tab} onChange={setTab} />
      {isLoading ? <PageLoader /> : !data?.length ? <Empty icon={<Bell className="h-8 w-8" />} title="Nothing new" body="Export, AI and comment updates will show up here." /> : (
        <ul className="panel divide-y divide-ink-700">
          {data.map((n) => (
            <li key={n.id} className="flex items-center gap-3 px-4 py-3">
              <span className={`h-2 w-2 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-key-500'}`} />
              <div className="flex-1"><p className="text-sm font-medium">{notifText(n)}</p><p className="text-xs text-mist-500">{fmtDateTime(n.created_at)}{n.payload?.projectId && <> · <a className="text-brand-300 hover:underline" href={`/editor/${n.payload.projectId}`}>Open project</a></>}</p></div>
              {!n.read_at && <button className="text-xs text-brand-300 hover:underline" onClick={() => read.mutate(n.id)}>Mark read</button>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
