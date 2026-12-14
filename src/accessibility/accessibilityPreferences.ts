import { speechGuidance, SpeechAnnouncementPreferences } from './speechGuidance';

export interface AccessibilityPreferences {
  assistantEnabled: boolean;
  spokenGuidanceEnabled: boolean;
  readingDetail: 'concise' | 'detailed';
  announcements: SpeechAnnouncementPreferences;
  pushToTalkEnabled: boolean;
}

export interface AccessibilityPreferenceSnapshot {
  loaded: boolean;
  preferences: AccessibilityPreferences;
}

export const DEFAULT_ACCESSIBILITY_PREFERENCES: AccessibilityPreferences = {
  assistantEnabled: true,
  spokenGuidanceEnabled: false,
  readingDetail: 'concise',
  announcements: {
    navigation: true,
    tableExploration: true,
    loadingProgress: true,
    errorsWarnings: true,
    completionExports: true,
  },
  pushToTalkEnabled: false,
};

function plainObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function normalizeAccessibilityPreferences(value: unknown): AccessibilityPreferences {
  const source = plainObject(value);
  const announcements = plainObject(source.announcements);
  return {
    assistantEnabled: typeof source.assistantEnabled === 'boolean' ? source.assistantEnabled : DEFAULT_ACCESSIBILITY_PREFERENCES.assistantEnabled,
    spokenGuidanceEnabled: source.spokenGuidanceEnabled === true,
    readingDetail: source.readingDetail === 'detailed' ? 'detailed' : 'concise',
    announcements: {
      navigation: typeof announcements.navigation === 'boolean' ? announcements.navigation : true,
      tableExploration: typeof announcements.tableExploration === 'boolean' ? announcements.tableExploration : true,
      loadingProgress: typeof announcements.loadingProgress === 'boolean' ? announcements.loadingProgress : true,
      errorsWarnings: typeof announcements.errorsWarnings === 'boolean' ? announcements.errorsWarnings : true,
      completionExports: typeof announcements.completionExports === 'boolean' ? announcements.completionExports : true,
    },
    pushToTalkEnabled: source.pushToTalkEnabled === true,
  };
}

export class AccessibilityPreferencesStore {
  private state: AccessibilityPreferenceSnapshot = {
    loaded: false,
    preferences: { ...DEFAULT_ACCESSIBILITY_PREFERENCES, announcements: { ...DEFAULT_ACCESSIBILITY_PREFERENCES.announcements } },
  };
  private listeners = new Set<() => void>();

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  hydrate(value: unknown) {
    this.setPreferences(normalizeAccessibilityPreferences(value), true);
  }

  setPreferences(value: AccessibilityPreferences, loaded = true) {
    const preferences = normalizeAccessibilityPreferences(value);
    this.state = { loaded, preferences };
    speechGuidance.configure({ enabled: preferences.spokenGuidanceEnabled, announcements: preferences.announcements });
    this.listeners.forEach((listener) => listener());
  }

  reset() {
    this.setPreferences(DEFAULT_ACCESSIBILITY_PREFERENCES, false);
  }
}

export const accessibilityPreferences = new AccessibilityPreferencesStore();
