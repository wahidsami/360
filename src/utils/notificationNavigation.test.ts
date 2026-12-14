import { describe, expect, it } from 'vitest';
import { getNotificationDestination } from './notificationNavigation';

describe('notification navigation', () => {
  it('accepts only known same-site application paths', () => {
    expect(getNotificationDestination({ linkUrl: '/app/projects/p-1?tab=tasks', entityId: null, entityType: null }, 'https://arena.test')).toBe('/app/projects/p-1?tab=tasks');
    expect(getNotificationDestination({ linkUrl: 'https://attacker.test/app/projects/p-1', entityId: null, entityType: null }, 'https://arena.test')).toBeUndefined();
    expect(getNotificationDestination({ linkUrl: '//attacker.test/app/projects/p-1', entityId: null, entityType: null }, 'https://arena.test')).toBeUndefined();
    expect(getNotificationDestination({ linkUrl: '/app/not-a-route', entityId: null, entityType: null }, 'https://arena.test')).toBeUndefined();
  });

  it('uses known entity fallbacks and safely ignores unavailable entities', () => {
    expect(getNotificationDestination({ linkUrl: null, entityId: 'client-1', entityType: 'client' }, 'https://arena.test')).toBe('/app/clients/client-1');
    expect(getNotificationDestination({ linkUrl: null, entityId: '../secret', entityType: 'project' }, 'https://arena.test')).toBeUndefined();
    expect(getNotificationDestination({ linkUrl: null, entityId: null, entityType: 'invoice' }, 'https://arena.test')).toBeUndefined();
  });
});
