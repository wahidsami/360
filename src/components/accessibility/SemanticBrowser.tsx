import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button } from '../ui/UIComponents';
import { SemanticItem, discoverSemanticItems } from '../../accessibility/semanticDiscovery';

interface SemanticBrowserProps {
  open: boolean;
  pageRoot: HTMLElement | null;
  onClose: () => void;
  onReturnToNavigation: () => void;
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
}) => {
  const { t } = useTranslation();
  const [scopeStack, setScopeStack] = useState<BrowsingScope[]>([]);
  const [items, setItems] = useState<SemanticItem[]>([]);
  const scopeTitleRef = useRef<HTMLHeadingElement>(null);
  const focusCleanupRef = useRef<(() => void) | null>(null);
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
    setScopeStack((previous) => [...previous, { element: item.element, label: item.label }]);
  };

  const focusItem = (item: SemanticItem) => {
    if (!item.element.isConnected) return;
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

  return (
    <Modal isOpen={open} onClose={onClose} title={t('semantic_browser_title')} maxWidth="max-w-3xl">
      <div data-semantic-browser className="space-y-4">
        <p>{t('semantic_browser_description')}</p>
        <div className="flex flex-wrap items-center gap-2">
          {scopeStack.length > 0 && (
            <Button type="button" variant="secondary" size="sm" onClick={() => setScopeStack((previous) => previous.slice(0, -1))}>
              {t('semantic_previous_context')}
            </Button>
          )}
          {scopeStack.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setScopeStack([])}>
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
