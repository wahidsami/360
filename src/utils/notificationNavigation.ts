import type { Notification } from '../types';

const INTERNAL_PATH = /^\/app(?:\/(?:dashboard|clients(?:\/[A-Za-z0-9_-]+(?:\/edit)?)?|projects(?:\/[A-Za-z0-9_-]+(?:\/(?:edit|report-builder\/[A-Za-z0-9_-]+))?)?|findings(?:\/[A-Za-z0-9_-]+)?|reports|settings|admin\/(?:users|roles|report-templates|workspace-templates)))?$/;

export function getNotificationDestination(notification: Pick<Notification, 'linkUrl' | 'entityId' | 'entityType'>, origin = window.location.origin): string | undefined {
  const link = notification.linkUrl?.trim();
  if (link && link.startsWith('/') && !link.startsWith('//') && !link.includes('\\') && !/%2f|%5c|%0[0-9a-f]|%1[0-9a-f]/i.test(link)) {
    try {
      const parsed = new URL(link, origin);
      if (parsed.origin !== origin || !INTERNAL_PATH.test(parsed.pathname) || parsed.hash) return undefined;
      if (parsed.search) {
        const match = parsed.pathname.match(/^\/app\/projects\/([A-Za-z0-9_-]+)$/);
        const params = [...parsed.searchParams.entries()];
        const tab = parsed.searchParams.get('tab');
        const taskId = parsed.searchParams.get('taskId');
        if (match && tab === 'tasks' && (params.length === 1 || (params.length === 2 && taskId && /^[A-Za-z0-9_-]+$/.test(taskId))) && params.every(([key]) => key === 'tab' || key === 'taskId')) {
          const notificationTaskId = (notification.entityType || '').toLowerCase() === 'task' && notification.entityId && /^[A-Za-z0-9_-]+$/.test(notification.entityId)
            ? notification.entityId
            : null;
          const selectedTaskId = notificationTaskId || taskId;
          return `${parsed.pathname}?tab=tasks${selectedTaskId ? `&taskId=${encodeURIComponent(selectedTaskId)}` : ''}`;
        }
        return undefined;
      }
      return parsed.pathname;
    } catch { /* Use the entity fallback below when the supplied link is malformed. */ }
  }
  const id = notification.entityId;
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return undefined;
  switch ((notification.entityType || '').toLowerCase().replace(/-/g, '_')) {
    case 'client': return `/app/clients/${id}`;
    case 'project': return `/app/projects/${id}`;
    case 'task': return undefined;
    case 'finding': return `/app/findings/${id}`;
    case 'report': return '/app/reports';
    case 'project_report': return '/app/reports';
    default: return undefined;
  }
}
