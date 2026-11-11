'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { session } from './api';
import { useAuth } from './auth';

export function useRealtimeNotifications() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!user) {
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      return;
    }

    const token = session.access;
    const url = `/api/notifications/stream${token ? `?token=${encodeURIComponent(token)}` : ''}`;

    let eventSource: EventSource;
    try {
      eventSource = new EventSource(url);
      esRef.current = eventSource;

      eventSource.addEventListener('connected', () => {
        // Connected to notification stream
      });

      eventSource.addEventListener('notification', (e: MessageEvent) => {
        try {
          const notif = JSON.parse(e.data);
          // Invalidate React Query caches
          qc.invalidateQueries({ queryKey: ['notifications'] });
          qc.invalidateQueries({ queryKey: ['notifications', 'unread'] });
          qc.invalidateQueries({ queryKey: ['notifications', 'stats'] });

          // Play subtle sound if enabled
          try {
            const audio = new Audio('/sounds/notification.mp3');
            audio.volume = 0.4;
            audio.play().catch(() => {});
          } catch {}

          // Surface toast notification
          toast.info(notif.title || 'New Notification', {
            description: notif.description || 'You have received an update.',
            action: notif.action_url
              ? {
                  label: 'View',
                  onClick: () => {
                    window.location.href = notif.action_url;
                  },
                }
              : undefined,
          });
        } catch (err) {
          console.warn('Failed parsing notification SSE message', err);
        }
      });

      eventSource.addEventListener('announcement', (e: MessageEvent) => {
        try {
          const ann = JSON.parse(e.data);
          qc.invalidateQueries({ queryKey: ['announcements'] });
          toast.message(`System Announcement: ${ann.title}`, {
            description: ann.description || 'A new system update was published.',
          });
        } catch {}
      });

      eventSource.onerror = () => {
        // Automatic reconnection is handled by EventSource in browser
      };
    } catch (err) {
      console.warn('Could not initialize SSE EventSource', err);
    }

    return () => {
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
    };
  }, [user, qc]);
}
