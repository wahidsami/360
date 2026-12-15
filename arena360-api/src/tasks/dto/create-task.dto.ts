import { IsString, IsNotEmpty, IsOptional, IsEnum, IsDateString, IsUUID, IsNumber, IsUrl, ValidateIf } from 'class-validator';
import { TaskStatus, TaskPriority } from '@prisma/client';
import { Transform } from 'class-transformer';
import { normalizeAssessmentTargetUrl } from '../assessment-target-url';

export class CreateTaskDto {
    @IsString()
    @IsNotEmpty()
    title: string;

    @IsOptional()
    @IsString()
    description?: string;

    @ValidateIf((_object, value) => value !== '' && value !== undefined && value !== null)
    @Transform(({ value }) => normalizeAssessmentTargetUrl(value))
    @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
    assessmentTargetUrl?: string;

    @IsOptional()
    @IsString()
    status?: string;

    @IsOptional()
    @IsString()
    priority?: string;

    @IsOptional()
    @IsDateString()
    dueDate?: string;

    @IsOptional()
    @IsDateString()
    startDate?: string;

    @IsOptional()
    @IsString()
    assigneeId?: string;

    @IsOptional()
    @IsString()
    milestoneId?: string;

    @IsOptional()
    @IsString()
    sprintId?: string;

    @IsOptional()
    @IsNumber()
    storyPoints?: number;

    @IsOptional()
    @IsString({ each: true })
    labels?: string[];

    // System fields (allowed for frontend compatibility, ignored in service)
    @IsOptional()
    id?: any;

    @IsOptional()
    projectId?: any;

    @IsOptional()
    createdAt?: any;

    @IsOptional()
    updatedAt?: any;

    @IsOptional()
    deletedAt?: any;

    @IsOptional()
    assignee?: any;

    @IsOptional()
    milestone?: any;

    @IsOptional()
    sprint?: any;

    @IsOptional()
    _count?: any;

    @IsOptional()
    project?: any;

    @IsOptional()
    reportedBy?: any;

    @IsOptional()
    assignedTo?: any;
}
