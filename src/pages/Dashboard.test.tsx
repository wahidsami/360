import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';
import i18n from '../services/i18n';
import { syncDocumentLocale } from '../services/documentLocale';

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'PM' } }) }));
vi.mock('./dashboard/AdminDashboard', () => ({ AdminDashboard: () => <div>Dashboard module</div> }));
vi.mock('./dashboard/DevDashboard', () => ({ DevDashboard: () => <div>Developer module</div> }));
vi.mock('./dashboard/ClientDashboard', () => ({ ClientDashboard: () => <div>Client module</div> }));

describe('Digital Inclusion Lab dashboard introduction', () => {
  afterEach(async () => { await i18n.changeLanguage('en'); syncDocumentLocale('en'); });

  it('discloses missing approved content instead of inventing services or booking details', () => {
    render(<Dashboard />);
    expect(screen.getByRole('heading', { name: 'Digital Inclusion Lab' })).toBeTruthy();
    expect(screen.getByText(/approved introductory content.*not been provided/i)).toBeTruthy();
    expect(screen.getByText(/approved service information is pending/i)).toBeTruthy();
    expect(screen.getByText(/booking link or contact information: not provided yet/i)).toBeTruthy();
  });

  it('renders the introduction in Arabic when Arabic is selected', async () => {
    await i18n.changeLanguage('ar');
    syncDocumentLocale('ar');
    render(<Dashboard />);
    expect(screen.getByRole('heading', { name: 'مختبر الشمول الرقمي' })).toBeTruthy();
    expect(document.documentElement.dir).toBe('rtl');
  });
});
