import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SPEECH_ANNOUNCEMENTS, selectSpeechVoice, SpeechGuidanceService, SpeechPlatform } from './speechGuidance';

class FakeSynthesis {
  voices: SpeechSynthesisVoice[] = [];
  spoken: SpeechSynthesisUtterance[] = [];
  cancelCount = 0;
  pauseCount = 0;
  resumeCount = 0;
  private listeners = new Set<EventListener>();

  getVoices = () => this.voices;
  speak = (utterance: SpeechSynthesisUtterance) => { this.spoken.push(utterance); };
  cancel = () => { this.cancelCount += 1; };
  pause = () => { this.pauseCount += 1; };
  resume = () => { this.resumeCount += 1; };
  addEventListener = (_type: string, listener: EventListener) => { this.listeners.add(listener); };
  removeEventListener = (_type: string, listener: EventListener) => { this.listeners.delete(listener); };
  publishVoices = (voices: SpeechSynthesisVoice[]) => {
    this.voices = voices;
    this.listeners.forEach((listener) => listener(new Event('voiceschanged')));
  };
  finishCurrent = () => { this.spoken[this.spoken.length - 1]?.onend?.(new Event('end') as SpeechSynthesisEvent); };
}

function voice(lang: string, name = lang) {
  return { lang, name, default: false, localService: true, voiceURI: name } as SpeechSynthesisVoice;
}

function makeService(synthesis: FakeSynthesis, delay = 0) {
  const platform: SpeechPlatform = {
    synthesis: synthesis as unknown as SpeechPlatform['synthesis'],
    createUtterance: (text) => ({ text, lang: '', voice: null, onend: null, onerror: null }) as unknown as SpeechSynthesisUtterance,
  };
  return new SpeechGuidanceService(platform, delay);
}

