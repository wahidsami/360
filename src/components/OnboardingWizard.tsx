import React, { useState, useEffect, useId, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Building2, FolderPlus, UserPlus, X } from 'lucide-react';
import { Button } from '../components/ui/UIComponents';
import { api } from '../services/api';
import { useAccessibleOverlay } from '../hooks/useAccessibleOverlay';
import { useTranslation } from 'react-i18next';

type OnboardingStatus = {
  completed: boolean;
  steps: { profile: boolean; firstProject: boolean; inviteMember: boolean };
};

export const OnboardingWizard: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [status, setStatus] = useState<OnboardingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [dismissing, setDismissing] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const load = async () => {
    try {
      const s = await api.org.getOnboardingStatus();
      setStatus(s);
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDismiss = async () => {
    setDismissing(true);
    try {
      await api.org.dismissOnboarding();
      await load();
    } finally {
      setDismissing(false);
    }
  };

  useAccessibleOverlay(!loading && !!status && !status.completed, handleDismiss, dialogRef);

  if (loading || !status || status.completed) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-700">
          <h2 id={titleId} className="text-lg font-semibold text-white">{t('m08_onboarding_title')}</h2>
          <button
            type="button"
            onClick={handleDismiss}
            disabled={dismissing}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            aria-label={t('m08_onboarding_dismiss')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-slate-400 text-sm">{t('m08_onboarding_intro')}</p>

          <div className="space-y-3">
            <div className={`flex items-center gap-3 p-3 rounded-lg ${status.steps.profile ? 'bg-cyan-500/10 border border-cyan-500/20' : 'bg-slate-800/50 border border-slate-700'}`}>
              {status.steps.profile ? (
                <Check className="w-5 h-5 text-cyan-500 shrink-0" />
              ) : (
                <Building2 className="w-5 h-5 text-slate-500 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-white">{t('m08_onboarding_profile')}</p>
                <p className="text-sm text-slate-400">{t('m08_onboarding_profile_desc')}</p>
              </div>
              {!status.steps.profile && (
                <Button size="sm" onClick={() => navigate('/app/settings')}>
                  {t('m08_open_settings')}
                </Button>
              )}
            </div>

            <div className={`flex items-center gap-3 p-3 rounded-lg ${status.steps.firstProject ? 'bg-cyan-500/10 border border-cyan-500/20' : 'bg-slate-800/50 border border-slate-700'}`}>
              {status.steps.firstProject ? (
                <Check className="w-5 h-5 text-cyan-500 shrink-0" />
              ) : (
                <FolderPlus className="w-5 h-5 text-slate-500 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-white">{t('m08_first_project')}</p>
                <p className="text-sm text-slate-400">{t('m08_first_project_desc')}</p>
              </div>
              {!status.steps.firstProject && (
                <Button size="sm" onClick={() => navigate('/app/projects/new')}>
                  {t('m08_create_project')}
                </Button>
              )}
            </div>

            <div className={`flex items-center gap-3 p-3 rounded-lg ${status.steps.inviteMember ? 'bg-cyan-500/10 border border-cyan-500/20' : 'bg-slate-800/50 border border-slate-700'}`}>
              {status.steps.inviteMember ? (
                <Check className="w-5 h-5 text-cyan-500 shrink-0" />
              ) : (
                <UserPlus className="w-5 h-5 text-slate-500 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-white">{t('m08_invite_member')}</p>
                <p className="text-sm text-slate-400">{t('m08_invite_desc')}</p>
              </div>
              {!status.steps.inviteMember && (
                <Button size="sm" onClick={() => navigate('/app/admin/users')}>
                  {t('m08_invite_user')}
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={handleDismiss}
              disabled={dismissing}
              className="text-sm text-slate-500 hover:text-slate-300"
            >
              {dismissing ? t('m08_dismissing') : t('m08_do_later')}
            </button>
            <Button
              onClick={async () => {
                await load();
              }}
            >
              {t('m08_refresh_status')}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};
