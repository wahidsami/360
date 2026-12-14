import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Layout } from './Layout';
import i18n from '../services/i18n';
import { syncDocumentLocale } from '../services/documentLocale';

const authMock = vi.hoisted(() => ({
  user: { id: 'user-1', name: 'Test admin', role: 'SUPER_ADMIN', avatar: null },
  logout: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ ...authMock }) }));
vi.mock('../services/api', () => ({
  api: {
    me: { getDashboardPreferences: vi.fn().mockResolvedValue({}) },
    org: { get: vi.fn().mockResolvedValue({}) },
    notifications: { count: vi.fn().mockResolvedValue({ count: 0 }), list: vi.fn().mockResolvedValue([]) },
    search: vi.fn().mockResolvedValue([]),
    getChangelog: vi.fn().mockResolvedValue([]),
  },
}));

function CurrentPath() {
  const { pathname } = useLocation();
  return <output data-testid="current-path">{pathname}</output>;
}

function renderAdminPage() {
  return render(
    <MemoryRouter initialEntries={['/app/admin/users']}>
      <CurrentPath />
      <Routes>
        <Route path="/app" element={<Layout />}>
          <Route path="admin/users" element={<h1>User management</h1>} />
          <Route path="admin/report-templates" element={<h1>Accessibility Tool management</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('Accessibility Tool sidebar navigation', () => {
  beforeEach(() => {
    authMock.user = { id: 'user-1', name: 'Test admin', role: 'SUPER_ADMIN', avatar: null };
    localStorage.clear();
  });

  afterEach(async () => {
    await i18n.changeLanguage('en');
    syncDocumentLocale('en');
  });

  it('shows the item only to SUPER_ADMIN and navigates with the correct active state', async () => {
    const user = userEvent.setup();
    renderAdminPage();
    const link = screen.getByRole('link', { name: 'Accessibility Tool' });
    expect(link.getAttribute('href')).toBe('/app/admin/report-templates');

    await user.click(link);
    expect(await screen.findByRole('heading', { name: 'Accessibility Tool management' })).toBeTruthy();
    expect(screen.getByTestId('current-path').textContent).toBe('/app/admin/report-templates');
    expect(screen.getByRole('link', { name: 'Accessibility Tool' }).getAttribute('aria-current')).toBe('page');
  });

  it('hides the item from all non-SUPER_ADMIN roles', () => {
    authMock.user = { id: 'user-2', name: 'Project manager', role: 'PM', avatar: null };
    renderAdminPage();
    expect(screen.queryByRole('link', { name: 'Accessibility Tool' })).toBeNull();
  });

  it('uses the Arabic label in RTL mode', async () => {
    await i18n.changeLanguage('ar');
    syncDocumentLocale('ar');
    renderAdminPage();
    expect(screen.getByRole('link', { name: 'أداة إمكانية الوصول' })).toBeTruthy();
    expect(document.documentElement.dir).toBe('rtl');
  });
});
