export interface LocalSpeechRecognitionResultEvent extends Event {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

export interface LocalSpeechRecognitionErrorEvent extends Event {
  error: string;
}

export interface LocalSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally: boolean;
  onstart: (() => void) | null;
  onresult: ((event: LocalSpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: LocalSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type LocalSpeechRecognitionFactory = () => LocalSpeechRecognition | null;

type SpeechRecognitionConstructor = new () => LocalSpeechRecognition;

export const createLocalSpeechRecognition: LocalSpeechRecognitionFactory = () => {
  try {
    if (typeof window === 'undefined') return null;
    const speechWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) return null;
    const recognition = new Recognition();
    // Do not use browsers that can only send recognition audio to an external service.
    if (!('processLocally' in recognition)) return null;
    recognition.processLocally = true;
    return recognition.processLocally === true ? recognition : null;
  } catch {
    return null;
  }
};

export function speechRecognitionLanguage(language: string) {
  return language.toLowerCase().startsWith('ar') ? 'ar-SA' : 'en-US';
}
