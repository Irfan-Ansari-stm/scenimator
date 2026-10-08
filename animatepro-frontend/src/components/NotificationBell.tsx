'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { notifText } from '@/lib/notif';
import { timeAgo } from '@/lib/utils';

export function NotificationBell() {
  const [open, setOpen] = useState(false); const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ['notifications', 'unread'], queryFn: () => api.notifications.list(true), refetchInterval: 30_000 });
  const read = useMutation({ mutationFn: api.notifications.read, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="relative rounded-md p-2 text-mist-300 hover:bg-ink-700" aria-label={`Notifications (${data.length} unread)`}>
        <Bell className="h-5 w-5" />
        {data.length > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-key-500 px-1 text-[10px] font-bold text-ink-950">{data.length}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-ink-600 bg-ink-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-ink-700 px-4 py-2.5 text-sm font-semibold">Unread<Link onClick={() => setOpen(false)} href="/notifications" className="text-xs font-medium text-brand-300">See all</Link></div>
          <ul className="max-h-80 overflow-y-auto">
            {data.length === 0 && <li className="px-4 py-6 text-center text-sm text-mist-500">You're all caught up.</li>}
            {data.slice(0, 8).map((n) => (
              <li key={n.id} className="flex items-start gap-2 border-b border-ink-800 px-4 py-3 text-sm last:border-0">
                <div className="flex-1"><p>{notifText(n)}</p><p className="mt-0.5 text-xs text-mist-700">{timeAgo(n.created_at)}</p></div>
                <button className="text-xs text-brand-300 hover:underline" onClick={() => read.mutate(n.id)}>Mark read</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
