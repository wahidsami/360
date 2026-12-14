import React, { useState, useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Shield, Bell, User, Building2, BarChart3, Key, Plus, Pencil, Trash2, List, Clock, Smartphone } from 'lucide-react';
import { GlassCard, Button, Input, Label, Modal, CopyButton } from '../components/ui/UIComponents';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { Role } from '../types';
import toast from 'react-hot-toast';
import { useAppDialog } from '../contexts/DialogContext';
import { accessibilityPreferences } from '../accessibility/accessibilityPreferences';
import { saveAccessibilityPreferences } from '../accessibility/accessibilityPreferencePersistence';
import DigitalInclusionLabSettings from './DigitalInclusionLabSettings';

type SsoConfigItem = {
  id: string;
  provider: string;
  name: string;
  enabled: boolean;
  clientId: string | null;
  clientSecret: string | null;
  issuer?: string | null;
  entryPoint?: string | null;
  cert?: string | null;
  createdAt: string;
  updatedAt: string;
};

interface PreferenceSwitchProps {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}

const PreferenceSwitch: React.FC<PreferenceSwitchProps> = ({ id, label, description, checked, disabled, onChange }) => (
  <div className="flex items-start justify-between gap-4">
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium text-slate-800 dark:text-slate-100">{label}</label>
      {description && <p id={`${id}-description`} className="max-w-2xl text-xs text-slate-500 dark:text-slate-400">{description}</p>}
    </div>
    <input
      id={id}
      type="checkbox"
      role="switch"
      checked={checked}
      aria-checked={checked}
      aria-describedby={description ? `${id}-description` : undefined}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      className="mt-1 h-5 w-5 shrink-0 accent-cyan-600 focus-visible:outline"
    />
  </div>
);

