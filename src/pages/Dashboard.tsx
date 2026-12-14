import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { Role } from '../types';
import { AdminDashboard } from './dashboard/AdminDashboard';
import { DevDashboard } from './dashboard/DevDashboard';
import { ClientDashboard } from './dashboard/ClientDashboard';
import { api } from '../services/api';

type LabProfile = { en?: any; ar?: any };

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const [lab, setLab] = useState<LabProfile | null>(null);
  const [labLoaded, setLabLoaded] = useState(false);
  const isArabic = i18n.language?.startsWith('ar');

  useEffect(() => {
    let active = true;
    api.org.getDigitalInclusionLab().then((data) => { if (active) setLab(data); }).catch(() => { if (active) setLab(null); }).finally(() => { if (active) setLabLoaded(true); });
    return () => { active = false; };
  }, [user?.id]);

  if (!user) return null;

  const withLabIntroduction = (dashboard: React.ReactNode) => {
    const content = lab?.[isArabic ? 'ar' : 'en'];
    const services = Array.isArray(content?.services) ? content.services.filter((service: any) => service.active && service.name.trim()).sort((a: any, b: any) => a.sortOrder - b.sortOrder) : [];
    let safeBookingUrl = '';
    try { const parsed = new URL(content?.bookingUrl || ''); if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) safeBookingUrl = parsed.toString(); } catch { /* Invalid stored links are omitted. */ }
    const hasContent = !!(content && [content.name, content.introduction, content.description, content.purpose, content.bookingProcedure, content.bookingInstructions, content.bookingUrl, content.contact, content.additionalBookingInfo].some((value) => typeof value === 'string' && value.trim()) || services.length);
    const labSection = hasContent && content ? <section aria-labelledby="digital-inclusion-lab-title" dir={isArabic ? 'rtl' : 'ltr'} className="mb-6 rounded-2xl border border-slate-700 bg-slate-900/60 p-5">
      <h2 id="digital-inclusion-lab-title" className="text-xl font-bold text-white">{content.name || t('inclusion_lab_title')}</h2>
      {content.introduction && <p className="mt-2 text-sm text-slate-300">{content.introduction}</p>}
      {content.description && <p className="mt-2 whitespace-pre-line text-sm text-slate-300">{content.description}</p>}
      {content.purpose && <p className="mt-2 whitespace-pre-line text-sm text-slate-300">{content.purpose}</p>}
      {services.length > 0 && <div className="mt-4"><h3 className="font-semibold text-slate-100">{t('lab_services')}</h3><ul className="mt-2 grid gap-3 sm:grid-cols-2">{services.map((service: any) => <li key={service.id || service.name} className="rounded-lg border border-slate-700 p-3"><h4 className="font-medium text-white">{service.name}</h4>{service.shortDescription && <p className="mt-1 text-sm text-slate-300">{service.shortDescription}</p>}{service.description && <p className="mt-1 whitespace-pre-line text-sm text-slate-400">{service.description}</p>}</li>)}</ul></div>}
      {(content.bookingProcedure || content.bookingInstructions || content.additionalBookingInfo || safeBookingUrl || content.contact) && <div className="mt-4 space-y-2"><h3 className="font-semibold text-slate-100">{t('lab_booking')}</h3>{content.bookingProcedure && <p className="whitespace-pre-line text-sm text-slate-300">{content.bookingProcedure}</p>}{content.bookingInstructions && <p className="whitespace-pre-line text-sm text-slate-300">{content.bookingInstructions}</p>}{content.additionalBookingInfo && <p className="whitespace-pre-line text-sm text-slate-300">{content.additionalBookingInfo}</p>}{safeBookingUrl && <a className="text-cyan-300 underline" href={safeBookingUrl} target="_blank" rel="noreferrer">{t('lab_booking_link')}</a>}{content.contact && <p className="text-sm text-slate-300">{t('lab_contact')}: <bdi>{content.contact}</bdi></p>}</div>}
    </section> : !hasContent && labLoaded && user.role === Role.SUPER_ADMIN ? <section aria-labelledby="digital-inclusion-lab-title" className="mb-6 rounded-2xl border border-slate-700 bg-slate-900/60 p-5"><h2 id="digital-inclusion-lab-title" className="text-xl font-bold text-white">{t('inclusion_lab_title')}</h2><p className="mt-2 text-sm text-slate-300">{t('lab_admin_empty')}</p></section> : null;
    return <>{labSection}{dashboard}</>;
  };

  switch (user.role) {
    case Role.DEV:
    case Role.QA:
      return withLabIntroduction(<DevDashboard role={user.role} />);
    case Role.FINANCE:
      return withLabIntroduction(<AdminDashboard role={user.role} />);
    case Role.CLIENT_OWNER:
    case Role.CLIENT_MANAGER:
    case Role.CLIENT_MEMBER:
    case Role.VIEWER:
      return withLabIntroduction(<ClientDashboard role={user.role} />);
    default:
      // SUPER_ADMIN, OPS, PM
      return withLabIntroduction(<AdminDashboard role={user.role} />);
  }
};

export default Dashboard;
