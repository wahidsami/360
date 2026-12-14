import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PERMISSIONS_KEY } from '../auth/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { ProjectReportsController } from './project-reports.controller';

describe('ProjectReportsController permissions', () => {
  const controller = new ProjectReportsController({} as any);

  it('requires client report permission for published client listing', () => {
    const permissions = Reflect.getMetadata(PERMISSIONS_KEY, controller.listClientVisibleReports);
    expect(permissions).toEqual(['VIEW_CLIENT_REPORTS']);
  });

  it('requires export permission for AI summary generation', () => {
    const permissions = Reflect.getMetadata(PERMISSIONS_KEY, controller.generateProjectReportAiSummary);
    expect(permissions).toEqual(['GENERATE_PROJECT_REPORT_EXPORTS']);
  });

  it('requires entry edit permission for media upload', () => {
    const permissions = Reflect.getMetadata(PERMISSIONS_KEY, controller.uploadProjectReportEntryMedia);
    expect(permissions).toEqual(['EDIT_PROJECT_REPORT_ENTRIES']);
  });

  it('requires the existing QA report creation and edit permissions for report operations', () => {
    expect(Reflect.getMetadata(PERMISSIONS_KEY, controller.createProjectReport)).toEqual(['CREATE_PROJECT_REPORTS']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, controller.updateProjectReport)).toEqual(['EDIT_PROJECT_REPORTS']);
  });

  it('requires authentication and permission guards for durable evidence streaming', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, ProjectReportsController);
    expect(guards).toEqual([JwtAuthGuard, PermissionsGuard]);
  });
});
