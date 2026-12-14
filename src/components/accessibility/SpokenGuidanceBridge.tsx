import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { isValidElement, ReactNode } from 'react';
import { resolveValue, useToasterStore } from 'react-hot-toast';
import { speechGuidance } from '../../accessibility/speechGuidance';
import { useLiveRegionSpeech } from '../../accessibility/useLiveRegionSpeech';
import { accessibilityPreferences } from '../../accessibility/accessibilityPreferences';
import { useTranslation } from 'react-i18next';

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
  const { t } = useTranslation();
  const { toasts } = useToasterStore();
  const announced = useRef(new Map<string, string>());
  const state = useSyncExternalStore(speechGuidance.subscribe, speechGuidance.getSnapshot, speechGuidance.getSnapshot);
  useLiveRegionSpeech(language);

  useEffect(() => {
    if (!state.enabled || state.muted || typeof document === 'undefined') return;
    let keyboardNavigation = false;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    const dialogs = new Map<HTMLElement, string>();
    const namedControl = (element: HTMLElement) => {
      const labelledBy = element.getAttribute('aria-labelledby')?.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim()).filter(Boolean).join(' ');
      const associatedLabel = element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement
        ? element.labels?.[0]?.textContent?.trim() : '';
      const label = element.getAttribute('aria-label') || labelledBy || associatedLabel || element.getAttribute('title') || element.innerText || element.textContent || '';
      const role = element.getAttribute('role') || (element instanceof HTMLButtonElement ? 'button' : element instanceof HTMLAnchorElement ? 'link' : element.tagName.toLowerCase());
      const description = accessibilityPreferences.getSnapshot().preferences.readingDetail === 'detailed'
        ? element.getAttribute('aria-describedby')?.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim()).filter(Boolean).join(' ').slice(0, 160)
        : '';
      return [label.replace(/\s+/g, ' ').trim(), role, description].filter(Boolean).join(', ');
    };
    const onKeyDown = () => { keyboardNavigation = true; };
    const onPointerDown = () => { keyboardNavigation = false; };
    const onFocusIn = (event: FocusEvent) => {
      if (!keyboardNavigation || !(event.target instanceof HTMLElement)) return;
      const target = event.target.closest<HTMLElement>('a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="switch"], [role="tab"], [role="combobox"], [tabindex]:not([tabindex="-1"])');
      if (!target || target.closest('[aria-hidden="true"], [inert]')) return;
      if (target.matches('tr, td, th')) return;
      const label = namedControl(target);
      if (!label) return;
      if (focusTimer) clearTimeout(focusTimer);
      focusTimer = setTimeout(() => {
        if (document.activeElement === target) speechGuidance.announceContext(`${t('speech_focus_context')} ${label}`, language, `focus:${target.id || label}`);
      }, 180);
    };
    const readDialogs = () => {
      const current = new Map<HTMLElement, string>();
      document.querySelectorAll<HTMLElement>('[role="dialog"], [aria-modal="true"]').forEach((dialog) => {
        if (dialog.closest('[hidden], [aria-hidden="true"], [inert]') || getComputedStyle(dialog).display === 'none' || getComputedStyle(dialog).visibility === 'hidden') return;
        const titleId = dialog.getAttribute('aria-labelledby');
        const title = ((titleId ? document.getElementById(titleId)?.textContent : null) || dialog.getAttribute('aria-label') || dialog.querySelector('h1,h2,h3')?.textContent || t('dialog')).replace(/\s+/g, ' ').trim();
        current.set(dialog, title);
        if (!dialogs.has(dialog)) speechGuidance.announceContext(`${t('dialog_opened')}: ${title}`, language, `dialog-open:${title}`);
      });
      dialogs.forEach((title, dialog) => {
        if (!current.has(dialog)) speechGuidance.announceContext(`${t('dialog_closed')}: ${title}`, language, `dialog-close:${title}`);
      });
      dialogs.clear();
      current.forEach((title, dialog) => dialogs.set(dialog, title));
    };
    const observer = new MutationObserver(readDialogs);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'aria-modal'] });
    readDialogs();
    return () => {
      observer.disconnect();
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
      if (focusTimer) clearTimeout(focusTimer);
    };
  }, [language, state.enabled, state.muted, t]);

  useEffect(() => {
    const currentIds = new Set<string>();
    for (const toast of toasts) {
      currentIds.add(toast.id);
      const message = plainText(resolveValue(toast.message, toast));
      if (!message || announced.current.get(toast.id) === message) continue;
      announced.current.set(toast.id, message);
      if (!toast.visible || toast.dismissed || !state.enabled || state.muted) continue;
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
  }, [toasts, language, state.enabled, state.muted]);

  return null;
};
