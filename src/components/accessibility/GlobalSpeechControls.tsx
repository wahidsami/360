import React, { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { discoverSemanticItems } from '../../accessibility/semanticDiscovery';
import { accessibilityPreferences } from '../../accessibility/accessibilityPreferences';
import { saveAccessibilityPreferences } from '../../accessibility/accessibilityPreferencePersistence';
import { speechGuidance } from '../../accessibility/speechGuidance';
import { Button } from '../ui/UIComponents';

interface GlobalSpeechControlsProps {
  getPageRoot: () => HTMLElement | null;
}

export const GlobalSpeechControls: React.FC<GlobalSpeechControlsProps> = ({ getPageRoot }) => {
  const { t, i18n } = useTranslation();
  const preferenceSnapshot = useSyncExternalStore(accessibilityPreferences.subscribe, accessibilityPreferences.getSnapshot, accessibilityPreferences.getSnapshot);
  const speechState = useSyncExternalStore(speechGuidance.subscribe, speechGuidance.getSnapshot, speechGuidance.getSnapshot);
  const preferences = preferenceSnapshot.preferences;

  const readCurrentPage = () => {
    const root = getPageRoot();
    if (!root) return;
    const items = discoverSemanticItems(root);
    const heading = items.find((item) => item.kind === 'heading' && item.element.tagName === 'H1');
    const content = items.filter((item) => ['section', 'card', 'table', 'dialog'].includes(item.kind));
    const selected = (preferences.readingDetail === 'detailed' ? content : content.slice(0, 8)).slice(0, 40);
    const parts = [heading?.label || t('semantic_page_root'), ...selected.map((item) => {
      if (item.details?.type === 'table') {
        return `${item.label}. ${item.details.columns.join(', ')}. ${t('semantic_row_count')}: ${item.details.rows}. ${item.details.examples.join('; ')}`;
      }
      if (item.details?.type === 'text') return `${item.label}. ${item.details.text}`;
      return item.label;
    })];
    speechGuidance.read(parts.filter(Boolean).join('. '), i18n.language);
  };

  const updateDetail = (readingDetail: 'concise' | 'detailed') => {
    void saveAccessibilityPreferences({ ...preferences, readingDetail }).catch(() => undefined);
  };

  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-cyan-500 hover:text-cyan-600 focus-visible:outline dark:border-slate-700 dark:text-slate-300">
        {t('speech_controls')}
      </summary>
      <div role="group" aria-label={t('speech_controls')} className="absolute end-0 top-full z-[150] mt-2 w-80 max-w-[90vw] space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('speech_voice_note')}</p>
        {!speechState.supported ? (
          <p role="status" className="text-sm text-amber-600 dark:text-amber-300">{t('speech_unsupported')}</p>
        ) : !speechState.enabled ? (
          <p role="status" className="text-sm text-slate-500">{t('speech_global_off')}</p>
        ) : (
          <>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>{t('speech_detailed_mode')}</span>
              <select
                aria-label={t('speech_detailed_mode')}
                value={preferences.readingDetail}
                disabled={!preferenceSnapshot.loaded}
                onChange={(event) => updateDetail(event.target.value as 'concise' | 'detailed')}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="concise">{t('speech_concise_mode')}</option>
                <option value="detailed">{t('speech_detailed_option')}</option>
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={!speechState.enabled || !speechState.supported || speechState.muted || !preferenceSnapshot.loaded} onClick={readCurrentPage}>{t('speech_start')}</Button>
              <Button type="button" size="sm" variant="secondary" disabled={!speechState.speaking || speechState.paused} onClick={() => speechGuidance.pause()}>{t('speech_pause')}</Button>
              <Button type="button" size="sm" variant="secondary" disabled={!speechState.paused} onClick={() => speechGuidance.resume()}>{t('speech_resume')}</Button>
              <Button type="button" size="sm" variant="ghost" disabled={!speechState.speaking && !speechState.queued && !speechState.sessionActive} onClick={() => speechGuidance.stop()}>{t('speech_stop')}</Button>
              <Button type="button" size="sm" variant="outline" aria-pressed={speechState.muted} onClick={() => speechGuidance.setMuted(!speechState.muted)}>
                {speechState.muted ? t('speech_unmute') : t('speech_mute')}
              </Button>
            </div>
          </>
        )}
      </div>
    </details>
  );
};
