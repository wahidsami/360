import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ProjectsList } from './Projects';
import i18n from '../services/i18n';

const mocks = vi.hoisted(() => ({
  canManage: false,
  listProjects: vi.fn(),
  listClients: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ can: () => mocks.canManage }) }));
vi.mock('../services/api', () => ({ api: {
  projects: { list: mocks.listProjects, delete: vi.fn() },
  clients: { list: mocks.listClients },
} }));
vi.mock('../contexts/DialogContext', () => ({ useAppDialog: () => ({ confirm: mocks.confirm }) }));

function CurrentRoute() {
  const { pathname } = useLocation();
  return <output data-testid="current-route">{pathname}</output>;
}

function renderProjects() {
  return render(<MemoryRouter initialEntries={['/app/projects']}>
    <CurrentRoute />
    <Routes>
      <Route path="/app/projects" element={<ProjectsList />} />
      <Route path="/app/projects/:projectId" element={<h1>Project details workspace</h1>} />
      <Route path="/app/projects/:projectId/edit" element={<h1>Edit project page</h1>} />
    </Routes>
  </MemoryRouter>);
}

describe('Projects table actions', () => {
  beforeEach(() => {
    mocks.canManage = false;
    mocks.listProjects.mockResolvedValue([{ id: 'project-1', clientId: 'client-1', name: 'Accessible project', status: 'in_progress', health: 'good', progress: 25, deadline: '2027-01-01' }]);
    mocks.listClients.mockResolvedValue([{ id: 'client-1', name: 'Client one' }]);
  });
  afterEach(async () => { await i18n.changeLanguage('en'); });

  it('shows View to users with project access and navigates to ProjectDetails', async () => {
    const user = userEvent.setup();
    renderProjects();
    const viewButton = await screen.findByRole('button', { name: 'View project: Accessible project' });
    expect(viewButton).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit project: Accessible project' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete: Accessible project' })).toBeNull();
    await user.click(viewButton);
    expect(await screen.findByRole('heading', { name: 'Project details workspace' })).toBeTruthy();
    expect(screen.getByTestId('current-route').textContent).toBe('/app/projects/project-1');
  });

  it('keeps Edit and Delete actions permission-gated', async () => {
    mocks.canManage = true;
    renderProjects();
    expect(await screen.findByRole('button', { name: 'View project: Accessible project' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit project: Accessible project' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete: Accessible project' })).toBeTruthy();
  });

  it('localizes the accessible View label in Arabic', async () => {
    await i18n.changeLanguage('ar');
    renderProjects();
    expect(await screen.findByRole('button', { name: 'عرض المشروع: Accessible project' })).toBeTruthy();
  });
});