describe('speech guidance service', () => {
  beforeEach(() => vi.useRealTimers());

  it('selects matching Arabic and English voices, with a locale-family fallback', () => {
    const voices = [voice('en-GB'), voice('ar-EG'), voice('ar-SA')];
    expect(selectSpeechVoice(voices, 'ar')).toBe(voices[1]);
    expect(selectSpeechVoice(voices, 'en-US')).toBe(voices[0]);
    expect(selectSpeechVoice(voices, 'fr')).toBeNull();
  });

  it('waits for delayed voiceschanged and applies the matching voice and language', async () => {
    const synthesis = new FakeSynthesis();
    const service = makeService(synthesis, 100);
    service.read('مرحبا', 'ar');
    expect(synthesis.spoken).toHaveLength(0);
    synthesis.publishVoices([voice('ar-SA')]);
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    expect(synthesis.spoken[0].lang).toBe('ar');
    expect(synthesis.spoken[0].voice?.lang).toBe('ar-SA');
    service.dispose();
  });

  it('falls back to the browser default voice when no matching voice exists', async () => {
    const synthesis = new FakeSynthesis();
    synthesis.voices = [voice('en-US')];
    const service = makeService(synthesis);
    service.read('Bonjour', 'fr');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    expect(synthesis.spoken[0].voice).toBeNull();
    expect(synthesis.spoken[0].lang).toBe('fr');
    service.dispose();
  });

  it('orders important announcements ahead of queued routine announcements', async () => {
    const synthesis = new FakeSynthesis();
    synthesis.voices = [voice('en-US')];
    const service = makeService(synthesis);
    service.read('Page introduction', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    service.announce('Loading next section', 'en', 'normal');
    service.announce('Export completed', 'en', 'important');
    synthesis.finishCurrent();
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(2));
    expect(synthesis.spoken[1].text).toBe('Export completed');
    synthesis.finishCurrent();
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(3));
    expect(synthesis.spoken[2].text).toBe('Loading next section');
    service.dispose();
  });

  it('deduplicates repeated announcements in a short window', async () => {
    const synthesis = new FakeSynthesis();
    synthesis.voices = [voice('en-US')];
    const service = makeService(synthesis);
    service.read('Page introduction', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    synthesis.finishCurrent();
    await vi.waitFor(() => expect(service.getSnapshot().speaking).toBe(false));
    expect(service.announce('Loading projects', 'en', 'normal', 'projects-loading')).toBe(true);
    expect(service.announce('Loading projects', 'en', 'normal', 'projects-loading')).toBe(false);
    service.stop();
    service.dispose();
  });

  it('user reading interrupts background speech; pause, resume, mute and stop are centralized', async () => {
    const synthesis = new FakeSynthesis();
    synthesis.voices = [voice('en-US')];
    const service = makeService(synthesis);
    service.read('Initial page', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    synthesis.finishCurrent();
    await vi.waitFor(() => expect(service.getSnapshot().speaking).toBe(false));
    service.announce('Background status', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(2));
    service.read('User selected content', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(3));
    expect(synthesis.cancelCount).toBeGreaterThan(0);
    expect(synthesis.spoken[2].text).toBe('User selected content');

    service.pause();
    expect(service.getSnapshot().paused).toBe(true);
    expect(synthesis.pauseCount).toBe(1);
    service.resume();
    expect(synthesis.resumeCount).toBe(1);
    service.announce('Queued background status', 'en');
    expect(service.getSnapshot().queued).toBe(1);
    service.stop();
    expect(service.getSnapshot()).toMatchObject({ speaking: false, queued: 0, sessionActive: false, paused: false });

    service.read('Mute test', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(4));
    service.setMuted(true);
    expect(service.getSnapshot().muted).toBe(true);
    service.setMuted(false);
    service.stop();
    expect(service.getSnapshot()).toMatchObject({ speaking: false, queued: 0, sessionActive: false, paused: false });
    service.dispose();
  });

  it('cancels stale queued and active content when the route changes', async () => {
    const synthesis = new FakeSynthesis();
    synthesis.voices = [voice('en-US')];
    const service = makeService(synthesis);
    service.read('Old page contents', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    service.announce('Old page loading state', 'en');
    service.navigationChanged('New page', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(2));
    expect(synthesis.cancelCount).toBeGreaterThan(0);
    expect(synthesis.spoken[1].text).toBe('New page');
    synthesis.finishCurrent();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(synthesis.spoken.some((item) => item.text === 'Old page loading state')).toBe(false);
    service.dispose();
  });

  it('announces navigation context from the global preference without a manual reading session', async () => {
    const synthesis = new FakeSynthesis();
    synthesis.voices = [voice('en-US')];
    const service = makeService(synthesis);
    service.configure({ enabled: true, announcements: { ...DEFAULT_SPEECH_ANNOUNCEMENTS } });
    expect(service.getSnapshot().sessionActive).toBe(false);
    expect(service.navigationChanged('Clients', 'en')).toBeUndefined();
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    expect(synthesis.spoken[0].text).toBe('Clients');
    service.configure({ enabled: false, announcements: { ...DEFAULT_SPEECH_ANNOUNCEMENTS } });
    expect(service.getSnapshot()).toMatchObject({ enabled: false, speaking: false, queued: 0 });
    service.dispose();
  });

  it('replaces stale normal context while preserving important messages', async () => {
    const synthesis = new FakeSynthesis();
    synthesis.voices = [voice('en-US')];
    const service = makeService(synthesis);
    service.configure({ enabled: true, announcements: { ...DEFAULT_SPEECH_ANNOUNCEMENTS } });
    service.announce('Focused on Search', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    service.announce('Export complete', 'en', 'important');
    service.announceContext('Focused on Clients', 'en', 'focus:clients');
    synthesis.finishCurrent();
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(2));
    expect(synthesis.spoken[1].text).toBe('Export complete');
    service.dispose();
  });

  it('reports unsupported speech and refuses to queue content', () => {
    const service = new SpeechGuidanceService(null);
    expect(service.getSnapshot().supported).toBe(false);
    expect(service.read('Page', 'en')).toBe(false);
    expect(service.announce('Status', 'en', 'important')).toBe(false);
    expect(service.getSnapshot().queued).toBe(0);
  });

  it('honors individual announcement categories and disables all speech immediately', async () => {
    const synthesis = new FakeSynthesis();
    synthesis.voices = [voice('en-US')];
    const service = makeService(synthesis);
    service.configure({
      enabled: true,
      announcements: { navigation: true, tableExploration: false, loadingProgress: true, errorsWarnings: true, completionExports: true },
    });
    service.read('User started reading', 'en');
    await vi.waitFor(() => expect(synthesis.spoken).toHaveLength(1));
    expect(service.announce('Table row', 'en', 'normal', undefined, 'tableExploration')).toBe(false);
    expect(service.announce('Loading', 'en', 'normal', undefined, 'loadingProgress')).toBe(true);
    service.configure({
      enabled: true,
      announcements: { navigation: true, tableExploration: false, loadingProgress: false, errorsWarnings: true, completionExports: true },
    });
    expect(service.getSnapshot().queued).toBe(0);

    service.configure({
      enabled: false,
      announcements: { navigation: true, tableExploration: false, loadingProgress: true, errorsWarnings: true, completionExports: true },
    });

    expect(synthesis.cancelCount).toBeGreaterThan(0);
    expect(service.getSnapshot()).toMatchObject({ enabled: false, speaking: false, queued: 0, sessionActive: false });
    expect(service.read('No automatic or manual speech while off', 'en')).toBe(false);
    service.dispose();
  });
});