const Settings: React.FC = () => {
  const { t } = useTranslation();
  const copy = {
    appearance: t('settings_appearance'), theme: t('settings_theme'), dark: t('settings_dark'),
    lightThemeApplied: t('settings_light_applied'), darkThemeApplied: t('settings_dark_applied'),
    newPasswordsNoMatch: t('settings_passwords_mismatch'), newPasswordMinLength: t('settings_password_min_length'),
    passwordUpdatedSuccess: t('settings_password_updated'), failedUpdatePassword: t('settings_password_update_failed'),
    failedStart2faSetup: t('settings_2fa_setup_failed'), invalidCode: t('settings_invalid_code'),
    failedDisable2fa: t('settings_2fa_disable_failed'), twoFactorAuthentication: t('settings_2fa_title'),
    twoFactorEnabledDesc: t('settings_2fa_enabled_description'), passwordToDisable2fa: t('settings_2fa_disable_password'),
    yourPassword: t('settings_your_password'), disable2fa: t('settings_2fa_disable'),
    twoFactorSetupDesc: t('settings_2fa_setup_description'), openOtpauthUrl: t('settings_open_otpauth'),
    otpauthHint: t('settings_otpauth_hint'), enter6DigitCode: t('settings_enter_6_digit_code'),
    verifyAndEnable: t('settings_verify_enable'), enable2faDesc: t('settings_2fa_enable_description'),
    enable2fa: t('settings_2fa_enable'), recoveryCodes: t('settings_recovery_codes'),
    recoveryCodesDesc: t('settings_recovery_codes_description'), done: t('settings_done'), profile: t('settings_profile'),
    notifications: t('notifications'), emailTaskAssignments: t('settings_email_task_assignments'),
    emailFindingAssignments: t('settings_email_finding_assignments'), emailInvoiceOverdue: t('settings_email_invoice_overdue'),
    inAppNotifications: t('settings_in_app_notifications'), preferencesSaved: t('settings_preferences_saved'),
    failedSave: t('settings_failed_save'), savePreferences: t('settings_save_preferences'), security: t('settings_security'),
    changePassword: t('settings_change_password'), twoFactorAuth: t('settings_two_factor_auth'), enabled: t('settings_enabled'),
    changePasswordTitle: t('settings_change_password_title'), currentPassword: t('settings_current_password'),
    newPassword: t('settings_new_password'), confirmNewPassword: t('settings_confirm_new_password'),
    updating: t('settings_updating'), updatePassword: t('settings_update_password'),
  };
  const { user } = useAuth();
  const { confirm } = useAppDialog();
  const [org, setOrg] = useState<{ id: string; name: string; slug?: string | null; plan: string; logo?: string | null; primaryColor?: string | null; accentColor?: string | null; maxUsers: number; maxProjects: number; maxStorageMB: number } | null>(null);
  const [usage, setUsage] = useState<{ users: number; projects: number; storageUsedMB: number } | null>(null);
  const [orgName, setOrgName] = useState('');
  const [orgLogo, setOrgLogo] = useState('');
  const [orgPrimaryColor, setOrgPrimaryColor] = useState('#06b6d4');
  const [orgAccentColor, setOrgAccentColor] = useState('#6366f1');
  const [savingOrg, setSavingOrg] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('arena360_theme') as 'dark' | 'light') || 'dark');
  const [notifPrefs, setNotifPrefs] = useState<{ emailTasks: boolean; emailFindings: boolean; emailInvoices: boolean; inApp: boolean } | null>(null);
  const [savingNotif, setSavingNotif] = useState(false);
  const accessibilitySnapshot = useSyncExternalStore(accessibilityPreferences.subscribe, accessibilityPreferences.getSnapshot, accessibilityPreferences.getSnapshot);
  const [savingAccessibility, setSavingAccessibility] = useState(false);
  const [ssoConfigs, setSsoConfigs] = useState<SsoConfigItem[]>([]);
  const [ssoModalOpen, setSsoModalOpen] = useState(false);
  const [ssoEditing, setSsoEditing] = useState<SsoConfigItem | null>(null);
  const [ssoForm, setSsoForm] = useState({
    provider: 'GOOGLE' as 'GOOGLE' | 'SAML',
    name: '',
    clientId: '',
    clientSecret: '',
    enabled: true,
    entryPoint: '',
    issuer: '',
    cert: '',
  });
  const [savingSso, setSavingSso] = useState(false);

  type CustomFieldDefItem = { id: string; entityType: string; key: string; label: string; fieldType: string; required: boolean; sortOrder: number };
  const [customFieldDefs, setCustomFieldDefs] = useState<CustomFieldDefItem[]>([]);
  const [cfEntityFilter, setCfEntityFilter] = useState<'PROJECT' | 'TASK' | 'CLIENT'>('PROJECT');
  const [cfModalOpen, setCfModalOpen] = useState(false);
  const [cfEditing, setCfEditing] = useState<CustomFieldDefItem | null>(null);
  const [cfForm, setCfForm] = useState({ entityType: 'PROJECT' as 'PROJECT' | 'TASK' | 'CLIENT', key: '', label: '', fieldType: 'TEXT' as string, optionsStr: '', required: false });
  const [savingCf, setSavingCf] = useState(false);

  type SlaPolicyItem = { id: string; name: string; entityType: string; targetHours: number; clientId: string | null; enabled: boolean };
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicyItem[]>([]);
  const [slaEntityFilter, setSlaEntityFilter] = useState<'TASK' | 'FINDING'>('TASK');
  const [slaModalOpen, setSlaModalOpen] = useState(false);
  const [slaEditing, setSlaEditing] = useState<SlaPolicyItem | null>(null);
  const [slaForm, setSlaForm] = useState({ name: '', entityType: 'TASK' as 'TASK' | 'FINDING', targetHours: 24, clientId: '', enabled: true });
  const [savingSla, setSavingSla] = useState(false);
  const [checkingBreaches, setCheckingBreaches] = useState(false);

  const [twoFactorSetup, setTwoFactorSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorRecoveryCodes, setTwoFactorRecoveryCodes] = useState<string[] | null>(null);
  const [twoFactorDisablePw, setTwoFactorDisablePw] = useState('');
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [user2faEnabled, setUser2faEnabled] = useState<boolean | null>(null);

  const saveAccessibilityPatch = async (patch: Partial<typeof accessibilitySnapshot.preferences>) => {
    const current = accessibilityPreferences.getSnapshot().preferences;
    const next = {
      ...current,
      ...patch,
      announcements: { ...current.announcements, ...patch.announcements },
    };
    setSavingAccessibility(true);
    try {
      await saveAccessibilityPreferences(next);
      toast.success(t('accessibility_saved'));
    } catch {
      toast.error(t('accessibility_save_failed'));
    } finally {
      setSavingAccessibility(false);
    }
  };

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [orgData, usageData, prefs, ssoList, cfList, slaList] = await Promise.all([
          api.org.get(),
          api.org.getUsage(),
          api.notifications.getPreferences().catch(() => null),
          user?.role === Role.SUPER_ADMIN ? api.org.getSsoConfigs().catch(() => []) : Promise.resolve([]),
          user?.role === Role.SUPER_ADMIN ? api.customFields.listDefs().catch(() => []) : Promise.resolve([]),
          user?.role === Role.SUPER_ADMIN ? api.sla.listPolicies().catch(() => []) : Promise.resolve([]),
        ]);
        setOrg(orgData as any);
        setOrgName(orgData.name || '');
        setOrgLogo(orgData.logo || '');
        setOrgPrimaryColor(orgData.primaryColor || '#06b6d4');
        setOrgAccentColor(orgData.accentColor || '#6366f1');
        setUsage(usageData as any);
        if (prefs) setNotifPrefs(prefs as any);
        if (Array.isArray(ssoList)) setSsoConfigs(ssoList as SsoConfigItem[]);
        if (Array.isArray(cfList)) setCustomFieldDefs(cfList as CustomFieldDefItem[]);
        if (Array.isArray(slaList)) setSlaPolicies(slaList as SlaPolicyItem[]);
        if (user) setUser2faEnabled((user as any).twoFactorEnabled ?? false);
      } catch (e) {
        console.error('Failed to load org/usage', e);
      }
    };
    load();
  }, [user?.role, user?.id]);

  const handleSaveOrg = async () => {
    if (!org) return;
    setSavingOrg(true);
    try {
      await api.org.update({ name: orgName, logo: orgLogo || undefined, primaryColor: orgPrimaryColor, accentColor: orgAccentColor });
      setOrg({ ...org, name: orgName, logo: orgLogo || null, primaryColor: orgPrimaryColor, accentColor: orgAccentColor });
      toast.success(t('organization_updated'));
    } catch (e) {
      toast.error(t('failed_update'));
    } finally {
      setSavingOrg(false);
    }
  };

  const handleThemeChange = (next: 'dark' | 'light') => {
    setTheme(next);
    localStorage.setItem('arena360_theme', next);
    document.documentElement.classList.toggle('theme-light', next === 'light');
    document.documentElement.classList.toggle('dark', next === 'dark');
    toast.success(next === 'light' ? copy.lightThemeApplied : copy.darkThemeApplied);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error(copy.newPasswordsNoMatch);
      return;
    }
    if (newPassword.length < 6) {
      toast.error(copy.newPasswordMinLength);
      return;
    }
    setSavingPassword(true);
    try {
      await api.me.changePassword({ currentPassword, newPassword });
      toast.success(copy.passwordUpdatedSuccess);
      setPasswordModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err?.message || copy.failedUpdatePassword);
    } finally {
      setSavingPassword(false);
    }
  };

  const handle2faStart = async () => {
    setTwoFactorLoading(true);
    try {
      const res = await api.auth.setup2fa();
      setTwoFactorSetup({ secret: (res as any).secret, otpauthUrl: (res as any).otpauthUrl });
      setTwoFactorCode('');
    } catch (e: any) {
      toast.error(e?.message || copy.failedStart2faSetup);
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handle2faVerifySetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorCode.trim() || twoFactorCode.length !== 6) return;
    setTwoFactorLoading(true);
    try {
      const res = await api.auth.verify2faSetup(twoFactorCode.trim());
      setTwoFactorRecoveryCodes((res as any).recoveryCodes || []);
      setTwoFactorSetup(null);
      setTwoFactorCode('');
      setUser2faEnabled(true);
      toast.success(t('two_factor_enabled'));
    } catch (e: any) {
      toast.error(e?.message || copy.invalidCode);
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handle2faDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorDisablePw) return;
    setTwoFactorLoading(true);
    try {
      await api.auth.disable2fa(twoFactorDisablePw);
      setUser2faEnabled(false);
      setTwoFactorDisablePw('');
      toast.success(t('two_factor_disabled'));
    } catch (e: any) {
      toast.error(e?.message || copy.failedDisable2fa);
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const openSsoModal = (item?: SsoConfigItem) => {
    if (item) {
      setSsoEditing(item);
      setSsoForm({
        provider: (item.provider === 'SAML' ? 'SAML' : 'GOOGLE') as 'GOOGLE' | 'SAML',
        name: item.name,
        clientId: item.clientId || '',
        clientSecret: '',
        enabled: item.enabled,
        entryPoint: item.entryPoint || '',
        issuer: item.issuer || '',
        cert: item.cert || '',
      });
    } else {
      setSsoEditing(null);
      setSsoForm({ provider: 'GOOGLE', name: '', clientId: '', clientSecret: '', enabled: true, entryPoint: '', issuer: '', cert: '' });
    }
    setSsoModalOpen(true);
  };

  const handleSaveSso = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSso(true);
    try {
      if (ssoEditing) {
        await api.org.updateSsoConfig(ssoEditing.id, {
          name: ssoForm.name,
          clientId: ssoForm.provider === 'GOOGLE' ? (ssoForm.clientId || undefined) : undefined,
          clientSecret: ssoForm.provider === 'GOOGLE' ? (ssoForm.clientSecret || undefined) : undefined,
          enabled: ssoForm.enabled,
          entryPoint: ssoForm.provider === 'SAML' ? (ssoForm.entryPoint || undefined) : undefined,
          issuer: ssoForm.provider === 'SAML' ? (ssoForm.issuer || undefined) : undefined,
          cert: ssoForm.provider === 'SAML' ? (ssoForm.cert || undefined) : undefined,
        });
        toast.success(t('sso_config_updated'));
      } else {
        await api.org.createSsoConfig({
          provider: ssoForm.provider,
          name: ssoForm.name,
          clientId: ssoForm.provider === 'GOOGLE' ? (ssoForm.clientId || undefined) : undefined,
          clientSecret: ssoForm.provider === 'GOOGLE' ? (ssoForm.clientSecret || undefined) : undefined,
          enabled: ssoForm.enabled,
          entryPoint: ssoForm.provider === 'SAML' ? (ssoForm.entryPoint || undefined) : undefined,
          issuer: ssoForm.provider === 'SAML' ? (ssoForm.issuer || undefined) : undefined,
          cert: ssoForm.provider === 'SAML' ? (ssoForm.cert || undefined) : undefined,
        });
        toast.success(t('sso_config_added'));
      }
      setSsoModalOpen(false);
      const list = await api.org.getSsoConfigs();
      setSsoConfigs(list as SsoConfigItem[]);
    } catch (e: any) {
      toast.error(e?.message || t('failed_save'));
    } finally {
      setSavingSso(false);
    }
  };

  const handleDeleteSso = async (id: string) => {
    const shouldDelete = await confirm({
      title: t('delete_sso_title'),
      message: t('delete_sso_message'),
      confirmText: t('delete'),
      tone: 'danger',
    });
    if (!shouldDelete) return;
    try {
      await api.org.deleteSsoConfig(id);
      toast.success(t('deleted'));
      setSsoConfigs((prev) => prev.filter((c) => c.id !== id));
    } catch (e) {
      toast.error(t('failed_delete'));
    }
  };

  const openCfModal = (item?: CustomFieldDefItem) => {
    if (item) {
      setCfEditing(item);
      const opts = (item as any).options;
      setCfForm({
        entityType: item.entityType as 'PROJECT' | 'TASK' | 'CLIENT',
        key: item.key,
        label: item.label,
        fieldType: item.fieldType,
        optionsStr: Array.isArray(opts) ? opts.join('\n') : '',
        required: item.required,
      });
    } else {
      setCfEditing(null);
      setCfForm({ entityType: cfEntityFilter, key: '', label: '', fieldType: 'TEXT', optionsStr: '', required: false });
    }
    setCfModalOpen(true);
  };

  const handleSaveCf = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCf(true);
    try {
      const options = cfForm.fieldType === 'SELECT' && cfForm.optionsStr
        ? cfForm.optionsStr.split(/\n/).map((s) => s.trim()).filter(Boolean)
        : undefined;
      if (cfEditing) {
        await api.customFields.updateDef(cfEditing.id, {
          label: cfForm.label,
          fieldType: cfForm.fieldType,
          options,
          required: cfForm.required,
        });
        toast.success(t('custom_field_updated'));
      } else {
        await api.customFields.createDef({
          entityType: cfForm.entityType,
          key: cfForm.key,
          label: cfForm.label,
          fieldType: cfForm.fieldType,
          options,
          required: cfForm.required,
        });
        toast.success(t('custom_field_added'));
      }
      setCfModalOpen(false);
      const list = await api.customFields.listDefs();
      setCustomFieldDefs(list as CustomFieldDefItem[]);
    } catch (err: any) {
      toast.error(err?.message || t('failed_save'));
    } finally {
      setSavingCf(false);
    }
  };

  const handleDeleteCf = async (id: string) => {
    const shouldDelete = await confirm({
      title: t('delete_custom_field_title'),
      message: t('delete_custom_field_message'),
      confirmText: t('delete'),
      tone: 'danger',
    });
    if (!shouldDelete) return;
    try {
      await api.customFields.deleteDef(id);
      toast.success(t('deleted'));
      setCustomFieldDefs((prev) => prev.filter((c) => c.id !== id));
    } catch (e) {
      toast.error(t('failed_delete'));
    }
  };

  const openSlaModal = (item?: SlaPolicyItem) => {
    if (item) {
      setSlaEditing(item);
      setSlaForm({ name: item.name, entityType: item.entityType as any, targetHours: item.targetHours, clientId: item.clientId || '', enabled: item.enabled });
    } else {
      setSlaEditing(null);
      setSlaForm({ name: '', entityType: slaEntityFilter, targetHours: 24, clientId: '', enabled: true });
    }
    setSlaModalOpen(true);
  };

  const handleSaveSla = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSla(true);
    try {
      if (slaEditing) {
        await api.sla.updatePolicy(slaEditing.id, {
          name: slaForm.name,
          targetHours: slaForm.targetHours,
          clientId: slaForm.clientId || undefined,
          enabled: slaForm.enabled,
        });
        toast.success(t('sla_policy_updated'));
      } else {
        await api.sla.createPolicy({
          name: slaForm.name,
          entityType: slaForm.entityType,
          targetHours: slaForm.targetHours,
          clientId: slaForm.clientId || undefined,
          enabled: slaForm.enabled,
        });
        toast.success(t('sla_policy_added'));
      }
      setSlaModalOpen(false);
      const list = await api.sla.listPolicies();
      setSlaPolicies(list as SlaPolicyItem[]);
    } catch (err: any) {
      toast.error(err?.message || t('failed_save'));
    } finally {
      setSavingSla(false);
    }
  };

  const handleDeleteSla = async (id: string) => {
    const shouldDelete = await confirm({
      title: t('delete_sla_title'),
      message: t('delete_sla_message'),
      confirmText: t('delete'),
      tone: 'danger',
    });
    if (!shouldDelete) return;
    try {
      await api.sla.deletePolicy(id);
      toast.success(t('deleted'));
      setSlaPolicies((prev) => prev.filter((p) => p.id !== id));
    } catch (e) {
      toast.error(t('failed_delete'));
    }
  };

  const handleCheckBreaches = async () => {
    setCheckingBreaches(true);
    try {
      const res = await api.sla.checkBreaches();
      toast.success(res?.checked ? t('breaches_checked', { count: res.checked }) : t('no_breaches_found'));
    } catch (e) {
      toast.error(t('failed_check_breaches'));
    } finally {
      setCheckingBreaches(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold font-display text-white">{t('settings')}</h1>
        <p className="text-slate-400">{t('settings_subtitle')}</p>
      </div>

      {org && user?.role === Role.SUPER_ADMIN && (
        <GlassCard title={t('organization')} className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-cyan-500" />
          <div className="flex-1 space-y-4">
            <div>
              <Label>{t('organization_name')}</Label>
              <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="mt-1 max-w-md" placeholder={t('organization_name')} />
            </div>
            <div>
              <Label>{t('logo_url_optional')}</Label>
              <Input value={orgLogo} onChange={(e) => setOrgLogo(e.target.value)} className="mt-1 max-w-md" placeholder="https://..." />
            </div>
            <div className="flex gap-4 flex-wrap">
              <div>
                <Label>{t('primary_color')}</Label>
                <div className="flex gap-2 mt-1">
                  <input type="color" value={orgPrimaryColor} onChange={(e) => setOrgPrimaryColor(e.target.value)} className="w-10 h-10 rounded border border-slate-600 cursor-pointer" />
                  <Input value={orgPrimaryColor} onChange={(e) => setOrgPrimaryColor(e.target.value)} className="max-w-[120px]" />
                </div>
              </div>
              <div>
                <Label>{t('accent_color')}</Label>
                <div className="flex gap-2 mt-1">
                  <input type="color" value={orgAccentColor} onChange={(e) => setOrgAccentColor(e.target.value)} className="w-10 h-10 rounded border border-slate-600 cursor-pointer" />
                  <Input value={orgAccentColor} onChange={(e) => setOrgAccentColor(e.target.value)} className="max-w-[120px]" />
                </div>
              </div>
            </div>
            {usage && (
              <div className="flex flex-wrap gap-4 p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                <span className="text-slate-400 text-sm"><BarChart3 className="w-4 h-4 inline me-1" /> {t('users_label')}: <strong className="text-slate-200">{usage.users}</strong> / {org.maxUsers}</span>
                <span className="text-slate-400 text-sm">{t('projects')}: <strong className="text-slate-200">{usage.projects}</strong> / {org.maxProjects}</span>
                <span className="text-slate-400 text-sm">{t('storage_label')}: <strong className="text-slate-200">{usage.storageUsedMB} MB</strong> / {org.maxStorageMB} MB</span>
                <span className="text-slate-500 text-sm">{t('plan_label')}: <strong>{org.plan}</strong></span>
              </div>
            )}
            <Button onClick={handleSaveOrg} disabled={savingOrg}>{t('save')}</Button>
          </div>
        </GlassCard>
      )}

      {user?.role === Role.SUPER_ADMIN && <DigitalInclusionLabSettings />}

      {user?.role === Role.SUPER_ADMIN && (
        <GlassCard title={t('sso_configuration')} className="flex items-center gap-2">
          <Key className="w-5 h-5 text-cyan-500" />
          <div className="flex-1 space-y-4">
            <p className="text-slate-400 text-sm">{t('sso_description')}</p>
            {org?.slug && (
              <p className="text-slate-500 text-xs">{t('login_url')}: <code dir="ltr" className="bg-slate-800 px-1 rounded">?org={org.slug}</code> {t('sign_in_with_google_or_sso')}</p>
            )}
            <div className="space-y-2">
              {ssoConfigs.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                  <div>
                    <span className="font-medium text-white">{c.name}</span>
                    <span className="ms-2 text-slate-500 text-sm">{c.provider}</span>
                    {c.provider === 'GOOGLE' && c.clientId && <span className="ms-2 text-slate-600 text-xs">{t('sso_client_id_entry')}: {c.clientId.slice(0, 12)}…</span>}
                    {c.provider === 'SAML' && c.entryPoint && <span className="ms-2 text-slate-600 text-xs">{t('sso_entry_point')}: {c.entryPoint.slice(0, 30)}…</span>}
                    {!c.enabled && <span className="ms-2 text-[hsl(var(--brand-warning))] text-xs">{t('disabled')}</span>}
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="ghost" size="sm" aria-label={t('m08_edit_sso_config', { name: c.name })} onClick={() => openSsoModal(c)}><Pencil aria-hidden="true" className="w-4 h-4" /></Button>
                    <Button type="button" variant="ghost" size="sm" className="text-rose-400" aria-label={t('m08_delete_sso_config', { name: c.name })} onClick={() => handleDeleteSso(c.id)}><Trash2 aria-hidden="true" className="w-4 h-4" /></Button>
                  </div>
                </div>
              ))}
              {ssoConfigs.length === 0 && <p className="text-slate-500 text-sm">{t('no_sso_configurations')}</p>}
            </div>
            <Button variant="outline" onClick={() => openSsoModal()}>
              <Plus className="w-4 h-4 me-2" /> {t('add_sso')}
            </Button>
            <Modal isOpen={ssoModalOpen} onClose={() => setSsoModalOpen(false)} title={ssoEditing ? t('edit_sso_config') : t('add_sso_config')}>
              <form onSubmit={handleSaveSso} className="space-y-4">
                <div>
                  <Label>{t('provider')}</Label>
                  <select
                    value={ssoForm.provider}
                    onChange={(e) => setSsoForm((f) => ({ ...f, provider: e.target.value as 'GOOGLE' | 'SAML' }))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
                    disabled={!!ssoEditing}
                  >
                    <option value="GOOGLE">Google OAuth</option>
                    <option value="SAML">SAML (Okta, Entra ID, etc.)</option>
                  </select>
                </div>
                <div>
                  <Label>{t('display_name')}</Label>
                    <Input value={ssoForm.name} onChange={(e) => setSsoForm((f) => ({ ...f, name: e.target.value }))} placeholder={t('m08_sso_display_name_example')} required />
                </div>
                {ssoForm.provider === 'GOOGLE' && (
                  <>
                    <div>
                      <Label>{t('client_id')}</Label>
                      <Input value={ssoForm.clientId} onChange={(e) => setSsoForm((f) => ({ ...f, clientId: e.target.value }))} placeholder={t('client_id')} />
                    </div>
                    <div>
                      <Label>{t('client_secret')} {ssoEditing && <span className="text-slate-500 text-xs">{t('leave_blank_keep_current')}</span>}</Label>
                      <Input type="password" value={ssoForm.clientSecret} onChange={(e) => setSsoForm((f) => ({ ...f, clientSecret: e.target.value }))} placeholder={t('client_secret')} />
                    </div>
                  </>
                )}
                {ssoForm.provider === 'SAML' && (
                  <>
                    <div>
                      <Label>{t('idp_entry_point_url')}</Label>
                      <Input value={ssoForm.entryPoint} onChange={(e) => setSsoForm((f) => ({ ...f, entryPoint: e.target.value }))} placeholder="https://idp.example.com/sso" dir="ltr" />
                    </div>
                    <div>
                      <Label>{t('issuer_entity_id')}</Label>
                      <Input value={ssoForm.issuer} onChange={(e) => setSsoForm((f) => ({ ...f, issuer: e.target.value }))} placeholder={t('issuer_example')} />
                    </div>
                    <div>
                      <Label>{t('idp_certificate_pem')}</Label>
                      <textarea
                        value={ssoForm.cert}
                        onChange={(e) => setSsoForm((f) => ({ ...f, cert: e.target.value }))}
                        placeholder={t('m08_certificate_placeholder')}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm font-mono min-h-[100px]"
                        rows={4}
                      />
                    </div>
                  </>
                )}
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="sso-enabled" checked={ssoForm.enabled} onChange={(e) => setSsoForm((f) => ({ ...f, enabled: e.target.checked }))} className="rounded border-slate-600" />
                  <Label htmlFor="sso-enabled">{t('enabled')}</Label>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setSsoModalOpen(false)}>{t('cancel')}</Button>
                  <Button type="submit" disabled={savingSso}>{savingSso ? t('saving') : t('save')}</Button>
                </div>
              </form>
            </Modal>
          </div>
        </GlassCard>
      )}

      {user?.role === Role.SUPER_ADMIN && (
        <GlassCard title={t('custom_field_definitions')} className="flex items-center gap-2">
          <List className="w-5 h-5 text-cyan-500" />
          <div className="flex-1 space-y-4">
            <p className="text-slate-400 text-sm">{t('custom_fields_description')}</p>
            <div className="flex gap-2 items-center">
              <span className="text-slate-500 text-sm">{t('entity')}:</span>
              <select value={cfEntityFilter} onChange={(e) => setCfEntityFilter(e.target.value as any)} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white">
                <option value="PROJECT">{t('project')}</option>
                <option value="TASK">{t('task')}</option>
                <option value="CLIENT">{t('client')}</option>
              </select>
            </div>
            <div className="space-y-2">
              {customFieldDefs.filter((d) => d.entityType === cfEntityFilter).map((d) => (
                <div key={d.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                  <span className="font-medium text-white">{d.label}</span>
                  <span className="text-slate-500 text-sm">{d.key} · {d.fieldType}</span>
                  <div className="flex gap-2">
                    <Button type="button" variant="ghost" size="sm" aria-label={t('m08_edit_custom_field', { name: d.label })} onClick={() => openCfModal(d)}><Pencil aria-hidden="true" className="w-4 h-4" /></Button>
                    <Button type="button" variant="ghost" size="sm" className="text-rose-400" aria-label={t('m08_delete_custom_field', { name: d.label })} onClick={() => handleDeleteCf(d.id)}><Trash2 aria-hidden="true" className="w-4 h-4" /></Button>
                  </div>
                </div>
              ))}
              {customFieldDefs.filter((d) => d.entityType === cfEntityFilter).length === 0 && <p className="text-slate-500 text-sm">{t('no_custom_fields')}</p>}
            </div>
            <Button variant="outline" onClick={() => openCfModal()}>
              <Plus className="w-4 h-4 me-2" /> {t('add_custom_field')}
            </Button>
            <Modal isOpen={cfModalOpen} onClose={() => setCfModalOpen(false)} title={cfEditing ? t('m08_edit_custom_field_title') : t('m08_add_custom_field_title')}>
              <form onSubmit={handleSaveCf} className="space-y-4">
                <div>
                  <Label>{t('entity_type')}</Label>
                  <select value={cfForm.entityType} onChange={(e) => setCfForm((f) => ({ ...f, entityType: e.target.value as any }))} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-white" disabled={!!cfEditing}>
                    <option value="PROJECT">{t('project')}</option>
                    <option value="TASK">{t('task')}</option>
                    <option value="CLIENT">{t('client')}</option>
                  </select>
                </div>
                <div>
                  <Label>{t('field_key_hint')}</Label>
                  <Input value={cfForm.key} onChange={(e) => setCfForm((f) => ({ ...f, key: e.target.value }))} placeholder={t('m08_field_key_example')} required disabled={!!cfEditing} className="mt-1" />
                </div>
                <div>
                  <Label>{t('field_label')}</Label>
                  <Input value={cfForm.label} onChange={(e) => setCfForm((f) => ({ ...f, label: e.target.value }))} placeholder={t('field_label')} required className="mt-1" />
                </div>
                <div>
                  <Label>{t('field_type')}</Label>
                  <select value={cfForm.fieldType} onChange={(e) => setCfForm((f) => ({ ...f, fieldType: e.target.value }))} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-white">
                    <option value="TEXT">{t('text')}</option>
                    <option value="NUMBER">{t('number')}</option>
                    <option value="DATE">{t('date')}</option>
                    <option value="SELECT">{t('select')}</option>
                    <option value="CHECKBOX">{t('checkbox')}</option>
                  </select>
                </div>
                {cfForm.fieldType === 'SELECT' && (
                  <div>
                    <Label>{t('options_one_per_line')}</Label>
                    <textarea value={cfForm.optionsStr} onChange={(e) => setCfForm((f) => ({ ...f, optionsStr: e.target.value }))} rows={4} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white" placeholder={t('option_a_example')} />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="cf-required" checked={cfForm.required} onChange={(e) => setCfForm((f) => ({ ...f, required: e.target.checked }))} className="rounded border-slate-600" />
                  <Label htmlFor="cf-required">{t('required')}</Label>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setCfModalOpen(false)}>{t('cancel')}</Button>
                  <Button type="submit" disabled={savingCf}>{savingCf ? t('saving') : t('save')}</Button>
                </div>
              </form>
            </Modal>
          </div>
        </GlassCard>
      )}

      {user?.role === Role.SUPER_ADMIN && (
        <GlassCard title={t('sla_policies')} className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-cyan-500" />
          <div className="flex-1 space-y-4">
            <p className="text-slate-400 text-sm">{t('sla_description')}</p>
            <div className="flex gap-2 items-center flex-wrap">
              <span className="text-slate-500 text-sm">{t('entity')}:</span>
              <select value={slaEntityFilter} onChange={(e) => setSlaEntityFilter(e.target.value as any)} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white">
                <option value="TASK">{t('task')}</option>
                <option value="FINDING">{t('finding')}</option>
              </select>
              <Button variant="outline" size="sm" onClick={handleCheckBreaches} disabled={checkingBreaches}>{checkingBreaches ? t('checking') : t('check_breaches')}</Button>
            </div>
            <div className="space-y-2">
              {slaPolicies.filter((p) => p.entityType === slaEntityFilter).map((p) => (
                <div key={p.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                  <span className="font-medium text-white">{p.name}</span>
                  <span className="text-slate-500 text-sm">{p.targetHours}h {!p.enabled && <span className="text-[hsl(var(--brand-warning))]">{t('disabled')}</span>}</span>
                  <div className="flex gap-2">
                    <Button type="button" variant="ghost" size="sm" aria-label={`${t('edit_sla_policy')}: ${p.name}`} onClick={() => openSlaModal(p)}><Pencil aria-hidden="true" className="w-4 h-4" /></Button>
                    <Button type="button" variant="ghost" size="sm" className="text-rose-400" aria-label={`${t('delete_sla_title')}: ${p.name}`} onClick={() => handleDeleteSla(p.id)}><Trash2 aria-hidden="true" className="w-4 h-4" /></Button>
                  </div>
                </div>
              ))}
              {slaPolicies.filter((p) => p.entityType === slaEntityFilter).length === 0 && <p className="text-slate-500 text-sm">{t('no_sla_policies')}</p>}
            </div>
            <Button variant="outline" onClick={() => openSlaModal()}>
              <Plus className="w-4 h-4 me-2" /> {t('add_sla_policy')}
            </Button>
            <Modal isOpen={slaModalOpen} onClose={() => setSlaModalOpen(false)} title={slaEditing ? t('edit_sla_policy') : t('add_sla_policy')}>
              <form onSubmit={handleSaveSla} className="space-y-4">
                <div>
                  <Label>{t('policy_name')}</Label>
                  <Input value={slaForm.name} onChange={(e) => setSlaForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Task response 24h" required className="mt-1" />
                </div>
                <div>
                  <Label>{t('entity_type')}</Label>
                  <select value={slaForm.entityType} onChange={(e) => setSlaForm((f) => ({ ...f, entityType: e.target.value as any }))} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-white" disabled={!!slaEditing}>
                    <option value="TASK">{t('task')}</option>
                    <option value="FINDING">{t('finding')}</option>
                  </select>
                </div>
                <div>
                  <Label>{t('target_hours')}</Label>
                  <Input type="number" min={1} value={slaForm.targetHours} onChange={(e) => setSlaForm((f) => ({ ...f, targetHours: parseInt(e.target.value, 10) || 24 }))} className="mt-1" />
                </div>
                <div>
                  <Label>{t('client_id_optional')}</Label>
                  <Input value={slaForm.clientId} onChange={(e) => setSlaForm((f) => ({ ...f, clientId: e.target.value }))} placeholder="cuid" className="mt-1" />
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="sla-enabled" checked={slaForm.enabled} onChange={(e) => setSlaForm((f) => ({ ...f, enabled: e.target.checked }))} className="rounded border-slate-600" />
                  <Label htmlFor="sla-enabled">{t('enabled')}</Label>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setSlaModalOpen(false)}>{t('cancel')}</Button>
                  <Button type="submit" disabled={savingSla}>{savingSla ? t('saving') : t('save')}</Button>
                </div>
              </form>
            </Modal>
          </div>
        </GlassCard>
      )}

      <GlassCard title={t('accessibility_section')}>
        {!accessibilitySnapshot.loaded ? (
          <p role="status" className="text-sm text-slate-500">{t('accessibility_preferences_loading')}</p>
        ) : (
          <div className="space-y-5">
            <PreferenceSwitch
              id="accessibility-assistant-enabled"
              label={t('accessibility_assistant')}
              description={t('accessibility_assistant_description')}
              checked={accessibilitySnapshot.preferences.assistantEnabled}
              disabled={savingAccessibility}
              onChange={(checked) => void saveAccessibilityPatch({ assistantEnabled: checked })}
            />
            <PreferenceSwitch
              id="accessibility-spoken-guidance-enabled"
              label={t('accessibility_spoken_guidance')}
              description={t('accessibility_spoken_guidance_description')}
              checked={accessibilitySnapshot.preferences.spokenGuidanceEnabled}
              disabled={savingAccessibility}
              onChange={(checked) => void saveAccessibilityPatch({ spokenGuidanceEnabled: checked })}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Label htmlFor="accessibility-reading-detail">{t('accessibility_reading_detail')}</Label>
              <select
                id="accessibility-reading-detail"
                value={accessibilitySnapshot.preferences.readingDetail}
                disabled={savingAccessibility}
                onChange={(event) => void saveAccessibilityPatch({ readingDetail: event.target.value as 'concise' | 'detailed' })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="concise">{t('speech_concise_mode')}</option>
                <option value="detailed">{t('speech_detailed_option')}</option>
              </select>
            </div>
            <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              <legend className="px-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{t('accessibility_announcement_preferences')}</legend>
              {([
                ['navigation', 'accessibility_navigation_announcements'],
                ['tableExploration', 'accessibility_table_announcements'],
                ['loadingProgress', 'accessibility_loading_announcements'],
                ['errorsWarnings', 'accessibility_error_announcements'],
                ['completionExports', 'accessibility_completion_announcements'],
              ] as const).map(([key, labelKey]) => (
                <PreferenceSwitch
                  key={key}
                  id={`accessibility-announcement-${key}`}
                  label={t(labelKey)}
                  checked={accessibilitySnapshot.preferences.announcements[key]}
                  disabled={savingAccessibility}
                  onChange={(checked) => void saveAccessibilityPatch({ announcements: { [key]: checked } as Partial<typeof accessibilitySnapshot.preferences.announcements> })}
                />
              ))}
            </fieldset>
            <PreferenceSwitch
              id="accessibility-push-to-talk-enabled"
              label={t('accessibility_voice_commands')}
              description={t('accessibility_voice_commands_description')}
              checked={accessibilitySnapshot.preferences.pushToTalkEnabled}
              disabled={savingAccessibility}
              onChange={(checked) => void saveAccessibilityPatch({ pushToTalkEnabled: checked })}
            />
            {savingAccessibility && <p role="status" className="text-xs text-slate-500">{t('saving')}</p>}
          </div>
        )}
      </GlassCard>

      <GlassCard title={copy.appearance}>
        <div className="space-y-2">
          <Label>{copy.theme}</Label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleThemeChange('dark')}
              className="px-4 py-2 rounded-lg border bg-slate-700 border-cyan-500 text-white"
            >
              {copy.dark}
            </button>
          </div>
        </div>
      </GlassCard>

      <GlassCard title={copy.twoFactorAuthentication} className="flex items-center gap-2">
        <Smartphone className="w-5 h-5 text-cyan-500" />
        <div className="flex-1 space-y-4">
          {user2faEnabled ? (
            <>
              <p className="text-slate-400 text-sm">{copy.twoFactorEnabledDesc}</p>
              <form onSubmit={handle2faDisable} className="flex gap-2 items-end">
                <div className="flex-1 max-w-xs">
                  <Label>{copy.passwordToDisable2fa}</Label>
                  <Input type="password" value={twoFactorDisablePw} onChange={(e) => setTwoFactorDisablePw(e.target.value)} placeholder={copy.yourPassword} className="mt-1" />
                </div>
                <Button type="submit" variant="outline" disabled={twoFactorLoading || !twoFactorDisablePw}>{copy.disable2fa}</Button>
              </form>
            </>
          ) : twoFactorSetup ? (
            <form onSubmit={handle2faVerifySetup} className="space-y-4">
              <p className="text-slate-400 text-sm">{copy.twoFactorSetupDesc}</p>
              <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700 font-mono text-sm break-all text-slate-300">{twoFactorSetup.secret}</div>
              <p className="text-slate-500 text-xs">
                <a href={twoFactorSetup.otpauthUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-500 hover:underline">{copy.openOtpauthUrl}</a> {copy.otpauthHint}
              </p>
              <div>
                <Label>{copy.enter6DigitCode}</Label>
                <Input value={twoFactorCode} onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" className="mt-1 max-w-[120px]" maxLength={6} />
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={twoFactorLoading || twoFactorCode.length !== 6}>{copy.verifyAndEnable}</Button>
                <Button type="button" variant="ghost" onClick={() => setTwoFactorSetup(null)}>{t('cancel')}</Button>
              </div>
            </form>
          ) : (
            <>
              <p className="text-slate-400 text-sm">{copy.enable2faDesc}</p>
              <Button onClick={handle2faStart} disabled={twoFactorLoading}>{copy.enable2fa}</Button>
            </>
          )}
          <Modal isOpen={twoFactorRecoveryCodes != null} onClose={() => setTwoFactorRecoveryCodes(null)} title={copy.recoveryCodes}>
            {twoFactorRecoveryCodes && (
              <>
                <p className="text-slate-400 text-sm mb-2">{copy.recoveryCodesDesc}</p>
                <div className="font-mono text-sm bg-slate-800/50 p-3 rounded-lg space-y-1">
                  {twoFactorRecoveryCodes.map((c, i) => <div key={i}>{c}</div>)}
                </div>
                <Button className="mt-4" onClick={() => setTwoFactorRecoveryCodes(null)}>{copy.done}</Button>
              </>
            )}
          </Modal>
        </div>
      </GlassCard>

      <GlassCard title={copy.profile}>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-slate-800 border border-slate-600 flex items-center justify-center text-2xl text-slate-400">
            <User />
          </div>
          <div>
            <h3 className="text-lg font-medium text-white">{user?.name}</h3>
            <div className="flex items-center gap-2">
              <p className="text-slate-400">{user?.email}</p>
              <div className="flex items-center gap-1.5 bg-slate-800/50 px-2 py-0.5 rounded border border-slate-700/50">
                <code className="text-[10px] text-slate-500 font-mono">{user?.id}</code>
                <CopyButton value={user?.id || ''} className="scale-75 origin-left rtl:origin-right" />
              </div>
            </div>
            <p className="text-cyan-500 text-sm mt-1">{user?.role}</p>
          </div>
        </div>
      </GlassCard>


      <div className="grid md:grid-cols-2 gap-6">
        <GlassCard title={copy.notifications}>
          <div className="space-y-4">
            {notifPrefs && (
              <>
                {[
                  { key: 'emailTasks' as const, label: copy.emailTaskAssignments },
                  { key: 'emailFindings' as const, label: copy.emailFindingAssignments },
                  { key: 'emailInvoices' as const, label: copy.emailInvoiceOverdue },
                  { key: 'inApp' as const, label: copy.inAppNotifications },
                ].map(({ key, label }) => (
                  <div key={key} className="flex items-center justify-between p-2 rounded hover:bg-slate-800/30">
                    <span className="text-slate-300">{label}</span>
                    <button
                      type="button"
                      aria-label={label}
                      aria-pressed={notifPrefs[key]}
                      onClick={() => setNotifPrefs(prev => prev ? { ...prev, [key]: !prev[key] } : prev)}
                      className={`w-10 h-5 rounded-full border relative transition-colors ${notifPrefs[key] ? 'bg-cyan-600 border-cyan-500' : 'bg-slate-700 border-slate-600'}`}
                    >
                      <div className={`absolute top-0.5 w-3.5 h-3.5 rounded-full transition-all ${notifPrefs[key] ? 'end-1 bg-white' : 'start-1 bg-slate-400'}`} />
                    </button>
                  </div>
                ))}
                <Button
                  onClick={async () => {
                    if (!notifPrefs) return;
                    setSavingNotif(true);
                    try {
                      await api.notifications.updatePreferences(notifPrefs);
                      toast.success(copy.preferencesSaved);
                    } catch (e) {
                      toast.error(copy.failedSave);
                    } finally {
                      setSavingNotif(false);
                    }
                  }}
                  disabled={savingNotif}
                >
                  {copy.savePreferences}
                </Button>
              </>
            )}
            {!notifPrefs && <p className="text-slate-500 text-sm">{t('loading')}</p>}
          </div>
        </GlassCard>

        <GlassCard title={copy.security}>
          <div className="space-y-4">
            <Button variant="secondary" className="w-full justify-between" onClick={() => setPasswordModalOpen(true)}>
              {copy.changePassword} <Shield className="w-4 h-4 text-slate-400" />
            </Button>
            <Button variant="secondary" className="w-full justify-between">
              {copy.twoFactorAuth} <span className="text-[hsl(var(--brand-success))] text-xs">{copy.enabled}</span>
            </Button>
          </div>
        </GlassCard>
      </div>

      <Modal isOpen={passwordModalOpen} onClose={() => setPasswordModalOpen(false)} title={copy.changePasswordTitle}>
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <Label>{copy.currentPassword}</Label>
            <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          </div>
          <div>
            <Label>{copy.newPassword}</Label>
            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} />
          </div>
          <div>
            <Label>{copy.confirmNewPassword}</Label>
            <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={6} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setPasswordModalOpen(false)}>{t('cancel')}</Button>
            <Button type="submit" disabled={savingPassword}>{savingPassword ? copy.updating : copy.updatePassword}</Button>
          </div>
        </form>
      </Modal>

    </div>
  );
};

export default Settings;
