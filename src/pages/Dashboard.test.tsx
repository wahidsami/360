import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';
import i18n from '../services/i18n';
import { syncDocumentLocale } from '../services/documentLocale';

const { getLab } = vi.hoisted(() => ({ getLab: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'PM' } }) }));
vi.mock('../services/api', () => ({ api: { org: { getDigitalInclusionLab: getLab } } }));
vi.mock('./dashboard/AdminDashboard', () => ({ AdminDashboard: () => <div>Dashboard module</div> }));
vi.mock('./dashboard/DevDashboard', () => ({ DevDashboard: () => <div>Developer module</div> }));
vi.mock('./dashboard/ClientDashboard', () => ({ ClientDashboard: () => <div>Client module</div> }));

describe('Digital Inclusion Lab dashboard introduction', () => {
  beforeEach(() => getLab.mockResolvedValue({ en: { name: 'The Lab', introduction: 'Approved English introduction', description: '', purpose: '', bookingProcedure: 'Call our team', bookingInstructions: '', bookingUrl: 'https://example.org/book', contact: '', additionalBookingInfo: '', services: [{ id: '1', name: 'Testing', shortDescription: 'User testing', description: '', sortOrder: 1, active: true }, { id: '2', name: 'Hidden', shortDescription: '', description: '', sortOrder: 2, active: false }] }, ar: { name: 'المختبر', introduction: 'مقدمة معتمدة', description: '', purpose: '', bookingProcedure: '', bookingInstructions: '', bookingUrl: '', contact: '', additionalBookingInfo: '', services: [] } }));
  afterEach(async () => { await i18n.changeLanguage('en'); syncDocumentLocale('en'); });

  it('displays configured content, ordered active services and approved booking information', async () => {
    render(<Dashboard />);
    expect(await screen.findByRole('heading', { name: 'The Lab' })).toBeTruthy();
    expect(screen.getByText('Approved English introduction')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Testing' })).toBeTruthy();
    expect(screen.queryByText('Hidden')).toBeNull();
    expect(screen.getByRole('link', { name: 'Open booking page' })).toBeTruthy();
  });

  it('renders configured Arabic content with RTL direction', async () => {
    await i18n.changeLanguage('ar'); syncDocumentLocale('ar');
    render(<Dashboard />);
    expect(await screen.findByRole('heading', { name: 'المختبر' })).toBeTruthy();
    expect(screen.getByText('مقدمة معتمدة')).toBeTruthy();
    await waitFor(() => expect(document.documentElement.dir).toBe('rtl'));
  });
});
