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
    project: { findFirst: jest.fn() },
    clientReportTemplateAssignment: { findMany: jest.fn() },
    projectReport: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    projectReportEntryMedia: { findFirst: jest.fn() },
    projectReportEntry: {
      count: jest.fn(),
    },
  } as any;

  const storage = { getObjectStream: jest.fn() } as any;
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

  it('lists active accessibility tool assignments for the accessible project client for QA', async () => {
    const qaUser = { ...user, role: 'QA' } as any;
    prisma.project.findFirst.mockResolvedValue({ id: 'project-1', clientId: 'client-1', orgId: 'org-1' });
    prisma.clientReportTemplateAssignment.findMany.mockResolvedValue([{ id: 'assignment-1', isActive: true }]);

    const assignments = await service.listAvailableTemplates('project-1', qaUser);

    expect(assignments).toEqual([{ id: 'assignment-1', isActive: true }]);
    expect(prisma.clientReportTemplateAssignment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        orgId: 'org-1', clientId: 'client-1', isActive: true,
        template: { code: 'accessibility-audit', category: 'ACCESSIBILITY' },
      }),
    }));
  });

  it('prevents QA from accessing a report whose assigned task belongs to a different project', async () => {
    const qaUser = { ...user, role: 'QA' } as any;
    prisma.projectReport.findFirst.mockResolvedValue({
      id: 'report-1', projectId: 'project-2', task: { id: 'task-1', projectId: 'project-1' },
      status: 'DRAFT', visibility: 'INTERNAL', orgId: 'org-1',
    });

    await expect((service as any).ensureProjectReportAccess('report-1', qaUser)).rejects.toThrow('Project report not found');
    expect(prisma.projectReport.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ task: { assigneeId: 'user-1', deletedAt: null } }),
      include: expect.objectContaining({ task: { select: { id: true, projectId: true, title: true, assessmentTargetUrl: true } } }),
    }));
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

  it('uses a stable authenticated application URL for evidence in report preview data', async () => {
    jest.spyOn(service as any, 'ensureProjectReportAccess').mockResolvedValue({ id: 'report-1' });
    config.get.mockImplementation((key: string) => key === 'FRONTEND_URL' ? 'https://arena.example' : undefined);
    storage.getSignedUrl = jest.fn().mockResolvedValue('https://storage.example/temporary?expires=3600');
    prisma.projectReport.findFirst.mockResolvedValue({
      id: 'report-1', client: null, project: { id: 'project-1', name: 'Project' }, template: {}, templateVersion: {}, performedBy: {},
      entries: [{ id: 'entry-1', media: [{ id: 'media-1', fileAsset: { storageKey: 'private/key', filename: 'evidence.png' } }] }],
    });
    const preview = await (service as any).buildProjectReportPreviewData('report-1', user);
    expect(preview.entries[0].media[0].evidenceUrl).toBe('https://arena.example/#/app/evidence/media-1');
    expect(preview.entries[0].media[0].fileAsset.filename).toBe('evidence.png');
  });

  it('renders stable evidence links and retains the original evidence filename in report HTML', () => {
    const html = (service as any).renderReportHtml({
      report: { title: 'Report', client: { name: 'Client' }, project: { name: 'Project' }, performedBy: { name: 'Auditor' }, templateVersion: { schemaJson: {} }, createdAt: new Date('2026-01-01'), summaryJson: {} },
      entries: [{ issueTitle: 'Finding', issueDescription: 'Details', serviceName: '', category: '', subcategory: '', pageUrl: '', severity: 'LOW', status: 'OPEN', rowDataJson: {}, media: [{ mediaType: 'IMAGE', evidenceUrl: 'https://arena.example/#/app/evidence/media-1', signedUrl: 'https://storage.example/expired', fileAsset: { filename: 'evidence.png' } }] }],
      locale: 'en', direction: 'ltr',
    });
    expect(html).toContain('https://arena.example/#/app/evidence/media-1');
    expect(html).toContain('evidence.png');
    expect(html).not.toContain('https://storage.example/expired');
  });

  it('includes the linked assessment task and target URL in English and Arabic PDFs', () => {
    const report = { title: 'Audit', task: { title: 'Public website', assessmentTargetUrl: 'https://client.example/ar' }, client: { name: 'Client' }, project: { name: 'Project' }, performedBy: { name: 'Auditor' }, templateVersion: { schemaJson: {} }, createdAt: new Date('2026-01-01'), summaryJson: {} };
    const entries: any[] = [];
    const english = (service as any).renderReportHtml({ report, entries, locale: 'en', direction: 'ltr' });
    const arabic = (service as any).renderReportHtml({ report, entries, locale: 'ar', direction: 'rtl' });
    expect(english).toContain('Assessment task');
    expect(english).toContain('Public website');
    expect(english).toContain('https://client.example/ar');
    expect(arabic).toContain('مهمة التقييم');
    expect(arabic).toContain('رابط موقع التقييم');
    expect(arabic).toContain('https://client.example/ar');
  });

  it('can construct stable evidence links from the supported Coolify URL when FRONTEND_URL is absent', () => {
    config.get.mockImplementation((key: string) => key === 'COOLIFY_URL' ? 'https://coolify.example,https://secondary.example' : undefined);
    expect((service as any).evidenceViewerUrl('media-2')).toBe('https://coolify.example/#/app/evidence/media-2');
  });

  it('checks report visibility and tenant scope before streaming evidence', async () => {
    const stream = { pipe: jest.fn() };
    prisma.projectReportEntryMedia.findFirst.mockResolvedValue({
      entry: { projectReportId: 'report-1' }, mediaType: 'IMAGE',
      fileAsset: { orgId: 'org-1', storageKey: 'private/key', mimeType: 'image/png', filename: 'evidence.png', sizeBytes: 20 },
    });
    storage.getObjectStream.mockReturnValue(stream);
    const accessCheck = jest.spyOn(service as any, 'ensureProjectReportAccess').mockResolvedValue({ id: 'report-1' });
    const asset = await service.getEvidenceAsset('media-1', user);
    expect(prisma.projectReportEntryMedia.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'media-1', fileAsset: expect.objectContaining({ orgId: 'org-1', deletedAt: null }) }) }));
    expect(accessCheck).toHaveBeenCalledWith('report-1', user);
    expect(asset.stream).toBe(stream);
  });

  it('denies client evidence access unless its report is published and client-visible', async () => {
    prisma.projectReportEntryMedia.findFirst.mockResolvedValue({
      entry: { projectReportId: 'report-1' }, mediaType: 'IMAGE',
      fileAsset: { orgId: 'org-1', storageKey: 'private/key', mimeType: 'image/png', filename: 'evidence.png', sizeBytes: 20 },
    });
    prisma.projectReport.findFirst.mockResolvedValue(null);
    const clientUser = { ...user, role: 'CLIENT_MEMBER', clientMemberships: [{ clientId: 'client-1' }] } as any;
    await expect(service.getEvidenceAsset('media-1', clientUser)).rejects.toThrow('Project report not found');
    expect(prisma.projectReport.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ orgId: 'org-1', id: 'report-1', status: 'PUBLISHED', visibility: 'CLIENT' }),
    }));
    expect(storage.getObjectStream).not.toHaveBeenCalled();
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
