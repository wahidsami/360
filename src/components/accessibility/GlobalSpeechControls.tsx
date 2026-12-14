import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { discoverSemanticItems } from '../../accessibility/semanticDiscovery';
import { accessibilityPreferences } from '../../accessibility/accessibilityPreferences';
import { saveAccessibilityPreferences } from '../../accessibility/accessibilityPreferencePersistence';
import { speechGuidance } from '../../accessibility/speechGuidance';
import { Button } from '../ui/UIComponents';

interface GlobalSpeechControlsProps { getPageRoot: () => HTMLElement | null }

export const GlobalSpeechControls: React.FC<GlobalSpeechControlsProps> = ({ getPageRoot }) => {
  const { t, i18n } = useTranslation();
  const preferenceSnapshot = useSyncExternalStore(accessibilityPreferences.subscribe, accessibilityPreferences.getSnapshot, accessibilityPreferences.getSnapshot);
  const speechState = useSyncExternalStore(speechGuidance.subscribe, speechGuidance.getSnapshot, speechGuidance.getSnapshot);
  const preferences = preferenceSnapshot.preferences;
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 12, top: 76 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const width = Math.min(352, window.innerWidth - 24);
      const height = panelRef.current?.getBoundingClientRect().height || 320;
      const rtl = document.documentElement.dir === 'rtl';
      const preferredLeft = rtl ? rect.left : rect.right - width;
      const left = Math.max(12, Math.min(preferredLeft, window.innerWidth - width - 12));
      const below = rect.bottom + 8;
      const top = below + height < window.innerHeight - 12 ? below : Math.max(12, rect.top - height - 8);
      setPosition({ left, top });
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    updatePosition();
    const resizeObserver = typeof ResizeObserver !== 'undefined' && panelRef.current ? new ResizeObserver(updatePosition) : null;
    if (panelRef.current) resizeObserver?.observe(panelRef.current);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      resizeObserver?.disconnect();
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const readCurrentPage = () => {
    const root = getPageRoot();
    if (!root) return;
    const items = discoverSemanticItems(root);
    const heading = items.find((item) => item.kind === 'heading' && item.element.tagName === 'H1');
    const content = items.filter((item) => ['section', 'card', 'table', 'dialog'].includes(item.kind));
    const selected = (preferences.readingDetail === 'detailed' ? content : content.slice(0, 8)).slice(0, 40);
    const parts = [heading?.label || t('semantic_page_root'), ...selected.map((item) => {
      if (item.details?.type === 'table') return `${item.label}. ${item.details.columns.join(', ')}. ${t('semantic_row_count')}: ${item.details.rows}. ${item.details.examples.join('; ')}`;
      if (item.details?.type === 'text') return `${item.label}. ${item.details.text}`;
      return item.label;
    })];
    speechGuidance.read(parts.filter(Boolean).join('. '), i18n.language);
  };

  const updatePreference = (patch: Partial<typeof preferences>) => saveAccessibilityPreferences({ ...preferences, ...patch }).catch(() => undefined);
  const panel = open && typeof document !== 'undefined' ? createPortal(
    <div id="global-spoken-guidance-panel" ref={panelRef} role="group" aria-labelledby="global-speech-controls-title" dir={i18n.language.startsWith('ar') ? 'rtl' : 'ltr'} style={{ position: 'fixed', left: position.left, top: position.top, width: 'min(22rem, calc(100vw - 1.5rem))', maxHeight: 'calc(100vh - 1.5rem)', overflowY: 'auto', zIndex: 10000 }} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
      <h2 id="global-speech-controls-title" className="sr-only">{t('speech_controls')}</h2>
      <label className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm font-semibold dark:bg-slate-800">
        <span>{t('accessibility_spoken_guidance')}</span>
        <input type="checkbox" role="switch" aria-label={preferences.spokenGuidanceEnabled ? t('speech_disable') : t('speech_enable')} checked={preferences.spokenGuidanceEnabled} disabled={!preferenceSnapshot.loaded} onChange={(event) => void updatePreference({ spokenGuidanceEnabled: event.target.checked })} className="h-5 w-5 accent-cyan-600 focus-visible:outline" />
      </label>
      {!speechState.supported && <p role="status" className="text-sm text-amber-600 dark:text-amber-300">{t('speech_unsupported')}</p>}
      {speechState.supported && <p role="status" className="text-xs text-slate-500 dark:text-slate-400">{speechState.enabled ? t('speech_on') : t('speech_off')} · {t('speech_voice_note')}</p>}
      <details>
        <summary className="cursor-pointer rounded-md py-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500">{t('speech_advanced_controls')}</summary>
        <div className="mt-3 space-y-3">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>{t('speech_detailed_mode')}</span>
            <select aria-label={t('speech_detailed_mode')} value={preferences.readingDetail} disabled={!preferenceSnapshot.loaded} onChange={(event) => void updatePreference({ readingDetail: event.target.value as 'concise' | 'detailed' })} className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              <option value="concise">{t('speech_concise_mode')}</option><option value="detailed">{t('speech_detailed_option')}</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={!speechState.enabled || !speechState.supported || speechState.muted || !preferenceSnapshot.loaded} onClick={readCurrentPage}>{t('speech_start')}</Button>
            <Button type="button" size="sm" variant="secondary" disabled={!speechState.speaking || speechState.paused} onClick={() => speechGuidance.pause()}>{t('speech_pause')}</Button>
            <Button type="button" size="sm" variant="secondary" disabled={!speechState.paused} onClick={() => speechGuidance.resume()}>{t('speech_resume')}</Button>
            <Button type="button" size="sm" variant="ghost" disabled={!speechState.speaking && !speechState.queued && !speechState.sessionActive} onClick={() => speechGuidance.stop()}>{t('speech_stop')}</Button>
            <Button type="button" size="sm" variant="outline" aria-pressed={speechState.muted} onClick={() => speechGuidance.setMuted(!speechState.muted)}>{speechState.muted ? t('speech_unmute') : t('speech_mute')}</Button>
          </div>
        </div>
      </details>
    </div>, document.body) : null;

  return <>
    <button ref={triggerRef} type="button" aria-controls="global-spoken-guidance-panel" aria-label={`${t('speech_controls')}: ${preferences.spokenGuidanceEnabled ? t('speech_on') : t('speech_off')}`} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-cyan-500 hover:text-cyan-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500 dark:border-slate-700 dark:text-slate-300">
      {t('speech_controls')} <span aria-hidden="true" className="ms-1">{preferences.spokenGuidanceEnabled ? t('speech_on') : t('speech_off')}</span>
    </button>
    {panel}
  </>;
};
