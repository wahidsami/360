import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Layout } from './Layout';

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
  });
});
