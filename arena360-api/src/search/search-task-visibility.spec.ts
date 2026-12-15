import { SearchService } from './search.service';

describe('search task visibility', () => {
  const prisma = {
    project: { findMany: jest.fn().mockResolvedValue([]) },
    task: { findMany: jest.fn().mockResolvedValue([]) },
    client: { findMany: jest.fn().mockResolvedValue([]) },
    finding: { findMany: jest.fn().mockResolvedValue([]) },
  } as any;
  const service = new SearchService(prisma);
  const manager = { id: 'pm1', orgId: 'org1', role: 'PM', projectMemberships: [], clientMemberships: [] } as any;
  const qa = { ...manager, id: 'qa1', role: 'QA', projectMemberships: [{ projectId: 'p1', project: { clientId: 'c1' } }] } as any;
  const finance = { ...manager, id: 'fin1', role: 'FINANCE' } as any;

  beforeEach(() => jest.clearAllMocks());

  it('filters search results to the QA assignee and authorized projects', async () => {
    await service.search(qa, 'audit');
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ assigneeId: 'qa1', project: expect.objectContaining({ orgId: 'org1', OR: expect.any(Array) }) }) }));
  });

  it('does not query or return task results for finance', async () => {
    await service.search(finance, 'audit');
    expect(prisma.task.findMany).not.toHaveBeenCalled();
  });

  it('keeps the full authorized-project task search for PM', async () => {
    await service.search(manager, 'audit');
    expect(prisma.task.findMany.mock.calls[0][0].where).not.toHaveProperty('assigneeId');
    expect(prisma.task.findMany.mock.calls[0][0].where.project).toEqual({ orgId: 'org1', deletedAt: null });
  });
});
