export type SpeechPriority = 'normal' | 'important' | 'user';
export type SpeechAnnouncementCategory = 'navigation' | 'tableExploration' | 'loadingProgress' | 'errorsWarnings' | 'completionExports';

export interface SpeechAnnouncementPreferences {
  navigation: boolean;
  tableExploration: boolean;
  loadingProgress: boolean;
  errorsWarnings: boolean;
  completionExports: boolean;
}

export const DEFAULT_SPEECH_ANNOUNCEMENTS: SpeechAnnouncementPreferences = {
  navigation: true,
  tableExploration: true,
  loadingProgress: true,
  errorsWarnings: true,
  completionExports: true,
};

export interface SpeechGuidanceState {
  supported: boolean;
  enabled: boolean;
  muted: boolean;
  sessionActive: boolean;
  speaking: boolean;
  paused: boolean;
  queued: number;
  voicesAvailable: number;
}

export interface SpeechPlatform {
  synthesis: Pick<SpeechSynthesis, 'getVoices' | 'speak' | 'cancel' | 'pause' | 'resume'> & Partial<Pick<SpeechSynthesis, 'addEventListener' | 'removeEventListener'>>;
  createUtterance: (text: string) => SpeechSynthesisUtterance;
}

interface SpeechRequest {
  text: string;
  language: string;
  priority: SpeechPriority;
  type: 'reading' | 'announcement';
  dedupeKey?: string;
  category?: SpeechAnnouncementCategory;
}

function browserSpeechPlatform(): SpeechPlatform | null {
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return null;
    return {
      synthesis: window.speechSynthesis,
      createUtterance: (text) => new SpeechSynthesisUtterance(text),
    };
  } catch {
    return null;
  }
}

export function normalizeSpeechLanguage(language: string) {
  const value = language.trim().replace('_', '-');
  return value.toLowerCase().startsWith('ar') ? (value || 'ar') : (value || 'en');
}

export function selectSpeechVoice(voices: SpeechSynthesisVoice[], language: string): SpeechSynthesisVoice | null {
  const normalized = normalizeSpeechLanguage(language).toLowerCase();
  const family = normalized.split('-')[0];
  const matching = voices.filter((voice) => voice.lang.toLowerCase().replace('_', '-') === normalized);
  const familyMatching = matching.length
    ? matching
    : voices.filter((voice) => voice.lang.toLowerCase().replace('_', '-').split('-')[0] === family);
  return familyMatching.find((voice) => voice.default) || familyMatching.find((voice) => voice.localService) || familyMatching[0] || null;
}

export class SpeechGuidanceService {
  private readonly platform: SpeechPlatform | null;
  private readonly voiceWaitMs: number;
  private voices: SpeechSynthesisVoice[] = [];
  private queue: SpeechRequest[] = [];
  private activeRequest: SpeechRequest | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private paused = false;
  private muted = false;
  private sessionActive = false;
  private enabled = true;
  private announcementPreferences: SpeechAnnouncementPreferences = { ...DEFAULT_SPEECH_ANNOUNCEMENTS };
  private generation = 0;
  private voiceWaiters = new Set<() => void>();
  private listeners = new Set<() => void>();
  private recentAnnouncements = new Map<string, number>();
  private state: SpeechGuidanceState;
  private readonly onVoicesChanged = () => {
    this.refreshVoices();
  };

