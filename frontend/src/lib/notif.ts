import type { Notification } from './types';
export const NOTIF_LABEL: Record<string, string> = { export_finished: 'Export finished', ai_generation_ready: 'AI animation ready', comment_mention: 'New comment on your project', product_updates: 'Product updates', weekly_usage_summary: 'Weekly usage summary' };
export const NOTIF_DESC: Record<string, string> = { export_finished: 'When a render finishes or fails.', ai_generation_ready: 'When an AI Animate request completes.', comment_mention: 'When someone comments on a project you own.', product_updates: 'New features and improvements.', weekly_usage_summary: 'A weekly digest of your plan usage.' };
export const notifText = (n: Notification) => NOTIF_LABEL[n.notification_type] || n.notification_type.replace(/_/g, ' ');
