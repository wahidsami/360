import { Injectable, NotFoundException, ConflictException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ScopeUtils, UserWithRoles } from '../common/utils/scope.utils';
import { assertCanManageTasks, assertCanReadTasks, assertCanUpdateTask, isTaskManager, taskVisibilityWhere } from '../common/utils/task-access.utils';
import { NotificationsService } from '../notifications/notifications.service';
import { AutomationService } from '../automation/automation.service';
import { AutomationTriggerEntity, AutomationTriggerEvent } from '@prisma/client';
import { ActivityService } from '../activity/activity.service';
import { SlaService } from '../sla/sla.service';
import { normalizeAssessmentTargetUrl } from './assessment-target-url';

@Injectable()
export class TasksService {
    private readonly logger = new Logger(TasksService.name);

    constructor(
        private prisma: PrismaService,
        private notifications: NotificationsService,
        private automation: AutomationService,
        private activity: ActivityService,
        private sla: SlaService,
    ) { }

    private async validateAssignee(projectId: string, orgId: string, assigneeId: unknown) {
        if (assigneeId == null || assigneeId === '') return null;
        if (typeof assigneeId !== 'string') throw new BadRequestException('Invalid task assignee');
        const membership = await this.prisma.projectMember.findFirst({
            where: {
                projectId,
                userId: assigneeId,
                role: { in: ['SUPER_ADMIN', 'OPS', 'PM', 'DEV', 'QA'] },
                user: { orgId, isActive: true },
            },
            select: { userId: true },
        });
        if (!membership) throw new BadRequestException('Task assignee must be an active member of this project organization');
        return assigneeId;
    }

    private async notifyTaskAssignee(orgId: string, assigneeId: string, projectId: string, taskId: string, title: string) {
        try {
            await this.notifications.create({
                orgId,
                userId: assigneeId,
                type: 'TASK_ASSIGNED',
                title: 'Task assigned to you',
                body: title,
                linkUrl: `/app/projects/${projectId}?tab=tasks&taskId=${taskId}`,
                entityId: taskId,
                entityType: 'task',
            });
        } catch {
            this.logger.warn('Task assignment notification delivery failed');
        }
    }

    // List tasks for a project (Scoped by Project access)
    async findAll(projectId: string, user: UserWithRoles) {
        const visibilityWhere = taskVisibilityWhere(user);
        // Verify project exists and user has access
        const project = await this.prisma.project.findFirst({
            where: {
                id: projectId,
                ...(user.role === 'QA' || user.role === 'DEV'
                    ? ScopeUtils.projectScopeWithAssignedTasks(user)
                    : ScopeUtils.projectScope(user)),
                deletedAt: null,
            }
        });
        if (!project) throw new NotFoundException('Project not found');

        return this.prisma.task.findMany({
            where: { 
                projectId, 
                deletedAt: null,
                ...visibilityWhere,
            },
            include: {
                assignee: {
                    select: { id: true, name: true }
                },
                milestone: true,
                sprint: true,
                _count: {
                    select: { timeEntries: true }
                }
            },
            orderBy: { createdAt: 'desc' }
        });
    }

