import { useEffect, useSyncExternalStore } from 'react';
import { SpeechAnnouncementCategory, speechGuidance } from './speechGuidance';

export type LiveRegionPriority = 'normal' | 'important';
type AnnounceLiveMessage = (message: string, priority: LiveRegionPriority, category: SpeechAnnouncementCategory) => void;

function messagePriority(element: HTMLElement, message: string): LiveRegionPriority {
  const live = element.getAttribute('aria-live');
  if (element.getAttribute('role') === 'alert' || live === 'assertive') return 'important';
  return /(error|failed|complete|completed|success|saved|exported|created|updated|deleted|خطأ|فشل|اكتمل|نجاح|تم الحفظ|تم التصدير|تم إنشاء|تم تحديث|تم حذف)/i.test(message)
    ? 'important'
    : 'normal';
}

function messageCategory(element: HTMLElement, message: string): SpeechAnnouncementCategory {
  if (element.getAttribute('role') === 'alert' || element.getAttribute('aria-live') === 'assertive'
    || /(error|failed|warning|خطأ|فشل|تحذير)/i.test(message)) return 'errorsWarnings';
  if (/(complete|completed|success|saved|exported|created|updated|deleted|اكتمل|نجاح|تم الحفظ|تم التصدير|تم إنشاء|تم تحديث|تم حذف)/i.test(message)) return 'completionExports';
  return 'loadingProgress';
}

function liveRegionFor(node: Node): HTMLElement | null {
  const element = node instanceof HTMLElement ? node : node.parentElement;
  return element?.closest<HTMLElement>('[role="alert"], [role="status"], [aria-live]:not([aria-live="off"])') || null;
}

export function observeLiveRegions(root: HTMLElement, onMessage: AnnounceLiveMessage) {
  const previousMessages = new WeakMap<HTMLElement, string>();
  const pending = new Set<HTMLElement>();
  let frame = 0;

  const flush = () => {
    frame = 0;
    for (const region of pending) {
      pending.delete(region);
      if (!region.isConnected || region.closest('[data-semantic-browser], [data-rht-toaster]')) continue;
      const message = (region.innerText || region.textContent || '').replace(/\s+/g, ' ').trim();
      if (!message || previousMessages.get(region) === message) continue;
      previousMessages.set(region, message);
      onMessage(message, messagePriority(region, message), messageCategory(region, message));
    }
  };

  const collect = (node: Node) => {
    const region = liveRegionFor(node);
    if (region && !region.closest('[data-semantic-browser], [data-rht-toaster]')) pending.add(region);
    if (node instanceof Element) {
      node.querySelectorAll<HTMLElement>('[role="alert"], [role="status"], [aria-live]:not([aria-live="off"])')
        .forEach((candidate) => pending.add(candidate));
    }
    if (!frame && pending.size) frame = window.requestAnimationFrame(flush);
  };

  const observer = new MutationObserver((records) => {
    records.forEach((record) => {
      if (record.type === 'childList') record.addedNodes.forEach(collect);
      collect(record.target);
    });
  });
  observer.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-live', 'role'] });
  return () => {
    observer.disconnect();
    if (frame) window.cancelAnimationFrame(frame);
  };
}

export function useLiveRegionSpeech(language: string) {
  const state = useSyncExternalStore(speechGuidance.subscribe, speechGuidance.getSnapshot, speechGuidance.getSnapshot);

  useEffect(() => {
    if (!state.sessionActive || state.muted || typeof document === 'undefined') return;
    return observeLiveRegions(document.body, (message, priority, category) => speechGuidance.announce(message, language, priority, undefined, category));
  }, [language, state.sessionActive, state.muted]);
}
