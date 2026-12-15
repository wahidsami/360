import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TasksTab } from './TasksTab';
import i18n from '../../services/i18n';
import toast from 'react-hot-toast';

vi.mock('../PermissionGate', () => ({ PermissionGate: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../contexts/DialogContext', () => ({ useAppDialog: () => ({ confirm: vi.fn() }) }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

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

    view.rerender(<TasksTab {...view.props} defaultFilter="my-tasks" canUpdateOwnTasks />);
    await waitFor(() => {
      expect(screen.getByText('Audit site')).toBeTruthy();
      expect(screen.queryByText('Review content')).toBeNull();
    });
  });

  it('never exposes the all tasks filter to QA and provides a status control', async () => {
    render(<TasksTab projectId="project-1" tasks={[{ ...tasks[0], assigneeId: 'qa-user' }, tasks[1]]} milestones={[]} members={[]} onUpsert={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onJoin={vi.fn()} currentUserId="qa-user" canUpdateOwnTasks defaultFilter="my-tasks" />);
    expect(screen.queryByRole('button', { name: 'All Tasks' })).toBeNull();
    expect(screen.queryByText('Review content')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Update status for Audit site' })).toBeTruthy();
  });

  it('distinguishes unresolved assigned users from unassigned tasks for managers', () => {
    render(<TasksTab projectId="project-1" tasks={[{ ...tasks[0], assigneeId: 'missing-user' }, { ...tasks[1], id: 'unassigned', assigneeId: null }]} milestones={[]} members={[]} onUpsert={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onJoin={vi.fn()} currentUserId="pm-user" canManageTasks defaultFilter="all" />);
    expect(screen.getByText('Assigned user unavailable')).toBeTruthy();
    expect(screen.getByText('Unassigned')).toBeTruthy();
  });

  it('announces Arabic status controls and assignment lookup failures', async () => {
    await i18n.changeLanguage('ar');
    render(<TasksTab projectId="project-1" tasks={[tasks[0]]} milestones={[]} members={[]} onUpsert={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onJoin={vi.fn()} currentUserId="pm-user" canManageTasks defaultFilter="all" membersError />);
    expect(screen.getByRole('alert').textContent).toContain('تعذر تحميل أعضاء المشروع');
  });

  it('shows the client website as a safe manual assessment target', () => {
    renderTasks('my-tasks', 'https://client.example');
    const target = screen.getByRole('link', { name: 'Assessment target: https://client.example/' });
    expect(target.getAttribute('href')).toBe('https://client.example/');
    expect(target.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('disambiguates duplicate assignee names with manager-only email labels while submitting User IDs', async () => {
    const members = [
      { id: 'member-a', projectId: 'project-1', userId: 'qa-a-user-id', name: 'Scanner', email: 'qa-a@example.test', role: 'QA', isActive: true },
      { id: 'member-b', projectId: 'project-1', userId: 'qa-b-user-id', name: 'Scanner', email: 'qa-b@example.test', role: 'QA', isActive: true },
    ] as any;
    render(<TasksTab projectId="project-1" tasks={[]} milestones={[]} members={members} onUpsert={vi.fn()} onDelete={vi.fn()} onMove={vi.fn()} onJoin={vi.fn()} currentUserId="pm-1" canManageTasks defaultFilter="all" />);
    fireEvent.click(screen.getByRole('button', { name: /Create task/i }));
    const assigneeSelect = await screen.findByRole('combobox', { name: 'Assignee' });
    expect(screen.getByRole('option', { name: 'Scanner · qa-a@example.test' }).getAttribute('value')).toBe('qa-a-user-id');
    expect(screen.getByRole('option', { name: 'Scanner · qa-b@example.test' }).getAttribute('value')).toBe('qa-b-user-id');
    expect(assigneeSelect).toBeTruthy();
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
    render(<TasksTab projectId="project-1" tasks={tasks} milestones={[]} members={[]} onUpsert={vi.fn().mockResolvedValue(undefined)} onDelete={vi.fn()} onMove={vi.fn()} onJoin={vi.fn()} currentUserId="qa-user" defaultFilter="my-tasks" canManageTasks={false} canUpdateOwnTasks canJoinTeam={false} focusTaskId="qa-task" />);
    await waitFor(() => expect(document.activeElement?.id).toBe('project-task-qa-task'));
    expect(screen.getByText('Audit site')).toBeTruthy();
  });

  it('reports a refresh failure separately after a successful task save', async () => {
    const onUpsert = vi.fn().mockResolvedValue({ refreshFailed: true });
    render(<TasksTab projectId="project-1" tasks={[]} milestones={[]} members={[]} onUpsert={onUpsert} onDelete={vi.fn()} onMove={vi.fn()} onJoin={vi.fn()} currentUserId="pm-user" canManageTasks />);
    fireEvent.click(screen.getByRole('button', { name: /create task/i }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'New task' } });
    const buttons = screen.getAllByRole('button', { name: /create task/i });
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(onUpsert).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Task saved, but the list could not refresh. Retry to load the latest tasks.');
  });
});
