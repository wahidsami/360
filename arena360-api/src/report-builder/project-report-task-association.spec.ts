import { BadRequestException } from '@nestjs/common';
import { ReportBuilderService } from './report-builder.service';

describe('project report task association', () => {
  const task = { id: 'task-1', title: 'Audit public site' };
  const project = { id: 'project-1', clientId: 'client-1', orgId: 'org-1' };
  const prisma = {
    project: { findFirst: jest.fn() },
    task: { findFirst: jest.fn() },
    clientReportTemplateAssignment: { findFirst: jest.fn() },
    user: { findFirst: jest.fn() },
    projectReport: { create: jest.fn() },
  } as any;
  const service = new ReportBuilderService(prisma, {} as any, {} as any, {} as any, { create: jest.fn().mockResolvedValue(undefined) } as any);
  const qa = { id: 'qa-1', orgId: 'org-1', role: 'QA', projectMemberships: [], clientMemberships: [] } as any;
  const dto = { templateId: 'template-1', templateVersionId: 'version-1', title: 'Initial audit', outputLocale: 'en' } as any;

  beforeEach(() => jest.clearAllMocks());

  it('requires a task for QA-created reports', async () => {
    prisma.project.findFirst.mockResolvedValue(project);
    await expect(service.createProjectReport('project-1', qa, dto)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.task.findFirst).not.toHaveBeenCalled();
  });

  it('rejects a task from another project or organization', async () => {
    prisma.project.findFirst.mockResolvedValue(project);
    prisma.task.findFirst.mockResolvedValue(null);
    await expect(service.createProjectReport('project-1', qa, { ...dto, taskId: 'other-task' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'other-task', projectId: 'project-1', deletedAt: null, project: { orgId: 'org-1' }, assigneeId: 'qa-1' },
    }));
  });

  it('persists a valid task link on the report', async () => {
    prisma.project.findFirst.mockResolvedValue(project);
    prisma.task.findFirst.mockResolvedValue(task);
    prisma.clientReportTemplateAssignment.findFirst.mockResolvedValue({ templateVersion: { schemaJson: {} } });
    prisma.user.findFirst.mockResolvedValue({ id: 'qa-1' });
    prisma.projectReport.create.mockImplementation(async ({ data }: any) => ({ id: 'report-1', ...data, template: { name: 'Accessibility Audit' } }));

    const report = await service.createProjectReport('project-1', qa, { ...dto, taskId: 'task-1' });

    expect(prisma.projectReport.create.mock.calls[0][0].data).toEqual(expect.objectContaining({ taskId: 'task-1', projectId: 'project-1' }));
    expect(report.taskId).toBe('task-1');
  });
});
