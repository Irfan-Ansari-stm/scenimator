'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { notifText } from '@/lib/notif';
import { timeAgo } from '@/lib/utils';
import { useRealtimeNotifications } from '@/lib/useRealtimeNotifications';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  useRealtimeNotifications();

  const { data: rawData = [] } = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api.notifications.list(true),
    refetchInterval: 30_000,
  });

  const notifications = Array.isArray(rawData) ? rawData : (rawData as any)?.notifications || [];
  const unreadCount = notifications.length;

  const read = useMutation({
    mutationFn: api.notifications.read,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications', 'unread'] });
    },
  });

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative rounded-md p-2 text-mist-300 hover:bg-ink-700"
        aria-label={`Notifications (${unreadCount} unread)`}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-key-500 px-1 text-[10px] font-bold text-ink-950">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-84 rounded-xl border border-ink-600 bg-ink-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-ink-700 px-4 py-2.5 text-sm font-semibold text-mist-100">
            <span>Unread Notifications</span>
            <Link
              onClick={() => setOpen(false)}
              href="/notifications/center"
              className="text-xs font-medium text-brand-300 hover:underline"
            >
              Open Center
            </Link>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {notifications.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-mist-500">You're all caught up.</li>
            )}
            {notifications.slice(0, 8).map((n: any) => (
              <li key={n.id} className="flex items-start gap-2.5 border-b border-ink-800 px-4 py-3 text-sm last:border-0 hover:bg-ink-850/60 transition">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-mist-100 text-xs truncate">{n.title || notifText(n)}</p>
                  {n.description && <p className="text-[11px] text-mist-400 line-clamp-1 mt-0.5">{n.description}</p>}
                  <p className="mt-1 text-[10px] text-mist-500">{timeAgo(n.created_at)}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                  {n.action_url && (
                    <Link
                      href={n.action_url}
                      onClick={() => setOpen(false)}
                      className="text-[11px] text-brand-400 hover:underline font-medium"
                    >
                      View
                    </Link>
                  )}
                  <button
                    className="text-[11px] text-mist-400 hover:text-mist-200 hover:underline"
                    onClick={() => read.mutate(n.id)}
                  >
                    Done
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
