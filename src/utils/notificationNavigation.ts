import type { Notification } from '../types';

const INTERNAL_PATH = /^\/app(?:\/(?:dashboard|clients(?:\/[A-Za-z0-9_-]+(?:\/edit)?)?|projects(?:\/[A-Za-z0-9_-]+(?:\/(?:edit|report-builder\/[A-Za-z0-9_-]+))?)?|findings(?:\/[A-Za-z0-9_-]+)?|reports|settings|admin\/(?:users|roles|report-templates|workspace-templates)))?$/;

export function getNotificationDestination(notification: Pick<Notification, 'linkUrl' | 'entityId' | 'entityType'>, origin = window.location.origin): string | undefined {
  const link = notification.linkUrl?.trim();
  if (link && link.startsWith('/') && !link.startsWith('//') && !link.includes('\\') && !/%2f|%5c|%0[0-9a-f]|%1[0-9a-f]/i.test(link)) {
    try {
      const parsed = new URL(link, origin);
      if (parsed.origin === origin && INTERNAL_PATH.test(parsed.pathname)) return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch { /* Use the entity fallback below when the supplied link is malformed. */ }
  }
  const id = notification.entityId;
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return undefined;
  switch ((notification.entityType || '').toLowerCase().replace(/-/g, '_')) {
    case 'client': return `/app/clients/${id}`;
    case 'project': return `/app/projects/${id}`;
    case 'finding': return `/app/findings/${id}`;
    case 'report': return '/app/reports';
    case 'project_report': return '/app/reports';
    default: return undefined;
  }
}
