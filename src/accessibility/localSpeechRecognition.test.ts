import { afterEach, describe, expect, it } from 'vitest';
import { createLocalSpeechRecognition, speechRecognitionLanguage } from './localSpeechRecognition';

describe('local speech recognition capability', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'SpeechRecognition');
    Reflect.deleteProperty(window, 'webkitSpeechRecognition');
  });

  it('requires local processing and selects the application language family', () => {
    class LocalRecognition {
      processLocally = false;
    }
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: LocalRecognition });
    const recognition = createLocalSpeechRecognition();
    expect(recognition?.processLocally).toBe(true);
    expect(speechRecognitionLanguage('ar')).toBe('ar-SA');
    expect(speechRecognitionLanguage('en')).toBe('en-US');
  });

  it('rejects recognition implementations without a local-only mode', () => {
    class RemoteCapableRecognition {}
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: RemoteCapableRecognition });
    expect(createLocalSpeechRecognition()).toBeNull();
  });

  it('handles missing browser recognition gracefully', () => {
    expect(createLocalSpeechRecognition()).toBeNull();
  });
});
