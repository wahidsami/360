import { ForbiddenException } from '@nestjs/common';
import { TimeEntriesService } from './time-entries.service';

describe('task time-entry role access', () => {
  const prisma = {
    task: { findFirst: jest.fn() },
    project: { findFirst: jest.fn() },
    timeEntry: { findMany: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
  } as any;
  const service = new TimeEntriesService(prisma);
  const qa = { id: 'qa1', orgId: 'org1', role: 'QA', projectMemberships: [{ projectId: 'p1', project: { clientId: 'c1' } }], clientMemberships: [] } as any;

  beforeEach(() => jest.clearAllMocks());

  it('allows QA to read only own entries for their assigned tasks', async () => {
    prisma.project.findFirst.mockResolvedValue({ id: 'p1' });
    prisma.timeEntry.findMany.mockResolvedValue([]);
    await service.findByProject('p1', qa);
    expect(prisma.timeEntry.findMany.mock.calls[0][0].where).toEqual({ task: { projectId: 'p1', assigneeId: 'qa1' }, userId: 'qa1' });
  });

  it('does not allow QA or DEV to write time entries beyond the status-only task policy', async () => {
    await expect(service.create('p1', qa, { taskId: 't1', minutes: 30, date: '2026-12-15' })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.update('p1', 'entry1', qa, { minutes: 45 })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.delete('p1', 'entry1', qa)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.task.findFirst).not.toHaveBeenCalled();
    expect(prisma.timeEntry.create).not.toHaveBeenCalled();
    expect(prisma.timeEntry.update).not.toHaveBeenCalled();
    expect(prisma.timeEntry.delete).not.toHaveBeenCalled();
  });
});
