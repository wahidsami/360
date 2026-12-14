import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { Role } from '../types';
import { AdminDashboard } from './dashboard/AdminDashboard';
import { DevDashboard } from './dashboard/DevDashboard';
import { ClientDashboard } from './dashboard/ClientDashboard';

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { t } = useTranslation();

  if (!user) return null;

  const withLabIntroduction = (dashboard: React.ReactNode) => <>
    <section aria-labelledby="digital-inclusion-lab-title" className="mb-6 rounded-2xl border border-slate-700 bg-slate-900/60 p-5">
      <h2 id="digital-inclusion-lab-title" className="text-xl font-bold text-white">{t('inclusion_lab_title')}</h2>
      <p className="mt-2 text-sm text-slate-300">{t('inclusion_lab_content_pending')}</p>
      <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-slate-400">
        <li>{t('inclusion_lab_services_pending')}</li>
        <li>{t('inclusion_lab_booking_pending')}</li>
        <li>{t('inclusion_lab_contact_pending')}</li>
      </ul>
    </section>
    {dashboard}
  </>;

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
