import { BadRequestException } from '@nestjs/common';
import { TasksService } from './tasks.service';

describe('task assignee validation', () => {
  const prisma = { projectMember: { findFirst: jest.fn() } } as any;
  const service = new TasksService(prisma, {} as any, {} as any, {} as any, {} as any);

  beforeEach(() => jest.clearAllMocks());

  it('accepts only an active same-organization project member', async () => {
    prisma.projectMember.findFirst.mockResolvedValue({ userId: 'qa1' });
    await expect((service as any).validateAssignee('project1', 'org1', 'qa1')).resolves.toBe('qa1');
    expect(prisma.projectMember.findFirst).toHaveBeenCalledWith({
      where: { projectId: 'project1', userId: 'qa1', role: { in: ['SUPER_ADMIN', 'OPS', 'PM', 'DEV', 'QA'] }, user: { orgId: 'org1', isActive: true } },
      select: { userId: true },
    });
  });

  it('rejects non-member IDs rather than silently making a task unassigned', async () => {
    prisma.projectMember.findFirst.mockResolvedValue(null);
    await expect((service as any).validateAssignee('project1', 'org1', 'outsider')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows an explicit unassigned value', async () => {
    await expect((service as any).validateAssignee('project1', 'org1', '')).resolves.toBeNull();
    expect(prisma.projectMember.findFirst).not.toHaveBeenCalled();
  });
});
