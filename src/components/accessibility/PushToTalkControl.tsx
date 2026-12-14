import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { VoiceCommand, parseVoiceCommand } from '../../accessibility/speechCommands';
import {
  createLocalSpeechRecognition,
  LocalSpeechRecognition,
  LocalSpeechRecognitionErrorEvent,
  LocalSpeechRecognitionFactory,
  LocalSpeechRecognitionResultEvent,
  speechRecognitionLanguage,
} from '../../accessibility/localSpeechRecognition';
import { Button } from '../ui/UIComponents';

type PushToTalkStatus = 'idle' | 'listening' | 'processing' | 'success' | 'error';
export interface PushToTalkCommandResult { success: boolean; message: string }

interface PushToTalkControlProps {
  enabled: boolean;
  globalSpeechEnabled: boolean;
  language: string;
  routeKey: string;
  onCommand: (command: VoiceCommand) => PushToTalkCommandResult;
  recognitionFactory?: LocalSpeechRecognitionFactory;
}

export const PushToTalkControl: React.FC<PushToTalkControlProps> = ({
  enabled,
  globalSpeechEnabled,
  language,
  routeKey,
  onCommand,
  recognitionFactory = createLocalSpeechRecognition,
}) => {
  const { t } = useTranslation();
  const [status, setStatus] = useState<PushToTalkStatus>('idle');
  const [message, setMessage] = useState('');
  const [transcript, setTranscript] = useState('');
  const recognitionRef = useRef<LocalSpeechRecognition | null>(null);
  const pendingTranscriptRef = useRef('');
  const heldRef = useRef(false);
  const ignoreClickRef = useRef(false);
  const processingTimerRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  const statusRef = useRef(status);
  statusRef.current = status;
  const available = enabled && globalSpeechEnabled;

  const clearProcessingTimer = () => {
    if (processingTimerRef.current !== null) window.clearTimeout(processingTimerRef.current);
    processingTimerRef.current = null;
  };

  const cancel = (discardResult: boolean) => {
    heldRef.current = false;
    ignoreClickRef.current = false;
    clearProcessingTimer();
    if (discardResult) generationRef.current += 1;
    if (discardResult) pendingTranscriptRef.current = '';
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    try { recognition?.abort(); } catch { /* Recognition may already have stopped. */ }
    setStatus('idle');
  };

  const scheduleCommand = (recognized: string, generation: number) => {
    if (generation !== generationRef.current || !recognized || processingTimerRef.current !== null) return;
    setMessage(t('ptt_processing'));
    setStatus('processing');
    processingTimerRef.current = window.setTimeout(() => {
      if (generation !== generationRef.current) return;
      const command = parseVoiceCommand(recognized, language);
      const result = onCommand(command);
      setMessage(result.message);
      setStatus(result.success ? 'success' : 'error');
      processingTimerRef.current = null;
    }, 180);
  };

  useEffect(() => {
    cancel(true);
    setTranscript('');
    setMessage('');
    // A route or language change invalidates any pending recognition result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, language]);

  useEffect(() => {
    const stopOnContextLoss = () => {
      if (document.visibilityState === 'hidden' || !document.hasFocus()) cancel(true);
    };
    document.addEventListener('visibilitychange', stopOnContextLoss);
    window.addEventListener('blur', stopOnContextLoss);
    return () => {
      document.removeEventListener('visibilitychange', stopOnContextLoss);
      window.removeEventListener('blur', stopOnContextLoss);
      generationRef.current += 1;
      clearProcessingTimer();
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      try { recognition?.abort(); } catch { /* Recognition may already have stopped. */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!available && recognitionRef.current) {
      cancel(true);
      setTranscript('');
      setMessage('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available]);

  const start = (held: boolean) => {
    if (!available || recognitionRef.current) return;
    const recognition = recognitionFactory();
    if (!recognition) {
      setMessage(t('ptt_unsupported'));
      setStatus('error');
      return;
    }
    const generation = ++generationRef.current;
    heldRef.current = held;
    pendingTranscriptRef.current = '';
    recognitionRef.current = recognition;
    recognition.lang = speechRecognitionLanguage(language);
    recognition.continuous = held;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    let gotResult = false;
    let gotError = false;
    setTranscript('');
    setMessage(t('ptt_listening'));
    setStatus('listening');

    recognition.onstart = () => {
      if (generation === generationRef.current) setStatus('listening');
    };
    recognition.onresult = (event: LocalSpeechRecognitionResultEvent) => {
      if (generation !== generationRef.current) return;
      const recognized = event.results?.[0]?.[0]?.transcript?.trim() || '';
      if (!recognized || pendingTranscriptRef.current) return;
      gotResult = true;
      pendingTranscriptRef.current = recognized;
      setTranscript(recognized);
      if (heldRef.current) setMessage(t('ptt_release_to_submit'));
      else scheduleCommand(recognized, generation);
    };
    recognition.onerror = (event: LocalSpeechRecognitionErrorEvent) => {
      if (generation !== generationRef.current) return;
      gotError = true;
      clearProcessingTimer();
      const errorMessage = event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? t('ptt_permission_denied')
        : event.error === 'language-not-supported'
          ? t('ptt_language_unavailable')
          : event.error === 'no-speech'
            ? t('ptt_no_speech')
            : t('ptt_recognition_error');
      setMessage(errorMessage);
      setStatus('error');
      recognitionRef.current = null;
      heldRef.current = false;
    };
    recognition.onend = () => {
      if (generation !== generationRef.current) return;
      recognitionRef.current = null;
      if (!gotResult && !gotError) {
        heldRef.current = false;
        setMessage(t('ptt_no_speech'));
        setStatus('error');
      }
    };
    try {
      // This is the only call that can trigger browser microphone permission, and it is reached only from button activation.
      recognition.start();
    } catch (error) {
      recognitionRef.current = null;
      heldRef.current = false;
      setMessage(error instanceof DOMException && error.name === 'NotAllowedError' ? t('ptt_permission_denied') : t('ptt_recognition_error'));
      setStatus('error');
    }
  };

  const release = () => {
    heldRef.current = false;
    const recognition = recognitionRef.current;
    if (recognition) {
      if (statusRef.current === 'listening') {
        setMessage(t('ptt_processing'));
        setStatus('processing');
      }
      try { recognition.stop(); } catch { cancel(true); }
    }
    // If recognition returned a final result before release, submit it now; otherwise onresult will submit after stop().
    if (pendingTranscriptRef.current) scheduleCommand(pendingTranscriptRef.current, generationRef.current);
  };

  const press = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    ignoreClickRef.current = true;
    event.currentTarget.focus();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Capture is not available in all browser contexts. */ }
    start(true);
  };

  const releasePointer = () => {
    if (!heldRef.current) return;
    release();
    window.setTimeout(() => { ignoreClickRef.current = false; }, 0);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && event.currentTarget === document.activeElement) {
      event.preventDefault();
      cancel(true);
      setMessage(t('ptt_cancelled'));
      return;
    }
    if (event.key !== ' ' || event.repeat || event.currentTarget !== document.activeElement) return;
    event.preventDefault();
    ignoreClickRef.current = true;
    start(true);
  };

  const handleKeyUp = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' || event.currentTarget !== document.activeElement) return;
    event.preventDefault();
    releasePointer();
  };

  const handleClick = () => {
    if (ignoreClickRef.current) {
      ignoreClickRef.current = false;
      return;
    }
    if (statusRef.current === 'listening' || statusRef.current === 'processing') {
      cancel(true);
      setMessage(t('ptt_cancelled'));
      return;
    }
    start(false);
  };

  const label = status === 'listening' ? t('ptt_listening') : t('ptt_button');
  return (
    <div className="space-y-1">
      <Button
        type="button"
        size="sm"
        variant={status === 'listening' ? 'outline' : 'secondary'}
        disabled={!available || status === 'processing'}
        aria-pressed={status === 'listening'}
        onPointerDown={press}
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onLostPointerCapture={releasePointer}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={() => {
          if (heldRef.current) {
            release();
            window.setTimeout(() => { ignoreClickRef.current = false; }, 0);
          }
        }}
        onClick={handleClick}
      >
        {label}
      </Button>
      {(status === 'listening' || status === 'processing') && (
        <Button type="button" size="sm" variant="ghost" onClick={() => { cancel(true); setMessage(t('ptt_cancelled')); }}>
          {t('ptt_cancel')}
        </Button>
      )}
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('ptt_local_only')}</p>
      {!enabled && <p className="text-xs text-slate-500">{t('ptt_preference_off')}</p>}
      {enabled && !globalSpeechEnabled && <p className="text-xs text-slate-500">{t('ptt_speech_required')}</p>}
      {message && <p role="status" aria-live="polite" className="text-xs text-slate-600 dark:text-slate-300">{message}</p>}
      {transcript && <p aria-live="polite" aria-atomic="true" className="text-xs text-slate-500" dir={language.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr'}>{t('ptt_recognized')}: {transcript}</p>}
    </div>
  );
};