    // Create Task
    async create(projectId: string, user: UserWithRoles, dto: any) {
        assertCanManageTasks(user);
        const project = await this.prisma.project.findFirst({
            where: { id: projectId, ...ScopeUtils.projectScope(user), deletedAt: null }
        });
        if (!project) throw new NotFoundException('Project not found');

        const data: any = { ...dto };
        data.assessmentTargetUrl = normalizeAssessmentTargetUrl(data.assessmentTargetUrl);
        if (data.status) data.status = data.status.toUpperCase().replace(/-/g, '_');
        if (data.priority) data.priority = data.priority.toUpperCase().replace(/-/g, '_');

        data.assigneeId = await this.validateAssignee(projectId, project.orgId, data.assigneeId);
        if (data.milestoneId === '' || !data.milestoneId) data.milestoneId = null;
        if (data.sprintId === '' || !data.sprintId) data.sprintId = null;

        // Ensure dueDate is a valid Date or null
        let dueDate: Date | null = null;
        if (data.dueDate && data.dueDate !== '') {
            const d = new Date(data.dueDate);
            if (!isNaN(d.getTime())) {
                dueDate = d;
            }
        }
        let startDate: Date | null = null;
        if (data.startDate && data.startDate !== '') {
            const s = new Date(data.startDate);
            if (!isNaN(s.getTime())) {
                startDate = s;
            }
        }

        const task = await this.prisma.task.create({
            data: {
                title: data.title,
                description: data.description,
                assessmentTargetUrl: data.assessmentTargetUrl || null,
                status: data.status,
                priority: data.priority,
                dueDate,
                startDate,
                assigneeId: data.assigneeId,
                milestoneId: data.milestoneId,
                sprintId: data.sprintId,
                storyPoints: data.storyPoints != null ? Number(data.storyPoints) : undefined,
                labels: Array.isArray(data.labels) ? data.labels : [],
                projectId,
            },
        });
        // The Prisma write has committed before notification delivery starts.
        if (task.assigneeId && project.orgId) {
            await this.notifyTaskAssignee(project.orgId, task.assigneeId, projectId, task.id, data.title);
        }
        this.sla.startOrUpdateTracker(project.orgId, 'TASK', task.id, { clientId: project.clientId }).catch(() => { });
        const entity = { id: task.id, projectId, title: task.title, status: task.status, assigneeId: task.assigneeId };
        this.automation.evaluateRules({
            orgId: project.orgId,
            entityType: AutomationTriggerEntity.TASK,
            entityId: task.id,
            event: AutomationTriggerEvent.CREATED,
            entity,
        }).catch(() => { });
        if (task.assigneeId) {
            this.automation.evaluateRules({
                orgId: project.orgId,
                entityType: AutomationTriggerEntity.TASK,
                entityId: task.id,
                event: AutomationTriggerEvent.ASSIGNED,
                entity,
            }).catch(() => { });
        }
        this.logTaskActivity(projectId, project.orgId, user.id, 'task.created', task, `Task "${task.title}" created`).catch(() => { });
        return task;
    }

    private async logTaskActivity(projectId: string, orgId: string, userId: string, action: string, task: { id: string; title: string }, description: string) {
        this.activity.create({
            orgId,
            projectId,
            userId,
            action,
            entityType: 'task',
            entityId: task.id,
            description,
            metadata: { title: task.title },
        }).catch(() => { });
    }

