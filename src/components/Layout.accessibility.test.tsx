import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Layout } from './Layout';
import i18n from '../services/i18n';
import { syncDocumentLocale } from '../services/documentLocale';

const authMock = vi.hoisted(() => ({
  user: { id: 'user-1', name: 'Test user', role: 'PM', avatar: null },
  logout: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    ...authMock,
  }),
}));

vi.mock('../services/api', () => ({
  api: {
    me: { getDashboardPreferences: vi.fn().mockResolvedValue({ widgets: [] }), updateDashboardPreferences: vi.fn().mockResolvedValue({ widgets: [] }) },
    org: { get: vi.fn().mockResolvedValue({}) },
    notifications: { count: vi.fn().mockResolvedValue({ count: 0 }), list: vi.fn().mockResolvedValue([]) },
    search: vi.fn().mockResolvedValue([]),
    getChangelog: vi.fn().mockResolvedValue([]),
  },
}));

describe('application navigation accessibility', () => {
  beforeEach(() => localStorage.clear());

  it('provides a skip link, announces the current route, and moves focus to the new heading', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <Routes>
          <Route path="/app" element={<Layout />}>
            <Route path="dashboard" element={<h1>Dashboard</h1>} />
            <Route path="projects" element={<h1>Projects</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const dashboardHeading = screen.getByRole('heading', { level: 1, name: 'Dashboard' });
    await waitFor(() => expect(document.activeElement).toBe(dashboardHeading));
    expect(screen.getByRole('link', { name: 'Skip to main content' })).not.toBeNull();
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page');

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    await user.click(skipLink);
    expect(document.activeElement).toBe(screen.getByRole('main', { name: 'Main content' }));

    await user.click(screen.getByRole('link', { name: 'Projects' }));
    const projectsHeading = await screen.findByRole('heading', { level: 1, name: 'Projects' });
    await waitFor(() => expect(document.activeElement).toBe(projectsHeading));
    expect(screen.getByRole('link', { name: 'Projects' }).getAttribute('aria-current')).toBe('page');
    await user.click(screen.getByRole('button', { name: 'Explore page structure' }));
    expect(await screen.findByRole('dialog', { name: 'Explore this page' })).not.toBeNull();
    expect(screen.getByText('Heading: Projects')).not.toBeNull();
  });

  it.each([
    { path: '/app/dashboard', heading: 'Dashboard', navigation: 'Dashboard' },
    { path: '/app/clients', heading: 'Clients', navigation: 'Clients' },
    { path: '/app/projects/project-1/reports', heading: 'Project report', navigation: 'Projects' },
    { path: '/app/reports', heading: 'Reports', navigation: 'Reports' },
  ])('returns keyboard focus from $heading to navigation when the sidebar is expanded', async ({ path, heading, navigation }) => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/app" element={<Layout />}>
            <Route path="dashboard" element={<h1>Dashboard</h1>} />
            <Route path="clients" element={<h1>Clients</h1>} />
            <Route path="projects/:projectId/reports" element={<h1>Project report</h1>} />
            <Route path="reports" element={<h1>Reports</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const pageHeading = await screen.findByRole('heading', { level: 1, name: heading });
    await waitFor(() => expect(document.activeElement).toBe(pageHeading));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Return to main navigation' }));
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: navigation }));
  });

  it('returns focus into the mobile navigation drawer from page content', async () => {
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    const user = userEvent.setup();
    try {
      render(
        <MemoryRouter initialEntries={['/app/projects/project-1/reports']}>
          <Routes>
            <Route path="/app" element={<Layout />}>
              <Route path="projects/:projectId/reports" element={<h1>Project report</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );

      const pageHeading = await screen.findByRole('heading', { level: 1, name: 'Project report' });
      await waitFor(() => expect(document.activeElement).toBe(pageHeading));
      await user.tab({ shift: true });
      await user.keyboard('{Enter}');
      expect(await screen.findByRole('dialog', { name: 'Workspace sidebar' })).not.toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Projects' })));
    } finally {
      matchMediaSpy.mockRestore();
    }
  });

  it('announces sidebar expand and collapse state and supports keyboard activation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <Routes>
          <Route path="/app" element={<Layout />}>
            <Route path="dashboard" element={<h1>Dashboard</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const collapseButton = screen.getByRole('button', { name: 'Collapse sidebar' });
    await user.click(collapseButton);
    const expandButton = screen.getByRole('button', { name: 'Expand sidebar' });
    expect(expandButton.getAttribute('aria-expanded')).toBe('false');
    expandButton.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Collapse sidebar' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('returns focus to a collapsed sidebar link', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <Routes>
          <Route path="/app" element={<Layout />}>
            <Route path="dashboard" element={<h1>Dashboard</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const collapseButton = screen.getByRole('button', { name: 'Collapse sidebar' });
    collapseButton.focus();
    await user.keyboard('{Enter}');
    const pageHeading = screen.getByRole('heading', { level: 1, name: 'Dashboard' });
    await waitFor(() => expect(document.activeElement).toBe(pageHeading));
    await user.tab({ shift: true });
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Dashboard' }));
  });

  it('keeps the return-to-navigation action keyboard accessible in Arabic RTL', async () => {
    await i18n.changeLanguage('ar');
    syncDocumentLocale(i18n.language);
    const user = userEvent.setup();
    try {
      render(
        <MemoryRouter initialEntries={['/app/projects/project-1/reports']}>
          <Routes>
            <Route path="/app" element={<Layout />}>
              <Route path="projects/:projectId/reports" element={<h1>تقرير المشروع</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );

      const pageHeading = await screen.findByRole('heading', { level: 1, name: 'تقرير المشروع' });
      await waitFor(() => expect(document.activeElement).toBe(pageHeading));
      await user.tab({ shift: true });
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'العودة إلى قائمة التنقل الرئيسية' }));
      await user.keyboard('{Enter}');
      expect(document.activeElement).toBe(screen.getByRole('link', { name: 'المشاريع' }));
      expect(document.documentElement.dir).toBe('rtl');
    } finally {
      await i18n.changeLanguage('en');
      syncDocumentLocale('en');
    }
  });
});
