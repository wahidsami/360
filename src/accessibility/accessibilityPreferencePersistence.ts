import { api } from '../services/api';
import { AccessibilityPreferences, accessibilityPreferences, DEFAULT_ACCESSIBILITY_PREFERENCES, normalizeAccessibilityPreferences } from './accessibilityPreferences';

let committed = normalizeAccessibilityPreferences(DEFAULT_ACCESSIBILITY_PREFERENCES);
let saveQueue: Promise<void> = Promise.resolve();
let revision = 0;

export function markAccessibilityPreferencesPersisted(value: unknown) {
  committed = normalizeAccessibilityPreferences(value);
}

/** Optimistically applies a preference update, serializes saves, and rolls back failed latest state. */
export function saveAccessibilityPreferences(next: AccessibilityPreferences): Promise<void> {
  const normalized = normalizeAccessibilityPreferences(next);
  const currentRevision = ++revision;
  accessibilityPreferences.setPreferences(normalized, true);

  const request = saveQueue.then(async () => {
    await api.me.updateDashboardPreferences({ accessibility: normalized });
    committed = normalized;
  });
  saveQueue = request.then(() => undefined, () => undefined);

  return request.catch((error) => {
    if (currentRevision === revision) accessibilityPreferences.setPreferences(committed, true);
    throw error;
  });
}