  constructor(platform: SpeechPlatform | null = browserSpeechPlatform(), voiceWaitMs = 600) {
    this.platform = platform;
    this.voiceWaitMs = voiceWaitMs;
    this.voices = this.readVoices();
    this.platform?.synthesis.addEventListener?.('voiceschanged', this.onVoicesChanged);
    this.state = this.createState();
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  isSessionActive() {
    return this.enabled && this.sessionActive && !this.muted;
  }

  isAnnouncementEnabled() {
    return this.enabled && !this.muted;
  }

  configure(options: { enabled: boolean; announcements: SpeechAnnouncementPreferences }) {
    this.announcementPreferences = { ...options.announcements };
    if (this.enabled && !options.enabled) {
      this.enabled = false;
      this.sessionActive = false;
      this.cancelCurrentAndQueue();
      return;
    }
    this.enabled = options.enabled;
    this.queue = this.queue.filter((request) => !request.category || this.announcementPreferences[request.category]);
    if (this.activeRequest?.category && !this.announcementPreferences[this.activeRequest.category]) this.cancelActiveKeepQueue();
    this.publish();
    if (!this.activeRequest) void this.pump();
  }

  getAvailableVoices() {
    this.refreshVoices();
    return [...this.voices];
  }

  read(text: string, language: string) {
    const clean = text.trim();
    if (!this.platform || !this.enabled || !clean || this.muted) return false;
    this.sessionActive = true;
    this.cancelCurrentAndQueue();
    this.queue.unshift({ text: clean, language: normalizeSpeechLanguage(language), priority: 'user', type: 'reading' });
    this.publish();
    void this.pump();
    return true;
  }

  announce(
    text: string,
    language: string,
    priority: Exclude<SpeechPriority, 'user'> = 'normal',
    dedupeKey?: string,
    category: SpeechAnnouncementCategory = 'navigation',
  ) {
    const clean = text.trim();
    if (!this.platform || !clean || !this.isAnnouncementEnabled() || !this.announcementPreferences[category]) return false;
    const key = `${normalizeSpeechLanguage(language)}:${dedupeKey || clean}`;
    const now = Date.now();
    const previous = this.recentAnnouncements.get(key);
    if (previous !== undefined && now - previous < 2500) return false;
    this.recentAnnouncements.set(key, now);
    for (const [oldKey, time] of this.recentAnnouncements) {
      if (now - time > 30_000) this.recentAnnouncements.delete(oldKey);
    }

    const request: SpeechRequest = {
      text: clean,
      language: normalizeSpeechLanguage(language),
      priority,
      type: 'announcement',
      dedupeKey: key,
      category,
    };
    if (priority === 'important' && this.activeRequest?.type === 'announcement' && this.activeRequest.priority === 'normal') {
      this.cancelActiveKeepQueue();
    }
    if (priority === 'important') {
      const firstNormal = this.queue.findIndex((queued) => queued.priority === 'normal');
      if (firstNormal >= 0) this.queue.splice(firstNormal, 0, request);
      else this.queue.push(request);
    } else {
      this.queue.push(request);
    }
    this.publish();
    void this.pump();
    return true;
  }

  announceContext(text: string, language: string, dedupeKey?: string, category: SpeechAnnouncementCategory = 'navigation') {
    if (!this.isAnnouncementEnabled() || !this.announcementPreferences[category]) return false;
    const key = `${normalizeSpeechLanguage(language)}:${dedupeKey || text.trim()}`;
    const previous = this.recentAnnouncements.get(key);
    if (previous !== undefined && Date.now() - previous < 2500) return false;
    this.queue = this.queue.filter((request) => request.type !== 'announcement' || request.priority !== 'normal');
    if (this.activeRequest?.type === 'announcement' && this.activeRequest.priority === 'normal') this.cancelActiveKeepQueue();
    return this.announce(text, language, 'normal', dedupeKey, category);
  }

  navigationChanged(pageHeading: string, language: string) {
    const shouldAnnounce = this.isAnnouncementEnabled();
    this.cancelCurrentAndQueue();
    if (shouldAnnounce && pageHeading.trim()) {
      this.announce(pageHeading.trim(), language, 'normal', `route:${pageHeading.trim()}`, 'navigation');
    }
  }

  setMuted(muted: boolean) {
    if (this.muted === muted) return;
    this.muted = muted;
    if (muted) this.cancelCurrentAndQueue();
    this.publish();
  }

  pause() {
    if (!this.platform || !this.activeRequest || this.paused) return;
    try {
      this.platform.synthesis.pause();
      this.paused = true;
      this.publish();
    } catch {
      // Keep the controls usable if a browser exposes an incomplete speech implementation.
    }
  }

  resume() {
    if (!this.platform || !this.paused) return;
    try {
      this.platform.synthesis.resume();
      this.paused = false;
      this.publish();
      if (!this.activeRequest) void this.pump();
    } catch {
      // Keep the current request intact if resume is unavailable.
    }
  }

  stop() {
    this.sessionActive = false;
    this.cancelCurrentAndQueue();
  }

  dispose() {
    this.stop();
    this.platform?.synthesis.removeEventListener?.('voiceschanged', this.onVoicesChanged);
    this.listeners.clear();
  }

  private readVoices() {
    if (!this.platform) return [];
    try {
      return this.platform.synthesis.getVoices() || [];
    } catch {
      return [];
    }
  }

  private refreshVoices() {
    this.voices = this.readVoices();
    for (const resolveIfAvailable of [...this.voiceWaiters]) resolveIfAvailable();
    this.publish();
  }

  private resolveVoice(language: string): Promise<SpeechSynthesisVoice | null> {
    const preferred = selectSpeechVoice(this.voices, language);
    if (preferred || this.voiceWaitMs <= 0 || !this.platform) return Promise.resolve(preferred);

    return new Promise((resolve) => {
      let finished = false;
      const finish = (voice: SpeechSynthesisVoice | null) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        this.voiceWaiters.delete(checkForVoice);
        resolve(voice);
      };
      const checkForVoice = () => {
        const voice = selectSpeechVoice(this.voices, language);
        if (voice) finish(voice);
      };
      const timer = setTimeout(() => finish(selectSpeechVoice(this.voices, language)), this.voiceWaitMs);
      this.voiceWaiters.add(checkForVoice);
    });
  }

