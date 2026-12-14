import { ReportBuilderService } from './report-builder.service';

describe('client accessibility assignment idempotency', () => {
  it('reuses the exact organization/client/tool/version row under a database transaction lock', async () => {
    const existing = { id: 'assignment-1', template: { name: 'Accessibility Audit' }, templateVersion: { versionNumber: 1 } };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      clientReportTemplateAssignment: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(existing),
        create: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue(existing),
      },
    } as any;
    const prisma = {
      client: { findFirst: jest.fn().mockResolvedValue({ id: 'client-1' }) },
      reportBuilderTemplate: { findFirst: jest.fn().mockResolvedValue({ id: 'template-1' }) },
      reportBuilderTemplateVersion: { findFirst: jest.fn().mockResolvedValue({ id: 'version-1', isPublished: true }) },
      $transaction: jest.fn((callback: (transaction: any) => unknown) => callback(tx)),
    } as any;
    const service = new ReportBuilderService(prisma, {} as any, {} as any, {} as any, { create: jest.fn().mockResolvedValue(undefined) } as any);
    const user = { id: 'admin-1', orgId: 'org-1', role: 'SUPER_ADMIN' } as any;
    const dto = { templateId: 'template-1', templateVersionId: 'version-1', isDefault: true } as any;

    await service.createClientAssignment('org-1', 'client-1', user, dto);
    await service.createClientAssignment('org-1', 'client-1', user, dto);

    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.clientReportTemplateAssignment.create).toHaveBeenCalledTimes(1);
    expect(tx.clientReportTemplateAssignment.update).toHaveBeenCalledTimes(1);
  });
});
