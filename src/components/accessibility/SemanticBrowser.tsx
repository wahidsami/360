import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button } from '../ui/UIComponents';
import { SemanticItem, discoverSemanticItems } from '../../accessibility/semanticDiscovery';
import { speechGuidance } from '../../accessibility/speechGuidance';
import { enterTableRowNavigation, moveTableNavigationSelection, readTableNavigationSelection } from '../../accessibility/tableNavigation';
import { accessibilityPreferences } from '../../accessibility/accessibilityPreferences';
import { saveAccessibilityPreferences } from '../../accessibility/accessibilityPreferencePersistence';
import { VoiceCommand, normalizeVoiceText } from '../../accessibility/speechCommands';
import toast from 'react-hot-toast';
import { PushToTalkControl } from './PushToTalkControl';
import { LocalSpeechRecognitionFactory } from '../../accessibility/localSpeechRecognition';

interface SemanticBrowserProps {
  open: boolean;
  pageRoot: HTMLElement | null;
  onClose: () => void;
  onReturnToNavigation: () => void;
  routeKey: string;
  recognitionFactory?: LocalSpeechRecognitionFactory;
}

interface BrowsingScope {
  element: HTMLElement;
  label: string;
}

function formatDetails(item: SemanticItem, t: (key: string) => string) {
  const details = item.details;
  if (!details) return '';
  if (details.type === 'text') return details.text;
  if (details.type === 'headingLevel') return `${t('semantic_heading_level')} ${details.level}`;
  return [
    details.columns.length ? `${t('semantic_columns')}: ${details.columns.join(', ')}.` : '',
    `${t('semantic_row_count')}: ${details.rows}.`,
    details.examples.length ? `${t('semantic_examples')}: ${details.examples.join('; ')}.` : '',
  ].filter(Boolean).join(' ');
}

