import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GlassCard, Button, Input, Label } from '../components/ui/UIComponents';
import { api } from '../services/api';
import toast from 'react-hot-toast';

type Service = { id: string; name: string; shortDescription: string; description: string; sortOrder: number; active: boolean };
type LanguageProfile = { name: string; introduction: string; description: string; purpose: string; bookingProcedure: string; bookingInstructions: string; bookingUrl: string; contact: string; additionalBookingInfo: string; services: Service[] };
type Profile = { en: LanguageProfile; ar: LanguageProfile };
const blankLanguage = (): LanguageProfile => ({ name: '', introduction: '', description: '', purpose: '', bookingProcedure: '', bookingInstructions: '', bookingUrl: '', contact: '', additionalBookingInfo: '', services: [] });
const blankProfile = (): Profile => ({ en: blankLanguage(), ar: blankLanguage() });

const DigitalInclusionLabSettings: React.FC = () => {
  const { t } = useTranslation();
  const [profile, setProfile] = useState<Profile>(blankProfile);
  const [language, setLanguage] = useState<'en' | 'ar'>('en');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => { api.org.getDigitalInclusionLab().then((value) => setProfile({ ...blankProfile(), ...(value || {}) })).catch(() => toast.error(t('lab_load_failed'))).finally(() => setLoading(false)); }, []);
  const current = profile[language];
  const update = (field: keyof Omit<LanguageProfile, 'services'>, value: string) => setProfile((p) => ({ ...p, [language]: { ...p[language], [field]: value } }));
  const updateService = (index: number, patch: Partial<Service>) => setProfile((p) => ({ ...p, [language]: { ...p[language], services: p[language].services.map((service, i) => i === index ? { ...service, ...patch } : service) } }));
  const reorder = (index: number, delta: number) => setProfile((p) => { const services = [...p[language].services]; const target = index + delta; if (target < 0 || target >= services.length) return p; [services[index], services[target]] = [services[target], services[index]]; return { ...p, [language]: { ...p[language], services: services.map((s, i) => ({ ...s, sortOrder: i })) } }; });
  const save = async () => {
    for (const locale of ['en', 'ar'] as const) {
      const value = profile[locale].bookingUrl.trim();
      if (value) {
        try { const url = new URL(value); if (url.protocol !== 'https:' || url.username || url.password) throw new Error('invalid'); }
        catch { toast.error(t('lab_invalid_url')); return; }
      }
    }
    setSaving(true); try { const normalized = { en: { ...profile.en, services: profile.en.services.map((s, i) => ({ ...s, sortOrder: i })) }, ar: { ...profile.ar, services: profile.ar.services.map((s, i) => ({ ...s, sortOrder: i })) } }; await api.org.updateDigitalInclusionLab(normalized); setProfile(normalized); toast.success(t('lab_saved')); } catch { toast.error(t('lab_save_failed')); } finally { setSaving(false); }
  };
  const field = (key: keyof Omit<LanguageProfile, 'services'>, label: string, multiline = false) => <div key={key}><Label htmlFor={`lab-${language}-${key}`}>{t(label)}</Label>{multiline ? <textarea id={`lab-${language}-${key}`} dir={language === 'ar' ? 'rtl' : 'ltr'} value={current[key]} onChange={(e) => update(key, e.target.value)} rows={key === 'introduction' ? 3 : 5} className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-slate-100" /> : <Input id={`lab-${language}-${key}`} dir={language === 'ar' ? 'rtl' : 'ltr'} value={current[key]} onChange={(e) => update(key, e.target.value)} className="mt-1" type={key === 'bookingUrl' ? 'url' : 'text'} />}</div>;
  return <GlassCard title={t('lab_settings_title')}>
    <div className="space-y-5">
      <p className="text-sm text-slate-400">{t('lab_settings_help')}</p>
      <div role="group" aria-label={t('language')} className="flex gap-2"><Button type="button" aria-pressed={language === 'en'} variant={language === 'en' ? 'primary' : 'ghost'} onClick={() => setLanguage('en')}>{t('english')}</Button><Button type="button" aria-pressed={language === 'ar'} variant={language === 'ar' ? 'primary' : 'ghost'} onClick={() => setLanguage('ar')}>{t('arabic')}</Button></div>
      {loading ? <p role="status">{t('loading_ellipsis')}</p> : <>
        <div className="grid gap-4 md:grid-cols-2">
          {field('name', 'lab_name')}{field('introduction', 'lab_introduction', true)}{field('description', 'lab_description', true)}{field('purpose', 'lab_purpose', true)}
          {field('bookingProcedure', 'lab_booking_procedure', true)}{field('bookingInstructions', 'lab_booking_instructions', true)}{field('bookingUrl', 'lab_booking_url')}{field('contact', 'lab_contact')}{field('additionalBookingInfo', 'lab_additional_booking', true)}
        </div>
        <section aria-labelledby="lab-services-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-3"><h3 id="lab-services-heading" className="font-semibold text-slate-100">{t('lab_services')}</h3><Button type="button" variant="secondary" onClick={() => setProfile((p) => ({ ...p, [language]: { ...p[language], services: [...p[language].services, { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: '', shortDescription: '', description: '', sortOrder: p[language].services.length, active: true }] } }))}>{t('lab_add_service')}</Button></div>
          {current.services.map((service, index) => <fieldset key={service.id || index} className="grid gap-3 rounded-lg border border-slate-700 p-4 md:grid-cols-2" dir={language === 'ar' ? 'rtl' : 'ltr'}><legend className="px-2 text-sm text-slate-400">{t('lab_service')} {index + 1}</legend>
            <div><Label htmlFor={`lab-service-${index}-name`}>{t('lab_service_name')}</Label><Input id={`lab-service-${index}-name`} value={service.name} onChange={(e) => updateService(index, { name: e.target.value })} /></div>
            <div><Label htmlFor={`lab-service-${index}-short`}>{t('lab_service_short_description')}</Label><Input id={`lab-service-${index}-short`} value={service.shortDescription} onChange={(e) => updateService(index, { shortDescription: e.target.value })} /></div>
            <div className="md:col-span-2"><Label htmlFor={`lab-service-${index}-description`}>{t('lab_service_description')}</Label><textarea id={`lab-service-${index}-description`} value={service.description} onChange={(e) => updateService(index, { description: e.target.value })} rows={3} className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-slate-100" /></div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={service.active} onChange={(e) => updateService(index, { active: e.target.checked })} />{t('lab_service_active')}</label>
            <div className="flex flex-wrap gap-2"><Button type="button" variant="ghost" disabled={index === 0} aria-label={t('move_up')} onClick={() => reorder(index, -1)}>{t('move_up')}</Button><Button type="button" variant="ghost" disabled={index === current.services.length - 1} aria-label={t('move_down')} onClick={() => reorder(index, 1)}>{t('move_down')}</Button><Button type="button" variant="ghost" onClick={() => setProfile((p) => ({ ...p, [language]: { ...p[language], services: p[language].services.filter((_, i) => i !== index).map((s, i) => ({ ...s, sortOrder: i })) } }))}>{t('remove')}</Button></div>
          </fieldset>)}
        </section>
        <Button onClick={save} disabled={saving}>{saving ? t('saving') : t('save')}</Button>
      </>}
    </div>
  </GlassCard>;
};
export default DigitalInclusionLabSettings;