    // Update Task
    async update(projectId: string, taskId: string, user: UserWithRoles, dto: any) {
        const task = await this.prisma.task.findFirst({
            where: {
                id: taskId,
                projectId,
                project: user.role === 'QA' || user.role === 'DEV'
                    ? ScopeUtils.projectScopeWithAssignedTasks(user)
                    : ScopeUtils.projectScope(user),
                deletedAt: null
            }
        });
        if (!task) throw new NotFoundException('Task not found');
        assertCanUpdateTask(user, task, dto);

        const data: any = { ...dto };
        if (data.assessmentTargetUrl !== undefined) data.assessmentTargetUrl = normalizeAssessmentTargetUrl(data.assessmentTargetUrl);
        if (data.status) data.status = data.status.toUpperCase().replace(/-/g, '_');
        if (data.priority) data.priority = data.priority.toUpperCase().replace(/-/g, '_');

        const hasAssignee = Object.prototype.hasOwnProperty.call(data, 'assigneeId');
        if (hasAssignee) data.assigneeId = await this.validateAssignee(projectId, user.orgId, data.assigneeId);
        if (data.milestoneId === '' || !data.milestoneId) data.milestoneId = null;
        if (data.sprintId === '' || !data.sprintId) data.sprintId = null;

        // Construct update data
        const updateData: any = {
            title: data.title,
            description: data.description,
            ...(data.assessmentTargetUrl !== undefined && { assessmentTargetUrl: data.assessmentTargetUrl || null }),
            status: data.status,
            priority: data.priority,
            ...(hasAssignee && { assigneeId: data.assigneeId }),
            milestoneId: data.milestoneId,
            sprintId: data.sprintId,
            labels: Array.isArray(data.labels) ? data.labels : undefined,
            updatedAt: new Date()
        };
        if (data.storyPoints !== undefined) updateData.storyPoints = data.storyPoints == null ? null : Number(data.storyPoints);

        // Handle dueDate strictly
        if (data.dueDate === '') {
            updateData.dueDate = null;
        } else if (data.dueDate) {
            const d = new Date(data.dueDate);
            if (!isNaN(d.getTime())) {
                updateData.dueDate = d;
            }
        }
        if (data.startDate === '') {
            updateData.startDate = null;
        } else if (data.startDate) {
            const s = new Date(data.startDate);
            if (!isNaN(s.getTime())) {
                updateData.startDate = s;
            }
        }

        const updated = await this.prisma.task.update({
            where: { id: taskId },
            data: updateData,
            include: {
                assignee: { select: { id: true, name: true } }
            }
        });
        // Do not notify until the assignment update has committed.
        const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { orgId: true, name: true } });
        if (project?.orgId && updateData.assigneeId && updateData.assigneeId !== task.assigneeId) {
            await this.notifyTaskAssignee(project.orgId, updateData.assigneeId, projectId, taskId, task.title);
        }
        const entity = {
            ...updated,
            projectId,
            project: { id: projectId, name: project?.name },
            assignee: updated.assignee ? { id: updated.assignee.id, name: updated.assignee.name } : null
        };
        if (project?.orgId) {
            if (updateData.assigneeId != null && updateData.assigneeId !== task.assigneeId) {
                this.automation.evaluateRules({
                    orgId: project.orgId,
                    entityType: AutomationTriggerEntity.TASK,
                    entityId: taskId,
                    event: AutomationTriggerEvent.ASSIGNED,
                    entity,
                    previousEntity: { assigneeId: task.assigneeId, status: task.status },
                }).catch(() => { });
            }
            if (updateData.status != null && updateData.status !== task.status) {
                this.automation.evaluateRules({
                    orgId: project.orgId,
                    entityType: AutomationTriggerEntity.TASK,
                    entityId: taskId,
                    event: AutomationTriggerEvent.STATUS_CHANGED,
                    entity,
                    previousEntity: { assigneeId: task.assigneeId, status: task.status },
                }).catch(() => { });
            }

            // Always trigger UPDATED event
            this.automation.evaluateRules({
                orgId: project.orgId,
                entityType: AutomationTriggerEntity.TASK,
                entityId: taskId,
                event: AutomationTriggerEvent.UPDATED,
                entity,
                previousEntity: { assigneeId: task.assigneeId, status: task.status },
            }).catch(() => { });
        }
        if (project?.orgId) {
            this.logTaskActivity(projectId, project.orgId, user.id, 'task.updated', updated, `Task "${updated.title}" updated`).catch(() => { });
        }
        return updated;
    }

    // Delete Task (Soft Delete)
    async delete(projectId: string, taskId: string, user: UserWithRoles) {
        assertCanManageTasks(user);
        const task = await this.prisma.task.findFirst({
            where: {
                id: taskId,
                projectId,
                project: ScopeUtils.projectScope(user),
                deletedAt: null
            }
        });
        if (!task) throw new NotFoundException('Task not found');

        return this.prisma.task.update({
            where: { id: taskId },
            data: { deletedAt: new Date() }
        });
    }

    // My Work: Aggregated tasks assigned to me, across allowed projects
    async getMyTasks(user: UserWithRoles) {
        assertCanReadTasks(user);
        return this.prisma.task.findMany({
            where: {
                assigneeId: user.id,
                deletedAt: null,
                project: {
                    orgId: user.orgId,
                    deletedAt: null,
                },
            },
            include: { project: { select: { id: true, name: true } } },
        });
    }

    async resolveAssignmentNotification(taskId: string, user: UserWithRoles) {
        assertCanReadTasks(user);
        const taskAccessWhere = isTaskManager(user)
            ? { project: { ...ScopeUtils.projectScope(user), orgId: user.orgId, deletedAt: null } }
            : { assigneeId: user.id, project: { orgId: user.orgId, deletedAt: null } };
        const task = await this.prisma.task.findFirst({
            where: {
                id: taskId,
                deletedAt: null,
                ...taskAccessWhere,
            },
            select: { id: true, projectId: true },
        });
        if (!task) throw new NotFoundException('Assigned task is no longer available');
        return { taskId: task.id, projectId: task.projectId };
    }

    // Task dependencies (for Gantt/timeline)
    async getDependencies(projectId: string, user: UserWithRoles) {
        assertCanManageTasks(user);
        const project = await this.prisma.project.findFirst({
            where: { id: projectId, ...ScopeUtils.projectScope(user), deletedAt: null },
        });
        if (!project) throw new NotFoundException('Project not found');
        return this.prisma.taskDependency.findMany({
            where: { projectId },
            include: {
                predecessor: { select: { id: true, title: true } },
                successor: { select: { id: true, title: true } },
            },
        });
    }

    async addDependency(projectId: string, user: UserWithRoles, predecessorTaskId: string, successorTaskId: string) {
        assertCanManageTasks(user);
        const project = await this.prisma.project.findFirst({
            where: { id: projectId, ...ScopeUtils.projectScope(user), deletedAt: null },
        });
        if (!project) throw new NotFoundException('Project not found');
        if (predecessorTaskId === successorTaskId) {
            throw new NotFoundException('A task cannot depend on itself');
        }
        const [pred, succ] = await Promise.all([
            this.prisma.task.findFirst({ where: { id: predecessorTaskId, projectId, deletedAt: null } }),
            this.prisma.task.findFirst({ where: { id: successorTaskId, projectId, deletedAt: null } }),
        ]);
        if (!pred || !succ) throw new NotFoundException('Task not found');
        try {
            return await this.prisma.taskDependency.create({
                data: { projectId, predecessorTaskId, successorTaskId },
                include: {
                    predecessor: { select: { id: true, title: true } },
                    successor: { select: { id: true, title: true } },
                },
            });
        } catch (e: any) {
            if (e?.code === 'P2002') {
                throw new ConflictException('This dependency already exists');
            }
            throw e;
        }
    }

    async removeDependency(projectId: string, dependencyId: string, user: UserWithRoles) {
        assertCanManageTasks(user);
        const dep = await this.prisma.taskDependency.findFirst({
            where: { id: dependencyId, projectId },
        });
        if (!dep) throw new NotFoundException('Dependency not found');
        await this.prisma.project.findFirstOrThrow({
            where: { id: projectId, ...ScopeUtils.projectScope(user), deletedAt: null },
        });
        return this.prisma.taskDependency.delete({ where: { id: dependencyId } });
    }

    async exportCsv(projectId: string, user: UserWithRoles): Promise<string> {
        const tasks = await this.findAll(projectId, user);
        const header = 'Title,Status,Priority,Assignee,Due Date,Labels,Created\n';
        const escape = (v: unknown) => (v == null ? '' : `"${String(v).replace(/"/g, '""')}"`);
        const rows = tasks.map((t) =>
            [
                escape(t.title),
                escape(t.status),
                escape(t.priority),
                escape(t.assignee?.name),
                t.dueDate ? escape(new Date(t.dueDate).toISOString().slice(0, 10)) : '',
                escape((t.labels || []).join('; ')),
                t.createdAt ? escape(new Date(t.createdAt).toISOString()) : '',
            ].join(','),
        );
        return header + rows.join('\n');
    }
}
