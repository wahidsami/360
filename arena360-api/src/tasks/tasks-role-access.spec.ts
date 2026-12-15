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

  it('rejects task creation by QA even if a custom permission grants MANAGE_TASKS', async () => {
    await expect(service.create('p1', qa, { title: 'Unauthorized' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.project.findFirst).not.toHaveBeenCalled();
  });
});
