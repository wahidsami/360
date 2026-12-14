import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { isValidElement, ReactNode } from 'react';
import { resolveValue, useToasterStore } from 'react-hot-toast';
import { speechGuidance } from '../../accessibility/speechGuidance';
import { useLiveRegionSpeech } from '../../accessibility/useLiveRegionSpeech';

interface SpokenGuidanceBridgeProps {
  language: string;
}

function plainText(value: ReactNode): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(plainText).filter(Boolean).join(' ');
  if (isValidElement<{ children?: ReactNode }>(value)) return plainText(value.props.children);
  return '';
}

export const SpokenGuidanceBridge: React.FC<SpokenGuidanceBridgeProps> = ({ language }) => {
  const { toasts } = useToasterStore();
  const announced = useRef(new Map<string, string>());
  const state = useSyncExternalStore(speechGuidance.subscribe, speechGuidance.getSnapshot, speechGuidance.getSnapshot);
  useLiveRegionSpeech(language);

  useEffect(() => {
    const currentIds = new Set<string>();
    for (const toast of toasts) {
      currentIds.add(toast.id);
      const message = plainText(resolveValue(toast.message, toast));
      if (!message || announced.current.get(toast.id) === message) continue;
      announced.current.set(toast.id, message);
      if (!toast.visible || toast.dismissed || !state.sessionActive || state.muted) continue;
      const priority = toast.type === 'error' || toast.type === 'success' ? 'important' : 'normal';
      const category = toast.type === 'error'
        ? 'errorsWarnings'
        : toast.type === 'loading'
          ? 'loadingProgress'
          : 'completionExports';
      speechGuidance.announce(message, language, priority, `toast:${toast.id}:${message}`, category);
    }
    for (const id of announced.current.keys()) {
      if (!currentIds.has(id)) announced.current.delete(id);
    }
  }, [toasts, language, state.sessionActive, state.muted]);

  return null;
};
