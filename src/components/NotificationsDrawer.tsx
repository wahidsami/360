import React, { useEffect, useId, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import { Notification } from '../types';
import { Button } from './ui/UIComponents';
import { useAccessibleOverlay } from '../hooks/useAccessibleOverlay';
import { useNavigate } from 'react-router-dom';
import { getNotificationDestination } from '../utils/notificationNavigation';
import toast from 'react-hot-toast';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({ open, onClose }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [list, setList] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useAccessibleOverlay(open, onClose, drawerRef);

  const load = async () => {
    setLoading(true);
    try {
      const [notifications, count] = await Promise.all([api.notifications.list(), api.notifications.count()]);
      setList(notifications as Notification[]);
      setUnreadCount((count as { count: number }).count ?? 0);
    } catch (e) {
      console.error('Failed to load notifications', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  const handleMarkRead = async (id: string) => {
    try {
      await api.notifications.markRead(id);
      setList(prev => prev.map(n => n.id === id ? { ...n, readAt: new Date().toISOString() } : n));
      setUnreadCount(c => Math.max(0, c - 1));
      return true;
    } catch (e) {
      console.error('Mark read failed', e);
      return false;
    }
  };

  const handleOpenNotification = async (notification: Notification) => {
    const isTaskNotification = (notification.entityType || '').toLowerCase() === 'task';
    if (!notification.readAt) await handleMarkRead(notification.id);
    let destination = getNotificationDestination(notification);
    if (isTaskNotification) {
      if (!notification.entityId || !/^[A-Za-z0-9_-]+$/.test(notification.entityId)) {
        toast.error(t('task_focus_unavailable'));
        return;
      }
      try {
        const resolved = await api.tasks.resolveAssignmentNotification(notification.entityId);
        if (!/^[A-Za-z0-9_-]+$/.test(resolved.projectId) || !/^[A-Za-z0-9_-]+$/.test(resolved.taskId)) throw new Error('Invalid task destination');
        destination = `/app/projects/${resolved.projectId}?tab=tasks&taskId=${encodeURIComponent(resolved.taskId)}`;
      } catch {
        toast.error(t('task_focus_unavailable'));
        return;
      }
    }
    if (destination) {
      onClose();
      navigate(destination);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      setList(prev => prev.map(n => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
      setUnreadCount(0);
    } catch (e) {
      console.error('Mark all read failed', e);
    }
  };

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} aria-hidden="true" />
      <section ref={drawerRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="fixed top-0 end-0 h-full w-full max-w-md bg-slate-900 border-s border-slate-800 shadow-xl z-50 flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-cyan-400" />
            <h2 id={titleId} className="text-lg font-semibold text-white">{t('notifications')}</h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 text-xs bg-cyan-500/20 text-cyan-400 rounded-full">{unreadCount}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={handleMarkAllRead}>
                <CheckCheck className="w-4 h-4 mr-1" /> {t('mark_all_read')}
              </Button>
            )}
            <button type="button" onClick={onClose} aria-label={t('close')} className="p-2 text-slate-400 hover:text-white rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {loading ? (
            <p role="status" aria-live="polite" className="text-slate-500 text-center py-8">{t('loading')}...</p>
          ) : list.length === 0 ? (
            <p className="text-slate-500 text-center py-8">{t('no_notifications')}</p>
          ) : (
            <ul className="space-y-1">
              {list.map((n) => (
                <li
                  key={n.id}
                  className={`p-3 rounded-lg border transition-colors ${n.readAt ? 'border-slate-800 bg-slate-800/30' : 'border-cyan-500/20 bg-cyan-500/5'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {getNotificationDestination(n) || (n.entityType || '').toLowerCase() === 'task' ? (
                        <button type="button" onClick={() => handleOpenNotification(n)} aria-label={`${t('open_notification')}: ${n.title}`} className="block w-full text-start rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                          <span className="block font-medium text-slate-200 truncate">{n.title}</span>
                          {n.body && <span className="block text-sm text-slate-400 mt-0.5 line-clamp-2">{n.body}</span>}
                          <span className="block text-xs text-slate-500 mt-1">{new Date(n.createdAt).toLocaleString(i18n.language)}</span>
                        </button>
                      ) : (
                        <div>
                          <p className="font-medium text-slate-200 truncate">{n.title}</p>
                          {n.body && <p className="text-sm text-slate-400 mt-0.5 line-clamp-2">{n.body}</p>}
                          <p className="text-xs text-slate-500 mt-1">{new Date(n.createdAt).toLocaleString(i18n.language)}</p>
                        </div>
                      )}
                    </div>
                    {!n.readAt && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        aria-label={`${t('mark_read')}: ${n.title}`}
                        className="p-1.5 text-slate-400 hover:text-cyan-400 rounded"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
};
