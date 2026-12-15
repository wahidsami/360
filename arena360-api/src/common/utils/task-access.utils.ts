import { ForbiddenException } from '@nestjs/common';
import { GlobalRole } from '@prisma/client';

export type TaskAccessUser = { id: string; role: GlobalRole | string };

export const TASK_MANAGER_ROLES: GlobalRole[] = [
  GlobalRole.SUPER_ADMIN,
  GlobalRole.OPS,
  GlobalRole.PM,
];

export const TASK_ASSIGNEE_ROLES: GlobalRole[] = [GlobalRole.QA, GlobalRole.DEV];

export const TASK_READER_ROLES: GlobalRole[] = [...TASK_MANAGER_ROLES, ...TASK_ASSIGNEE_ROLES];

export function isTaskManager(user: TaskAccessUser): boolean {
  return TASK_MANAGER_ROLES.includes(user.role as GlobalRole);
}

export function isTaskAssignee(user: TaskAccessUser): boolean {
  return TASK_ASSIGNEE_ROLES.includes(user.role as GlobalRole);
}

export function assertCanReadTasks(user: TaskAccessUser): void {
  if (!TASK_READER_ROLES.includes(user.role as GlobalRole)) {
    throw new ForbiddenException('Task access is not permitted for this role');
  }
}

export function assertCanManageTasks(user: TaskAccessUser): void {
  if (!isTaskManager(user)) {
    throw new ForbiddenException('Task management is restricted to project managers');
  }
}

export function taskVisibilityWhere(user: TaskAccessUser): Record<string, unknown> {
  assertCanReadTasks(user);
  return isTaskManager(user) ? {} : { assigneeId: user.id };
}

export function assertCanUpdateTask(
  user: TaskAccessUser,
  task: { assigneeId: string | null },
  update: Record<string, unknown>,
): void {
  if (isTaskManager(user)) return;
  if (!isTaskAssignee(user) || task.assigneeId !== user.id) {
    throw new ForbiddenException('Only an assigned QA or developer may update this task');
  }
  const fields = Object.keys(update).filter((key) => update[key] !== undefined);
  if (fields.some((key) => key !== 'status') || !fields.includes('status')) {
    throw new ForbiddenException('QA and developers may update task status only');
  }
}
