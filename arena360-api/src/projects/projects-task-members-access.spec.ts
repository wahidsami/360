import { ForbiddenException } from '@nestjs/common';
import { ProjectsService } from './projects.service';

describe('project team roster task access', () => {
  const prisma = { project: { findFirst: jest.fn() }, projectMember: { findMany: jest.fn() } } as any;
  const service = new ProjectsService(prisma, {} as any);
  const pm = { id: 'pm1', orgId: 'org1', role: 'PM', projectMemberships: [], clientMemberships: [] } as any;
  const qa = { ...pm, id: 'qa1', role: 'QA' } as any;

  beforeEach(() => jest.clearAllMocks());

  it('prevents QA from loading a project roster even through a direct service call', async () => {
    await expect(service.getMembers('p1', qa)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.project.findFirst).not.toHaveBeenCalled();
    expect(prisma.projectMember.findMany).not.toHaveBeenCalled();
  });

  it('returns the email disambiguator only to an authorized project manager', async () => {
    prisma.project.findFirst.mockResolvedValue({ id: 'p1', orgId: 'org1' });
    prisma.projectMember.findMany.mockResolvedValue([]);
    await service.getMembers('p1', pm);
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1', orgId: 'org1', deletedAt: null } }));
    expect(prisma.projectMember.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { projectId: 'p1', user: { orgId: 'org1' } },
      select: expect.objectContaining({ user: { select: { id: true, name: true, email: true, role: true, isActive: true } } }),
    }));
    expect(prisma.projectMember.findMany.mock.calls[0][0].select.user.select.email).toBe(true);
  });
});