export const SemanticBrowser: React.FC<SemanticBrowserProps> = ({
  open,
  pageRoot,
  onClose,
  onReturnToNavigation,
  routeKey,
  recognitionFactory,
}) => {
  const { t, i18n } = useTranslation();
  const [scopeStack, setScopeStack] = useState<BrowsingScope[]>([]);
  const [items, setItems] = useState<SemanticItem[]>([]);
  const scopeTitleRef = useRef<HTMLHeadingElement>(null);
  const focusCleanupRef = useRef<(() => void) | null>(null);
  const speechState = useSyncExternalStore(speechGuidance.subscribe, speechGuidance.getSnapshot, speechGuidance.getSnapshot);
  const preferenceSnapshot = useSyncExternalStore(accessibilityPreferences.subscribe, accessibilityPreferences.getSnapshot, accessibilityPreferences.getSnapshot);
  const detailedReading = preferenceSnapshot.preferences.readingDetail === 'detailed';
  const scope = scopeStack[scopeStack.length - 1];
  const currentRoot = scope?.element || pageRoot;
  const currentLabel = scope?.label || t('semantic_page_root');

  useEffect(() => {
    if (!open || !pageRoot) {
      setScopeStack([]);
      setItems([]);
      return;
    }

    const refresh = () => {
      if (scope && !scope.element.isConnected) {
        setScopeStack([]);
        setItems(discoverSemanticItems(pageRoot));
        return;
      }
      const root = scope?.element || pageRoot;
      setItems(discoverSemanticItems(root, !scope));
    };

    refresh();
    const observer = new MutationObserver(refresh);
    observer.observe(pageRoot, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['aria-label', 'aria-labelledby', 'aria-hidden', 'disabled', 'hidden', 'inert'],
    });
    return () => observer.disconnect();
  }, [open, pageRoot, scope]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => scopeTitleRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, currentRoot]);

  useEffect(() => () => focusCleanupRef.current?.(), []);

  const enterScope = (item: SemanticItem) => {
    if (item.kind === 'table' && item.element instanceof HTMLTableElement) {
      const table = item.element;
      onClose();
      window.requestAnimationFrame(() => {
        if (!table.isConnected) return;
        enterTableRowNavigation(table, i18n.language, {
          rowMode: t('table_row_mode'),
          rowModeInstructions: t('table_row_mode_instructions'),
          exploreMode: t('table_explore_mode'),
          exitExploreMode: t('table_exit_explore_mode'),
          rowPosition: (position, total, value) => t('table_row_position', { position, total, value }),
          emptyTable: t('table_empty'),
          cellValue: (column, value) => t('table_cell_value', { column, value }),
        });
      });
      return;
    }
    setScopeStack((previous) => [...previous, { element: item.element, label: item.label }]);
    speechGuidance.announce(`${t('semantic_enter')} ${item.label}`, i18n.language, 'normal', undefined, 'navigation');
  };

  const readCurrentContext = () => {
    const pageHeading = items.find((item) => item.kind === 'heading' && item.details?.type === 'headingLevel' && item.details.level === 1);
    const informative = items.filter((item) => {
      if (item.kind === 'heading') return !pageHeading || item !== pageHeading;
      if (detailedReading) return true;
      return ['section', 'card', 'table', 'dialog'].includes(item.kind);
    });
    const selectedItems = (detailedReading ? informative : informative.slice(0, 8)).slice(0, 40);
    const parts = [pageHeading?.label || currentLabel, ...selectedItems.map((item) => {
      const detail = formatDetails(item, t);
      return `${t(`semantic_kind_${item.kind}`)}: ${item.label}${detail ? `. ${detail}` : ''}`;
    })];
    speechGuidance.read(parts.filter(Boolean).join('. '), i18n.language);
  };

  const readItem = (item: SemanticItem) => {
    const detail = formatDetails(item, t);
    speechGuidance.read(`${t(`semantic_kind_${item.kind}`)}: ${item.label}${detail ? `. ${detail}` : ''}`, i18n.language);
  };

  const returnToPreviousContext = () => {
    const previous = scopeStack.length > 1 ? scopeStack[scopeStack.length - 2].label : t('semantic_page_root');
    speechGuidance.announce(`${t('semantic_previous_context')}: ${previous}`, i18n.language, 'normal', undefined, 'navigation');
    setScopeStack((current) => current.slice(0, -1));
  };

  const returnToPageRoot = () => {
    speechGuidance.announce(`${t('semantic_page_root')}`, i18n.language, 'normal', undefined, 'navigation');
    setScopeStack([]);
  };

  const focusItem = (item: SemanticItem) => {
    if (!item.element.isConnected) return;
    speechGuidance.announce(`${t('speech_focus_context')} ${item.label}`, i18n.language, 'normal', undefined, 'navigation');
    onClose();
    window.requestAnimationFrame(() => {
      focusCleanupRef.current?.();
      const target = item.element;
      const hadTabIndex = target.hasAttribute('tabindex');
      const previousTabIndex = target.getAttribute('tabindex');
      if (!hadTabIndex) target.setAttribute('tabindex', '-1');
      target.focus();
      if (!hadTabIndex) {
        const restore = () => {
          if (previousTabIndex === null) target.removeAttribute('tabindex');
          else target.setAttribute('tabindex', previousTabIndex);
          focusCleanupRef.current = null;
        };
        target.addEventListener('blur', restore, { once: true });
        focusCleanupRef.current = () => {
          target.removeEventListener('blur', restore);
          restore();
        };
      }
    });
  };

  const returnToNavigation = () => {
    onClose();
    window.requestAnimationFrame(onReturnToNavigation);
  };

  const readItemsAloud = (label: string, semanticItems: SemanticItem[]) => {
    const selectedItems = (detailedReading ? semanticItems : semanticItems.slice(0, 8)).slice(0, 40);
    const content = selectedItems.map((item) => {
      const detail = formatDetails(item, t);
      return `${t(`semantic_kind_${item.kind}`)}: ${item.label}${detail ? `. ${detail}` : ''}`;
    });
    const text = [label, ...content].filter(Boolean).join('. ');
    if (!text) return false;
    speechGuidance.read(text, i18n.language);
    return true;
  };

  const executeVoiceCommand = (command: VoiceCommand) => {
    const allPageItems = pageRoot ? discoverSemanticItems(pageRoot) : [];
    const pageHeading = allPageItems.find((item) => item.kind === 'heading' && item.element.tagName === 'H1')?.label || t('semantic_page_root');
    const result = (success: boolean, message: string) => ({ success, message });
    switch (command.type) {
      case 'whereAmI': {
        const context = scope?.label || pageHeading;
        speechGuidance.read(context, i18n.language);
        return result(true, t('ptt_command_done'));
      }
      case 'readPage':
        return result(readItemsAloud(pageHeading, allPageItems), t('ptt_command_done'));
      case 'readSection': {
        const focusedSection = document.activeElement instanceof HTMLElement
          ? document.activeElement.closest<HTMLElement>('section, article, [data-semantic="card"]')
          : null;
        const activeSection = focusedSection && pageRoot?.contains(focusedSection) ? focusedSection : null;
        const section = scope?.element || activeSection || allPageItems.find((item) => item.kind === 'section' || item.kind === 'card')?.element;
        if (!section) return result(false, t('ptt_no_section'));
        const sectionItems = discoverSemanticItems(section, false);
        return result(readItemsAloud(scope?.label || section.getAttribute('aria-label') || t('semantic_kind_section'), sectionItems), t('ptt_command_done'));
      }
      case 'listSections': {
        const sections = allPageItems.filter((item) => item.kind === 'section' || item.kind === 'card');
        if (!sections.length) return result(false, t('ptt_no_sections'));
        speechGuidance.read(`${t('ptt_sections_available')}: ${sections.map((item) => item.label).join('. ')}`, i18n.language);
        return result(true, t('ptt_command_done'));
      }
      case 'openSection': {
        const query = normalizeVoiceText(command.name);
        const item = allPageItems.find((candidate) => candidate.canEnter && (
          normalizeVoiceText(candidate.label).includes(query) || query.includes(normalizeVoiceText(candidate.label))
        ));
        if (!item) return result(false, t('ptt_section_not_found'));
        enterScope(item);
        speechGuidance.read(`${t('semantic_enter')} ${item.label}`, i18n.language);
        return result(true, t('ptt_command_done'));
      }
      case 'previousSection':
        if (!scopeStack.length) return result(false, t('ptt_already_at_page'));
        setScopeStack((current) => current.slice(0, -1));
        speechGuidance.read(t('semantic_previous_context'), i18n.language);
        return result(true, t('ptt_command_done'));
      case 'readTable': {
        const activeTable = document.activeElement instanceof HTMLElement ? document.activeElement.closest('table') : null;
        const table = activeTable && pageRoot?.contains(activeTable) ? activeTable : pageRoot?.querySelector('table');
        if (!(table instanceof HTMLTableElement)) return result(false, t('ptt_no_table'));
        const selectedRow = document.activeElement instanceof HTMLTableRowElement
          ? document.activeElement
          : table.querySelector<HTMLTableRowElement>('[data-table-navigation-row-focused="true"]') || undefined;
        const rowText = readTableNavigationSelection(table, selectedRow, false);
        if (rowText) speechGuidance.read(rowText, i18n.language);
        else {
          const tableItem = allPageItems.find((item) => item.element === table);
          const details = tableItem?.details?.type === 'table' ? formatDetails(tableItem, t) : '';
          speechGuidance.read(`${table.getAttribute('aria-label') || t('semantic_kind_table')}. ${details}`, i18n.language);
        }
        return result(true, t('ptt_command_done'));
      }
      case 'nextRow':
      case 'previousRow': {
        const activeTable = document.activeElement instanceof HTMLElement ? document.activeElement.closest('table') : null;
        const table = activeTable && pageRoot?.contains(activeTable) ? activeTable : pageRoot?.querySelector('table');
        if (!(table instanceof HTMLTableElement)) return result(false, t('ptt_no_table'));
        const rowText = moveTableNavigationSelection(table, command.type === 'nextRow' ? 1 : -1, false);
        if (!rowText) return result(false, t('ptt_no_table_rows'));
        speechGuidance.read(rowText, i18n.language);
        return result(true, t('ptt_command_done'));
      }
      case 'stopSpeech':
        speechGuidance.stop();
        return result(true, t('ptt_stopped'));
      case 'confirmationRequired':
        return result(false, t('ptt_confirmation_required'));
      case 'unknown':
      default:
        return result(false, t('ptt_unrecognized'));
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title={t('semantic_browser_title')} maxWidth="max-w-3xl">
      <div data-semantic-browser className="space-y-4">
        <p>{t('semantic_browser_description')}</p>
        <div role="group" aria-label={t('speech_controls')} className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" aria-pressed={speechState.sessionActive} onClick={readCurrentContext} disabled={!speechState.enabled || !speechState.supported || speechState.muted || !preferenceSnapshot.loaded}>
            {t('speech_start')}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => speechGuidance.pause()} disabled={!speechState.enabled || !speechState.supported || !speechState.speaking || speechState.paused}>
            {t('speech_pause')}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => speechGuidance.resume()} disabled={!speechState.enabled || !speechState.supported || !speechState.paused}>
            {t('speech_resume')}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => speechGuidance.stop()} disabled={!speechState.enabled || !speechState.supported || (!speechState.speaking && !speechState.queued && !speechState.sessionActive)}>
            {t('speech_stop')}
          </Button>
          <Button type="button" variant="outline" size="sm" aria-pressed={speechState.muted} disabled={!speechState.enabled || !speechState.supported} onClick={() => speechGuidance.setMuted(!speechState.muted)}>
            {speechState.muted ? t('speech_unmute') : t('speech_mute')}
          </Button>
          <label className="inline-flex items-center gap-2 px-2 text-sm">
            <input
              type="checkbox"
              checked={detailedReading}
              disabled={!preferenceSnapshot.loaded}
              onChange={(event) => {
                void saveAccessibilityPreferences({
                  ...preferenceSnapshot.preferences,
                  readingDetail: event.target.checked ? 'detailed' : 'concise',
                }).catch(() => toast.error(t('accessibility_save_failed')));
              }}
            />
            {t('speech_detailed_mode')}
          </label>
        </div>
        <PushToTalkControl
          enabled={preferenceSnapshot.preferences.pushToTalkEnabled}
          globalSpeechEnabled={speechState.enabled}
          language={i18n.language}
          routeKey={routeKey}
          onCommand={executeVoiceCommand}
          recognitionFactory={recognitionFactory}
        />
        {!speechState.supported && <p role="status">{t('speech_unsupported')}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {scopeStack.length > 0 && (
            <Button type="button" variant="secondary" size="sm" onClick={returnToPreviousContext}>
              {t('semantic_previous_context')}
            </Button>
          )}
          {scopeStack.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={returnToPageRoot}>
              {t('semantic_page_root')}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={returnToNavigation}>
            {t('return_to_navigation')}
          </Button>
        </div>
        <section aria-labelledby="semantic-browse-context-title" className="max-h-[55vh] overflow-y-auto">
          <h4 id="semantic-browse-context-title" ref={scopeTitleRef} tabIndex={-1} className="mb-3 text-base font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500">
            {currentLabel}
          </h4>
          {items.length === 0 ? (
            <p role="status">{t('semantic_no_items')}</p>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.key} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <p className="font-semibold">{t(`semantic_kind_${item.kind}`)}: {item.label}</p>
                  {item.details && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{formatDetails(item, t)}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.canEnter && (
                      <Button type="button" variant="secondary" size="sm" aria-label={`${t('semantic_enter')} ${t(`semantic_kind_${item.kind}`)} ${item.label}`} onClick={() => enterScope(item)}>
                        {t('semantic_enter')}
                      </Button>
                    )}
                    <Button type="button" variant="ghost" size="sm" aria-label={`${t('semantic_focus_on_page')} ${t(`semantic_kind_${item.kind}`)} ${item.label}`} onClick={() => focusItem(item)}>
                      {t('semantic_focus_on_page')}
                    </Button>
          <Button type="button" variant="ghost" size="sm" disabled={!speechState.enabled || !speechState.supported || speechState.muted} aria-label={`${t('speech_read_selected')} ${t(`semantic_kind_${item.kind}`)} ${item.label}`} onClick={() => readItem(item)}>
                      {t('speech_read_selected')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
};
