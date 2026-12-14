import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TasksTab } from './TasksTab';
import i18n from '../../services/i18n';

vi.mock('../PermissionGate', () => ({ PermissionGate: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../contexts/DialogContext', () => ({ useAppDialog: () => ({ confirm: vi.fn() }) }));

const tasks = [
  { id: 'qa-task', title: 'Audit site', status: 'todo', priority: 'medium', assigneeId: 'qa-user' },
  { id: 'other-task', title: 'Review content', status: 'todo', priority: 'medium', assigneeId: 'other-user' },
] as any;

function renderTasks(defaultFilter: 'all' | 'my-tasks', assessmentTargetUrl?: string) {
  const props = {
    projectId: 'project-1', tasks, milestones: [], members: [], onUpsert: vi.fn(), onDelete: vi.fn(),
    onMove: vi.fn(), onJoin: vi.fn(), currentUserId: 'qa-user', defaultFilter,
    canManageTasks: false, canJoinTeam: false, assessmentTargetUrl,
  };
  return { ...render(<TasksTab {...props} />), props };
}

describe('QA task assignment workspace', () => {
  afterEach(async () => { await i18n.changeLanguage('en'); });

  it('shows only tasks assigned to the authenticated QA user when the QA default arrives after mount', async () => {
    const view = renderTasks('all');
    expect(screen.getByText('Audit site')).toBeTruthy();
    expect(screen.getByText('Review content')).toBeTruthy();

    view.rerender(<TasksTab {...view.props} defaultFilter="my-tasks" />);
    await waitFor(() => {
      expect(screen.getByText('Audit site')).toBeTruthy();
      expect(screen.queryByText('Review content')).toBeNull();
    });
  });

  it('shows the client website as a safe manual assessment target', () => {
    renderTasks('my-tasks', 'https://client.example');
    const target = screen.getByRole('link', { name: 'Assessment target: https://client.example/' });
    expect(target.getAttribute('href')).toBe('https://client.example/');
    expect(target.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('localizes the assessment target label in Arabic', async () => {
    await i18n.changeLanguage('ar');
    renderTasks('my-tasks', 'https://client.example');
    expect(screen.getByRole('link', { name: 'رابط موقع التقييم: https://client.example/' })).toBeTruthy();
  });

  it('does not render unsafe target URLs', () => {
    renderTasks('my-tasks', 'javascript:alert(1)');
    expect(screen.queryByRole('link', { name: /Assessment target/ })).toBeNull();
  });

  it('keeps the task editor open and announces a save failure', async () => {
    const onUpsert = vi.fn().mockRejectedValue(new Error('offline'));
    render(<TasksTab projectId="project-1" tasks={[]} milestones={[]} members={[]} onUpsert={onUpsert} onDelete={vi.fn()} onMove={vi.fn()} onJoin={vi.fn()} currentUserId="qa-user" canManageTasks canJoinTeam={false} />);
    fireEvent.click(screen.getByRole('button', { name: /create task/i }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'New audit' } });
    const saveButtons = screen.getAllByRole('button', { name: /create task/i });
    fireEvent.click(saveButtons[saveButtons.length - 1]);
    expect((await screen.findByRole('alert')).textContent).toContain('The task could not be saved');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('focuses and reveals a task requested by a task-aware notification', async () => {
    render(<TasksTab projectId="project-1" tasks={tasks} milestones={[]} members={[]} onUpsert={vi.fn().mockResolvedValue(undefined)} onDelete={vi.fn()} onMove={vi.fn()} onJoin={vi.fn()} currentUserId="qa-user" defaultFilter="my-tasks" canManageTasks={false} canJoinTeam={false} focusTaskId="other-task" />);
    await waitFor(() => expect(document.activeElement?.id).toBe('project-task-other-task'));
    expect(screen.getByText('Review content')).toBeTruthy();
  });
});
