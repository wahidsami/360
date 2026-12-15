import { NotFoundException } from '@nestjs/common';
import { ProjectsService } from './projects.service';

describe('project creation tenant boundary', () => {
  const prisma = {
    client: { findFirst: jest.fn() },
    project: { create: jest.fn() },
  } as any;
  const service = new ProjectsService(prisma, {} as any);
  const user = { id: 'admin-org-a', orgId: 'org-a', role: 'SUPER_ADMIN' } as any;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(service as any, 'resolveWorkspaceConfigDraft').mockResolvedValue(undefined);
  });

  it('rejects a client outside the authenticated organization before creating a project', async () => {
    prisma.client.findFirst.mockResolvedValue(null);

    await expect(service.create(user, { clientId: 'client-org-b', name: 'Blocked project' }))
      .rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.client.findFirst).toHaveBeenCalledWith({
      where: { id: 'client-org-b', orgId: 'org-a', deletedAt: null },
      select: { id: true },
    });
    expect(prisma.project.create).not.toHaveBeenCalled();
  });

  it('continues normal creation for a non-deleted same-organization client', async () => {
    prisma.client.findFirst.mockResolvedValue({ id: 'client-org-a' });
    prisma.project.create.mockResolvedValue({ id: 'project-org-a' });

    await expect(service.create(user, { clientId: 'client-org-a', name: 'Allowed project' }))
      .resolves.toEqual({ id: 'project-org-a' });
    expect(prisma.project.create).toHaveBeenCalledTimes(1);
  });
});
