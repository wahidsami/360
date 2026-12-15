import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationsDrawer } from './NotificationsDrawer';

const apiMock = vi.hoisted(() => ({
  list: vi.fn(), count: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn(),
}));
const taskApiMock = vi.hoisted(() => ({ resolveAssignmentNotification: vi.fn() }));
vi.mock('../services/api', () => ({ api: { notifications: apiMock, tasks: taskApiMock } }));

function CurrentLocation() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}

describe('notification navigation', () => {
  beforeEach(() => {
    apiMock.list.mockResolvedValue([{ id: 'n1', type: 'TASK_ASSIGNED', title: 'Task assigned', body: 'A task needs attention', readAt: null, linkUrl: '/app/projects/p1?tab=tasks', entityId: 'task1', entityType: 'task', createdAt: '2026-01-01T00:00:00Z' }]);
    apiMock.count.mockResolvedValue({ count: 1 });
    apiMock.markRead.mockResolvedValue({});
    taskApiMock.resolveAssignmentNotification.mockResolvedValue({ projectId: 'p1', taskId: 'task1' });
  });

  it('marks an unread notification read and navigates to its safe internal destination', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/app/dashboard']}><CurrentLocation /><NotificationsDrawer open onClose={vi.fn()} /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Open related item: Task assigned' }));
    await waitFor(() => expect(apiMock.markRead).toHaveBeenCalledWith('n1'));
    expect(taskApiMock.resolveAssignmentNotification).toHaveBeenCalledWith('task1');
    expect(screen.getByTestId('location').textContent).toBe('/app/projects/p1?tab=tasks&taskId=task1');
  });

  it('uses the server-authorized current project and task instead of a stale notification URL', async () => {
    taskApiMock.resolveAssignmentNotification.mockResolvedValue({ projectId: 'current-project', taskId: 'current-task' });
    apiMock.list.mockResolvedValue([{ id: 'n1', type: 'TASK_ASSIGNED', title: 'Task assigned', body: '', readAt: null, linkUrl: '/app/projects/old-project?tab=tasks&taskId=old-task', entityId: 'task1', entityType: 'task', createdAt: '2026-01-01T00:00:00Z' }]);
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/app/dashboard']}><CurrentLocation /><NotificationsDrawer open onClose={vi.fn()} /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Open related item: Task assigned' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/app/projects/current-project?tab=tasks&taskId=current-task'));
  });

  it('does not navigate when the assigned task can no longer be resolved', async () => {
    taskApiMock.resolveAssignmentNotification.mockRejectedValue(new Error('Not found'));
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/app/dashboard']}><CurrentLocation /><NotificationsDrawer open onClose={vi.fn()} /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Open related item: Task assigned' }));
    await waitFor(() => expect(taskApiMock.resolveAssignmentNotification).toHaveBeenCalledWith('task1'));
    expect(screen.getByTestId('location').textContent).toBe('/app/dashboard');
  });
});
