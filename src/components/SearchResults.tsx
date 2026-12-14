import React, { useState, useEffect, useCallback, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Briefcase, ListTodo, Users, AlertCircle, X } from 'lucide-react';
import { api, SearchResultItem } from '../services/api';
import { useAccessibleOverlay } from '../hooks/useAccessibleOverlay';

const iconMap = {
  project: Briefcase,
  task: ListTodo,
  client: Users,
  finding: AlertCircle,
};

export const SearchResults: React.FC<{ open: boolean; onClose: () => void; initialQuery?: string }> = ({
  open,
  onClose,
  initialQuery = '',
}) => {
  const [q, setQ] = useState(initialQuery);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useAccessibleOverlay(open, onClose, dialogRef);

  const runSearch = useCallback(async (term: string) => {
    if (!term || term.length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const data = await api.search(term, 20);
      setResults(data);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => runSearch(q), 250);
    return () => clearTimeout(t);
  }, [q, runSearch]);

  useEffect(() => {
    if (open) setQ(initialQuery);
  }, [open, initialQuery]);

  const handleSelect = (item: SearchResultItem) => {
    onClose();
    if (item.type === 'project') navigate(`/app/projects/${item.id}`);
    else if (item.type === 'task' && item.projectId) navigate(`/app/projects/${item.projectId}?tab=tasks`);
    else if (item.type === 'client') navigate(`/app/clients/${item.id}`);
    else if (item.type === 'finding') navigate(`/app/findings/${item.id}`);
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[2147483646] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative z-[2147483647] w-full max-w-xl overflow-hidden rounded-2xl border border-cyan-500/25 bg-slate-900 shadow-[0_30px_90px_rgba(2,6,23,0.7)] animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-700 p-3">
          <input
            data-autofocus
            aria-label={t('search_content')}
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('search_content')}
            className="flex-1 rounded-lg border border-cyan-500/40 bg-slate-950 px-4 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
            autoFocus
          />
          <button type="button" aria-label={t('close_search')} onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          <h2 id={titleId} className="sr-only" data-dialog-title>{t('search')}</h2>
          {loading && <div role="status" aria-live="polite" className="p-4 text-sm text-slate-500">{t('searching')}</div>}
          {!loading && results.length === 0 && q.length >= 2 && <div role="status" className="p-4 text-sm text-slate-500">{t('no_results')}</div>}
          {!loading && results.length === 0 && q.length < 2 && <div className="p-4 text-sm text-slate-500">{t('search_minimum_chars')}</div>}
          {!loading &&
            results.map((item) => {
              const Icon = iconMap[item.type];
              return (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-slate-800/80"
                  onClick={() => handleSelect(item)}
                >
                  <Icon className="h-5 w-5 shrink-0 text-cyan-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-100">{item.title}</p>
                    {item.subtitle && <p className="truncate text-xs text-slate-500">{item.subtitle}</p>}
                  </div>
                  <span className="text-xs text-slate-500">{t(`search_type_${item.type}`)}</span>
                </button>
              );
            })}
        </div>
      </div>
    </div>,
    document.body,
  );
};
