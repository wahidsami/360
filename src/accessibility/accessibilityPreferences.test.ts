import { afterEach, describe, expect, it } from 'vitest';
import { AccessibilityPreferencesStore, DEFAULT_ACCESSIBILITY_PREFERENCES, normalizeAccessibilityPreferences } from './accessibilityPreferences';
import { speechGuidance } from './speechGuidance';

describe('accessibility preferences', () => {
  afterEach(() => {
    speechGuidance.stop();
    speechGuidance.configure({ enabled: false, announcements: DEFAULT_ACCESSIBILITY_PREFERENCES.announcements });
  });

  it('uses safe defaults for users without saved accessibility settings', () => {
    expect(normalizeAccessibilityPreferences(undefined)).toEqual(DEFAULT_ACCESSIBILITY_PREFERENCES);
    expect(normalizeAccessibilityPreferences({ assistantEnabled: false })).toMatchObject({
      assistantEnabled: false,
      spokenGuidanceEnabled: false,
      readingDetail: 'concise',
      pushToTalkEnabled: false,
      announcements: DEFAULT_ACCESSIBILITY_PREFERENCES.announcements,
    });
  });

  it('hydrates saved preferences and configures the shared speech service', () => {
    const store = new AccessibilityPreferencesStore();
    store.hydrate({
      assistantEnabled: false,
      spokenGuidanceEnabled: true,
      readingDetail: 'detailed',
      announcements: { tableExploration: false },
      pushToTalkEnabled: true,
    });
    expect(store.getSnapshot()).toMatchObject({
      loaded: true,
      preferences: {
        assistantEnabled: false,
        spokenGuidanceEnabled: true,
        readingDetail: 'detailed',
        pushToTalkEnabled: true,
        announcements: { tableExploration: false, navigation: true },
      },
    });
    expect(speechGuidance.getSnapshot().enabled).toBe(true);
  });

  it('turning spoken guidance off immediately disables the shared speech service', () => {
    const store = new AccessibilityPreferencesStore();
    store.setPreferences({ ...DEFAULT_ACCESSIBILITY_PREFERENCES, spokenGuidanceEnabled: true });
    speechGuidance.read('Current reading', 'en');
    speechGuidance.announce('Queued status', 'en');

    store.setPreferences({ ...DEFAULT_ACCESSIBILITY_PREFERENCES, spokenGuidanceEnabled: false });

    expect(speechGuidance.getSnapshot()).toMatchObject({ enabled: false, speaking: false, queued: 0, sessionActive: false });
    expect(speechGuidance.read('Should not be read', 'en')).toBe(false);
  });

  it('enabling speech alone does not start a reading session', () => {
    const store = new AccessibilityPreferencesStore();
    store.setPreferences({ ...DEFAULT_ACCESSIBILITY_PREFERENCES, spokenGuidanceEnabled: true });
    expect(speechGuidance.getSnapshot()).toMatchObject({ enabled: true, speaking: false, queued: 0, sessionActive: false });
  });
});
