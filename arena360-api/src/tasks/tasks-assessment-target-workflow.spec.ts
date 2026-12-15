import { TasksService } from './tasks.service';

describe('assessment target normalization in task workflows', () => {
  const prisma = {
    project: { findFirst: jest.fn(), findUnique: jest.fn() },
    projectMember: { findFirst: jest.fn() },
    task: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  } as any;
  const automation = { evaluateRules: jest.fn().mockResolvedValue(undefined) };
  const notification = { create: jest.fn().mockResolvedValue(undefined) };
  const service = new TasksService(prisma, notification as any, automation as any, { create: jest.fn() } as any, { startOrUpdateTracker: jest.fn().mockResolvedValue(undefined) } as any);
  const manager = { id: 'pm1', orgId: 'org1', role: 'PM', projectMemberships: [], clientMemberships: [] } as any;

  beforeEach(() => jest.clearAllMocks());

  it('normalizes bare domains before task creation persistence', async () => {
    prisma.project.findFirst.mockResolvedValue({ id: 'p1', orgId: 'org1', clientId: 'c1' });
    prisma.task.create.mockResolvedValue({ id: 't1', assigneeId: null, title: 'Audit' });
    await service.create('p1', manager, { title: 'Audit', assessmentTargetUrl: ' www.anything.com ' });
    expect(prisma.task.create.mock.calls[0][0].data.assessmentTargetUrl).toBe('https://www.anything.com');
  });

  it('creates assignment notifications from the persisted task and its parent project IDs', async () => {
    prisma.project.findFirst.mockResolvedValue({ id: 'parent-project', orgId: 'org1', clientId: 'c1' });
    prisma.projectMember.findFirst.mockResolvedValue({ userId: 'qa-a' });
    prisma.task.create.mockResolvedValue({ id: 'persisted-task', assigneeId: 'qa-a', title: 'Audit' });
    await service.create('parent-project', manager, { title: 'Audit', assigneeId: 'qa-a' });
    expect(notification.create).toHaveBeenCalledWith(expect.objectContaining({
      userId: 'qa-a', entityId: 'persisted-task', entityType: 'task',
      linkUrl: '/app/projects/parent-project?tab=tasks&taskId=persisted-task',
    }));
  });

  it('normalizes bare domains before task edit persistence and preserves explicit schemes', async () => {
    prisma.task.findFirst.mockResolvedValue({ id: 't1', assigneeId: null, status: 'TODO' });
    prisma.task.update.mockResolvedValue({ id: 't1', title: 'Audit', status: 'TODO', assignee: null });
    prisma.project.findUnique.mockResolvedValue(null);
    await service.update('p1', 't1', manager, { assessmentTargetUrl: 'anything.com' });
    expect(prisma.task.update.mock.calls[0][0].data.assessmentTargetUrl).toBe('https://anything.com');

    prisma.task.findFirst.mockResolvedValue({ id: 't1', assigneeId: null, status: 'TODO' });
    await service.update('p1', 't1', manager, { assessmentTargetUrl: 'http://anything.com/path' });
    expect(prisma.task.update.mock.calls[1][0].data.assessmentTargetUrl).toBe('http://anything.com/path');
  });
});
