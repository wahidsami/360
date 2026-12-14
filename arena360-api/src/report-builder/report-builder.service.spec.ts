import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { ReportBuilderService } from './report-builder.service';

describe('ReportBuilderService', () => {
  const user = {
    id: 'user-1',
    orgId: 'org-1',
    role: 'PM',
    clientMemberships: [],
    projectMemberships: [],
  } as any;

  const prisma = {
    projectReport: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    projectReportEntry: {
      count: jest.fn(),
    },
  } as any;

  const storage = {} as any;
  const config = {
    get: jest.fn(),
  } as any;
  const aiService = {
    generateProjectReportNarratives: jest.fn(),
  } as any;
  const activity = {
    create: jest.fn().mockResolvedValue(undefined),
  } as any;

  let service: ReportBuilderService;

  beforeEach(() => {
    jest.clearAllMocks();
    config.get.mockImplementation((_key: string) => undefined);
    service = new ReportBuilderService(prisma, storage, config, aiService, activity);
  });

  it('lists only published client-visible reports for client users', async () => {
    prisma.projectReport.findMany.mockResolvedValue([]);

    await service.listClientVisibleReports(user);

    expect(prisma.projectReport.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          orgId: 'org-1',
          visibility: 'CLIENT',
          status: 'PUBLISHED',
        }),
      }),
    );
  });

  it('rejects AI summary generation when the report has no entries', async () => {
    jest.spyOn(service as any, 'ensureProjectReportAccess').mockResolvedValue({ id: 'report-1', projectId: 'project-1' });
    prisma.projectReportEntry.count.mockResolvedValue(0);

    await expect(service.generateProjectReportAiSummary('report-1', user)).rejects.toBeInstanceOf(BadRequestException);
    expect(aiService.generateProjectReportNarratives).not.toHaveBeenCalled();
  });

  it('persists dedicated user notes without using the report description field', async () => {
    jest.spyOn(service as any, 'ensureProjectReportAccess').mockResolvedValue({ id: 'report-1', projectId: 'project-1', status: 'DRAFT', visibility: 'INTERNAL' });
    prisma.projectReport.update.mockResolvedValue({ id: 'report-1', projectId: 'project-1', visibility: 'INTERNAL', userNotes: 'Context from the user' });

    await service.updateProjectReport('report-1', user, { userNotes: '  Context from the user  ' });

    expect(prisma.projectReport.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'report-1' },
      data: expect.objectContaining({ userNotes: 'Context from the user' }),
    }));
    expect(prisma.projectReport.update.mock.calls[0][0].data).not.toHaveProperty('description');
  });

  it('includes non-empty dedicated user notes in generated report HTML and keeps empty notes optional', () => {
    const render = (userNotes: string | null) => (service as any).renderReportHtml({
      report: {
        title: 'Test report', description: 'Description field', userNotes,
        client: { name: 'Client' }, project: { name: 'Project' }, performedBy: { name: 'Auditor' },
        templateVersion: { schemaJson: {} }, createdAt: new Date('2026-01-01T00:00:00Z'), summaryJson: {},
      },
      entries: [], locale: 'en', direction: 'ltr',
    });
    const withNotes = render('Distinct report notes');
    expect(withNotes).toContain('User Notes');
    expect(withNotes).toContain('Distinct report notes');
    expect(render(null)).not.toContain('class="card" aria-label="User Notes"');
  });

  it('fails export with a deployment-safe error when the configured browser path is missing', async () => {
    config.get.mockImplementation((key: string) => {
      if (key === 'PUPPETEER_EXECUTABLE_PATH') return 'Z:/missing/chrome.exe';
      return undefined;
    });
    jest.spyOn(service as any, 'buildProjectReportPreviewData').mockResolvedValue({
      report: { title: 'Demo', projectId: 'project-1', visibility: 'CLIENT' },
      entries: [],
    });
    jest.spyOn(service as any, 'renderProjectReportHtml').mockResolvedValue('<html></html>');

    await expect(service.exportProjectReportPdf('report-1', user)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
