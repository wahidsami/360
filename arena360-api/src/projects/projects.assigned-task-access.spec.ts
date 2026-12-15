import { ProjectsService } from './projects.service';

describe('assigned-task project shell access', () => {
  const prisma = { project: { findMany: jest.fn(), findFirst: jest.fn() } } as any;
  const service = new ProjectsService(prisma, {} as any);
  const qa = { id: 'qa-1', orgId: 'org-1', role: 'QA', projectMemberships: [], clientMemberships: [] } as any;

  beforeEach(() => jest.clearAllMocks());

  it('lists only same-organization projects linked to the user’s nondeleted assignments as minimal summaries', async () => {
    prisma.project.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'p-1', name: 'Assigned project' }]);
    await service.findAll(qa, {});
    const assignedQuery = prisma.project.findMany.mock.calls[1][0];
    expect(assignedQuery.where).toMatchObject({ orgId: 'org-1', deletedAt: null, tasks: { some: { assigneeId: 'qa-1', deletedAt: null } } });
    expect(assignedQuery.select).toHaveProperty('id', true);
    expect(assignedQuery.select).not.toHaveProperty('members');
  });

  it('returns a task-limited project shell only when the current user has a nondeleted task assignment', async () => {
    prisma.project.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'p-1', name: 'Assigned project' });
    const result = await service.findOne('p-1', qa);
    expect(prisma.project.findFirst.mock.calls[1][0].where).toMatchObject({
      id: 'p-1', orgId: 'org-1', deletedAt: null,
      tasks: { some: { assigneeId: 'qa-1', deletedAt: null } },
    });
    expect(result.taskLimitedAccess).toBe(true);
    expect(prisma.project.findFirst.mock.calls[1][0].select).not.toHaveProperty('members');
  });

  it('does not expose a task-derived project to a different QA identity', async () => {
    prisma.project.findFirst.mockResolvedValue(null);
    const qaB = { ...qa, id: 'qa-2' };
    await expect(service.findOne('p-1', qaB)).rejects.toThrow('Project not found');
    expect(prisma.project.findFirst.mock.calls[1][0].where.tasks.some.assigneeId).toBe('qa-2');
  });
});