  private async pump() {
    if (!this.platform || this.activeRequest || this.paused || this.muted || this.queue.length === 0) return;
    const request = this.queue.shift()!;
    this.activeRequest = request;
    const generation = ++this.generation;
    this.publish();
    const voice = await this.resolveVoice(request.language);
    if (generation !== this.generation || this.activeRequest !== request) return;
    if (this.paused) {
      this.activeRequest = null;
      this.queue.unshift(request);
      this.publish();
      return;
    }

    try {
      const utterance = this.platform.createUtterance(request.text);
      utterance.lang = request.language;
      if (voice) utterance.voice = voice;
      utterance.onend = () => this.finish(generation, request);
      utterance.onerror = () => this.finish(generation, request);
      this.activeUtterance = utterance;
      this.platform.synthesis.speak(utterance);
    } catch {
      this.finish(generation, request);
    }
  }

  private finish(generation: number, request: SpeechRequest) {
    if (generation !== this.generation || this.activeRequest !== request) return;
    this.activeRequest = null;
    this.activeUtterance = null;
    this.publish();
    void this.pump();
  }

  private cancelCurrentAndQueue() {
    this.generation += 1;
    this.queue = [];
    this.activeRequest = null;
    this.activeUtterance = null;
    this.paused = false;
    try {
      this.platform?.synthesis.cancel();
    } catch {
      // Speech can be unavailable or interrupted by the browser.
    }
    this.publish();
  }

  private cancelActiveKeepQueue() {
    this.generation += 1;
    this.activeRequest = null;
    this.activeUtterance = null;
    try {
      this.platform?.synthesis.cancel();
    } catch {
      // Speech can be unavailable or interrupted by the browser.
    }
    this.publish();
  }

  private createState(): SpeechGuidanceState {
    return {
      supported: Boolean(this.platform),
      enabled: this.enabled,
      muted: this.muted,
      sessionActive: this.sessionActive,
      speaking: Boolean(this.activeRequest),
      paused: this.paused,
      queued: this.queue.length,
      voicesAvailable: this.voices.length,
    };
  }

  private publish() {
    this.state = this.createState();
    this.listeners.forEach((listener) => listener());
  }
}

export const speechGuidance = new SpeechGuidanceService();
speechGuidance.configure({ enabled: false, announcements: DEFAULT_SPEECH_ANNOUNCEMENTS });
