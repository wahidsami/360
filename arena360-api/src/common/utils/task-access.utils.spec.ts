import { ForbiddenException } from '@nestjs/common';
import { assertCanManageTasks, assertCanReadTasks, assertCanUpdateTask, taskVisibilityWhere } from './task-access.utils';

describe('task access role policy', () => {
  const manager = { id: 'pm1', role: 'PM' } as any;
  const qa = { id: 'qa1', role: 'QA' } as any;
  const dev = { id: 'dev1', role: 'DEV' } as any;
  const finance = { id: 'fin1', role: 'FINANCE' } as any;
  const otherRoles = ['CLIENT_OWNER', 'CLIENT_MANAGER', 'CLIENT_MEMBER', 'VIEWER'].map((role) => ({ id: `${role.toLowerCase()}-1`, role } as any));

  it.each([manager, qa, dev])('allows task reading for authorized internal task roles', (user) => {
    expect(() => assertCanReadTasks(user)).not.toThrow();
  });

  it('limits QA and DEV task queries to their own assignment', () => {
    expect(taskVisibilityWhere(qa)).toEqual({ assigneeId: 'qa1' });
    expect(taskVisibilityWhere(dev)).toEqual({ assigneeId: 'dev1' });
    expect(taskVisibilityWhere(manager)).toEqual({});
  });

  it('denies task reads and management to finance and clients', () => {
    expect(() => assertCanReadTasks(finance)).toThrow(ForbiddenException);
    expect(() => assertCanManageTasks(qa)).toThrow(ForbiddenException);
    expect(() => assertCanManageTasks(dev)).toThrow(ForbiddenException);
  });

  it.each(otherRoles)('denies task access to %s by default', (user) => {
    expect(() => assertCanReadTasks(user)).toThrow(ForbiddenException);
  });

  it('allows assigned QA/DEV to update status only', () => {
    expect(() => assertCanUpdateTask(qa, { assigneeId: 'qa1' }, { status: 'DONE' })).not.toThrow();
    expect(() => assertCanUpdateTask(dev, { assigneeId: 'dev1' }, { status: 'IN_PROGRESS' })).not.toThrow();
    expect(() => assertCanUpdateTask(qa, { assigneeId: 'other' }, { status: 'DONE' })).toThrow(ForbiddenException);
    expect(() => assertCanUpdateTask(qa, { assigneeId: 'qa1' }, { assigneeId: 'other' })).toThrow(ForbiddenException);
    expect(() => assertCanUpdateTask(qa, { assigneeId: 'qa1' }, { status: 'DONE', title: 'changed' })).toThrow(ForbiddenException);
  });

  it('allows managers to update any task fields', () => {
    expect(() => assertCanUpdateTask(manager, { assigneeId: null }, { status: 'DONE', assigneeId: 'dev1' })).not.toThrow();
  });
});
