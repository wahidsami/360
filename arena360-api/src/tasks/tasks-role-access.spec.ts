import { ForbiddenException } from '@nestjs/common';
import { TasksService } from './tasks.service';

describe('task service role access', () => {
  const prisma = {
    project: { findFirst: jest.fn(), findUnique: jest.fn() },
    task: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  } as any;
  const service = new TasksService(prisma, {} as any, {} as any, {} as any, {} as any);
  const qa = { id: 'qa1', orgId: 'org1', role: 'QA', projectMemberships: [{ projectId: 'p1', project: { clientId: 'c1' } }], clientMemberships: [] } as any;
  const manager = { ...qa, id: 'pm1', role: 'PM' } as any;
  const finance = { ...qa, id: 'fin1', role: 'FINANCE' } as any;

  beforeEach(() => jest.clearAllMocks());

  it('returns all tasks to an authorized manager and own assignments to QA', async () => {
    prisma.project.findFirst.mockResolvedValue({ id: 'p1' });
    prisma.task.findMany.mockResolvedValue([]);
    await service.findAll('p1', manager);
    expect(prisma.task.findMany.mock.calls[0][0].where).not.toHaveProperty('assigneeId');

    await service.findAll('p1', qa);
    expect(prisma.task.findMany.mock.calls[1][0].where).toMatchObject({ assigneeId: 'qa1', projectId: 'p1', deletedAt: null });
  });

  it('allows assignment-derived project task access while filtering to the current QA identity', async () => {
    prisma.project.findFirst.mockResolvedValue({ id: 'p2' });
    prisma.task.findMany.mockResolvedValue([]);
    const qaWithoutMembership = { ...qa, projectMemberships: [] };
    await service.findAll('p2', qaWithoutMembership);
    expect(prisma.project.findFirst.mock.calls[0][0].where.OR).toContainEqual({ tasks: { some: { assigneeId: 'qa1', deletedAt: null } } });
    expect(prisma.task.findMany.mock.calls[0][0].where).toMatchObject({ assigneeId: 'qa1', projectId: 'p2', deletedAt: null });

    prisma.project.findFirst.mockResolvedValue({ id: 'p2' });
    await service.findAll('p2', { ...qa, id: 'qa2', projectMemberships: [] });
    expect(prisma.task.findMany.mock.calls[1][0].where.assigneeId).toBe('qa2');
  });

  it('loads My Tasks using only the authenticated User ID and live same-organization projects', async () => {
    prisma.task.findMany.mockResolvedValue([]);
    await service.getMyTasks({ ...qa, id: 'qa-a-user-id' });
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        assigneeId: 'qa-a-user-id',
        deletedAt: null,
        project: { orgId: 'org1', deletedAt: null },
      },
    }));
  });

  it('rejects finance task access before querying project or task data', async () => {
    await expect(service.findAll('p1', finance)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.project.findFirst).not.toHaveBeenCalled();
    expect(prisma.task.findMany).not.toHaveBeenCalled();
  });

  it('prevents QA from reassigning an assigned task through the API', async () => {
    prisma.task.findFirst.mockResolvedValue({ id: 't1', assigneeId: 'qa1' });
    await expect(service.update('p1', 't1', qa, { assigneeId: 'other' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.task.update).not.toHaveBeenCalled();
  });

  it('prevents another QA identity from changing the assigned employee’s task status', async () => {
    prisma.task.findFirst.mockResolvedValue({ id: 't1', assigneeId: 'qa1' });
    await expect(service.update('p1', 't1', { ...qa, id: 'qa2' }, { status: 'in_progress' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.task.update).not.toHaveBeenCalled();
  });

  it('rejects task creation by QA even if a custom permission grants MANAGE_TASKS', async () => {
    await expect(service.create('p1', qa, { title: 'Unauthorized' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.project.findFirst).not.toHaveBeenCalled();
  });

  it('resolves notification destinations only for the authenticated current assignee and live same-org project', async () => {
    prisma.task.findFirst.mockResolvedValue({ id: 't1', projectId: 'p2' });
    await expect(service.resolveAssignmentNotification('t1', qa)).resolves.toEqual({ taskId: 't1', projectId: 'p2' });
    expect(prisma.task.findFirst).toHaveBeenCalledWith({
      where: { id: 't1', assigneeId: 'qa1', deletedAt: null, project: { orgId: 'org1', deletedAt: null } },
      select: { id: true, projectId: true },
    });
    prisma.task.findFirst.mockResolvedValue(null);
    await expect(service.resolveAssignmentNotification('t1', qa)).rejects.toThrow('Assigned task is no longer available');
  });

  it('resolves a persisted assignment notification against the same stable QA User ID', async () => {
    prisma.task.findFirst.mockResolvedValue({ id: 'persisted-task', projectId: 'parent-project' });
    await expect(service.resolveAssignmentNotification('persisted-task', { ...qa, id: 'qa-a-user-id' }))
      .resolves.toEqual({ taskId: 'persisted-task', projectId: 'parent-project' });
    expect(prisma.task.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'persisted-task',
        assigneeId: 'qa-a-user-id',
        deletedAt: null,
        project: { orgId: 'org1', deletedAt: null },
      },
      select: { id: true, projectId: true },
    });
  });

  it('keeps manager task notification navigation scoped to projects the manager can access', async () => {
    prisma.task.findFirst.mockResolvedValue({ id: 't1', projectId: 'p1' });
    await expect(service.resolveAssignmentNotification('t1', manager)).resolves.toEqual({ taskId: 't1', projectId: 'p1' });
    expect(prisma.task.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 't1', deletedAt: null,
      project: { orgId: 'org1', deletedAt: null },
    });
    expect(prisma.task.findFirst.mock.calls[0][0].where).not.toHaveProperty('assigneeId');
  });

  it('lets QA update only the status of their assigned task after membership-derived access', async () => {
    prisma.task.findFirst.mockResolvedValue({ id: 't1', assigneeId: 'qa1' });
    prisma.task.update.mockResolvedValue({ id: 't1', status: 'IN_PROGRESS' });
    prisma.project.findUnique.mockResolvedValue(null);
    await service.update('p1', 't1', { ...qa, projectMemberships: [] }, { status: 'in_progress' });
    const projectScope = prisma.task.findFirst.mock.calls[0][0].where.project;
    expect(projectScope).toMatchObject({ orgId: 'org1', deletedAt: null });
    expect(projectScope.OR).toContainEqual({ tasks: { some: { assigneeId: 'qa1', deletedAt: null } } });
    expect(prisma.task.update).toHaveBeenCalled();
  });
});
