import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext';
import i18n from '../services/i18n';
import Login from './Login';

const apiMock = vi.hoisted(() => ({
  me: vi.fn(), login: vi.fn(), verify2faLogin: vi.fn(), signupOrg: vi.fn(), demoLogin: vi.fn(),
  getOrgBySlug: vi.fn(),
}));
vi.mock('../services/api', () => ({
  AUTH_SESSION_INVALIDATED_EVENT: 'arena360:auth-session-invalidated',
  api: { auth: apiMock, public: { getOrgBySlug: apiMock.getOrgBySlug } },
}));

describe('expired session login guidance', () => {
  afterEach(async () => { await i18n.changeLanguage('en'); });

  it('shows a localized accessible message and login form after definitive session rejection', async () => {
    apiMock.me.mockResolvedValue(null);
    await i18n.changeLanguage('en');
    const view = render(<MemoryRouter initialEntries={['/login?reason=session-expired']}>
      <AuthProvider><Routes><Route path="/login" element={<Login />} /></Routes></AuthProvider>
    </MemoryRouter>);
    expect(screen.getByRole('alert').textContent).toContain('Your session expired or is no longer valid');
    expect(view.container.querySelector('input[type="email"]')).toBeTruthy();

    await i18n.changeLanguage('ar');
    view.rerender(<MemoryRouter initialEntries={['/login?reason=session-expired']}>
      <AuthProvider><Routes><Route path="/login" element={<Login />} /></Routes></AuthProvider>
    </MemoryRouter>);
    expect(screen.getByRole('alert').textContent).toContain('انتهت صلاحية جلستك');
  });
});
