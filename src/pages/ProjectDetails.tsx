import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Edit, Sparkles } from 'lucide-react';
import { Project, Client, Milestone, ProjectUpdate, EnvironmentAccess, Discussion, DiscussionReply, Permission, ActivityLog, FileAsset, ProjectMember, Role, Finding, Report, Task, isInternalRole, ProjectReadiness, ReadinessAction } from '../types';
import { api } from '../services/api';
import { Button, Badge, KpiCard } from '../components/ui/UIComponents';
import { PermissionGate } from '../components/PermissionGate';
import { MilestonesTab, UpdatesTab, EnvironmentsTab, DiscussionsTab, OverviewTab, FilesTab, TeamTab, FindingsTab, ReportsTab, TimeTab, TimelineTab, SprintsTab, ActivityTab } from '../components/project/ProjectTabs';
import { TasksTab } from '../components/project/TasksTab';
import { RecurringTasksTab } from '../components/project/RecurringTasksTab';
import { useAuth } from '../contexts/AuthContext';
import { useAI } from '../contexts/AIContext';
import ErrorBoundary from '../components/ui/ErrorBoundary';
import { PermissionsService } from '../services/permissions.service';
import toast from 'react-hot-toast';
import { buildDefaultProjectWorkspaceConfigDraft, PROJECT_TAB_DEFINITIONS, PROJECT_TAB_GROUPS, ProjectTabId } from '@/features/project-workspace/registry';
import { resolveProjectWorkspace } from '@/features/project-workspace/resolver';
import { navigateBack } from '@/utils/navigation';

export const ProjectDetails: React.FC = () => {
  const { t } = useTranslation();
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const { openAI, setContext } = useAI();
  const [activeTab, setActiveTab] = useState('overview');
  const [isPending, startTransition] = React.useTransition();
  const latestLoadRef = useRef(0);

  const [project, setProject] = useState<Project | null>(null);
  const isTaskLimitedAccess = Boolean(project?.taskLimitedAccess);
  const [client, setClient] = useState<Client | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [updates, setUpdates] = useState<ProjectUpdate[]>([]);
  const [environments, setEnvironments] = useState<EnvironmentAccess[]>([]);
  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [files, setFiles] = useState<FileAsset[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState(false);
  const [tasksError, setTasksError] = useState(false);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [initialReportTaskId, setInitialReportTaskId] = useState<string | null>(null);
  const [readiness, setReadiness] = useState<ProjectReadiness | null>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [isOverviewMetaLoading, setIsOverviewMetaLoading] = useState(false);
  const [hasLoadedOverviewMeta, setHasLoadedOverviewMeta] = useState(false);
  const [isOverviewMetaStale, setIsOverviewMetaStale] = useState(false);
  const [isLoadingProject, setIsLoadingProject] = useState(true);
  const handleGoBack = () => navigateBack(navigate, '/app/projects');

  const resolvedWorkspace = React.useMemo(() => {
    if (!user) {
      return resolveProjectWorkspace({ visibleTabIds: [] });
    }

    const isInternalUser = isInternalRole(user.role);
    const roleVisibleTabIds = PermissionsService.getVisibleTabs(user.role)
      .filter((tabId) => !project?.taskLimitedAccess || ['overview', 'tasks', 'reports'].includes(tabId))
      .filter((tabId): tabId is ProjectTabId => PROJECT_TAB_DEFINITIONS.some((definition) => definition.id === tabId));

    const workspaceTabs = Array.isArray(project?.workspaceConfig?.tabsJson)
      ? project.workspaceConfig.tabsJson.map((tab) => ({
          tabId: tab.tabId as ProjectTabId,
          state: tab.state,
          orderIndex: tab.orderIndex,
        }))
      : [];

    const normalizedWorkspaceTabs = (() => {
      if (user.role === Role.FINANCE || !roleVisibleTabIds.includes('discussions')) {
        return workspaceTabs;
      }

      const discussionOrder = PROJECT_TAB_DEFINITIONS.find((definition) => definition.id === 'discussions')?.order ?? 2;
      const hasDiscussionEntry = workspaceTabs.some((tab) => tab.tabId === 'discussions');

      if (!hasDiscussionEntry) {
        return [
          ...workspaceTabs,
          {
            tabId: 'discussions' as ProjectTabId,
            state: 'visible_interactive',
            orderIndex: discussionOrder,
          },
        ];
      }

      return workspaceTabs.map((tab) =>
        tab.tabId === 'discussions'
          ? {
              ...tab,
              state: 'visible_interactive',
            }
          : tab,
      );
    })();

    const interactiveWorkspaceTabs = new Set(
      normalizedWorkspaceTabs
        .filter((tab) => tab.state === 'visible_interactive')
        .map((tab) => tab.tabId),
    );

    const fallbackClientWorkspaceConfig = !isInternalUser && !project?.workspaceConfig
      ? {
          tabs: buildDefaultProjectWorkspaceConfigDraft(project?.clientId).tabs,
        }
      : null;

    const shouldApplyWorkspaceTemplateToRole = Boolean(
      project?.workspaceConfig &&
      (
        project.workspaceConfig.audienceType === 'mixed' ||
        project.workspaceConfig.audienceType === 'internal' ||
        !isInternalUser
      )
    );

    const roleReadOnlyTabIds = PROJECT_TAB_DEFINITIONS
      .filter((definition) => PermissionsService.isTabReadOnly(user.role, definition.id))
      .filter((definition) => !shouldApplyWorkspaceTemplateToRole || !interactiveWorkspaceTabs.has(definition.id))
      .map((definition) => definition.id);

    return resolveProjectWorkspace({
      visibleTabIds: roleVisibleTabIds,
      readOnlyTabIds: roleReadOnlyTabIds,
      workspaceConfig:
        shouldApplyWorkspaceTemplateToRole && project?.workspaceConfig
          ? {
              tabs: normalizedWorkspaceTabs,
            }
          : fallbackClientWorkspaceConfig,
    });
  }, [project?.clientId, project?.id, project?.workspaceConfig, project?.taskLimitedAccess, user?.role]);

  const tabStateMap = resolvedWorkspace.tabStates;
  const canInteractWithTab = React.useCallback((tabId: ProjectTabId) => tabStateMap[tabId] === 'visible_interactive', [tabStateMap]);
  const hiddenOverviewSections = React.useMemo(() => {
    const sections = [...resolvedWorkspace.hiddenOverviewSections];
    if (user && isInternalRole(user.role) === false && !sections.includes('readiness_checklist')) {
      sections.push('readiness_checklist');
    }
    return sections;
  }, [resolvedWorkspace.hiddenOverviewSections, user]);

  // --- Role-Based Tab Selection ---
  const visibleTabs = resolvedWorkspace.visibleTabs;
  const taskFocusId = searchParams.get('tab') === 'tasks' && /^[A-Za-z0-9_-]+$/.test(searchParams.get('taskId') || '')
    ? searchParams.get('taskId')
    : null;
  const projectStatusLabel = project
    ? t(`status_${project.status}`, { defaultValue: t(project.status, { defaultValue: project.status.replace(/_/g, ' ') }) })
    : '';

  useEffect(() => {
    if (searchParams.get('tab') === 'tasks' && visibleTabs.some((tab) => tab.id === 'tasks')) {
      setActiveTab('tasks');
    }
  }, [searchParams, visibleTabs]);

  // --- Safe Role-Based Default Tab Selection ---
  useEffect(() => {
    if (!project || !user) return;

    // 1. Only auto-switch if we are on 'overview' (the default state)
    // and haven't explicitly navigated elsewhere.
    if (activeTab !== 'overview') return;

    const targetTab = PermissionsService.getDefaultLanding(user.role);

    // 2. Critical: Check if the user actually has visibility for this tab
    if (targetTab !== 'overview' && visibleTabs.some(t => t.id === targetTab)) {
      setActiveTab(targetTab);
    }
  }, [project?.id, user?.role, visibleTabs]); // Only re-run if project or role changes

  useEffect(() => {
    if (visibleTabs.length === 0) return;
    if (visibleTabs.some((tab) => tab.id === activeTab)) return;
    setActiveTab(visibleTabs[0]?.id || 'overview');
  }, [activeTab, visibleTabs]);

  useEffect(() => {
    if (projectId) {
      const requestId = latestLoadRef.current + 1;
      latestLoadRef.current = requestId;

      setContext({ projectId });
      setIsLoadingProject(true);
      setProject(null);
      setClient(null);
      setMilestones([]);
      setUpdates([]);
      setEnvironments([]);
      setDiscussions([]);
      setActivity([]);
      setFiles([]);
      setMembers([]);
      setMembersLoading(false);
      setMembersError(false);
      setTasksError(false);
      setFindings([]);
      setReports([]);
      setTasks([]);
      setReadiness(null);
      setMetrics(null);
      setHasLoadedOverviewMeta(false);
      setIsOverviewMetaStale(false);
      loadData(projectId, requestId);
    }
    return () => setContext({});
  }, [projectId, setContext]);

  const loadOverviewMeta = useCallback(async () => {
    if (!projectId || isTaskLimitedAccess) return;

    setIsOverviewMetaLoading(true);
    try {
      const [rd, met] = await Promise.all([
        api.projects.getReadiness(projectId).catch(e => { console.error('Readiness failed', e); return null; }),
        api.projects.getMetrics(projectId).catch(e => { console.error('Metrics failed', e); return null; })
      ]);

      startTransition(() => {
        setReadiness(rd as any);
        setMetrics(met);
        setHasLoadedOverviewMeta(true);
        setIsOverviewMetaStale(false);
      });
    } finally {
      setIsOverviewMetaLoading(false);
    }
  }, [projectId, isTaskLimitedAccess]);

  useEffect(() => {
    if (!projectId || !project || isTaskLimitedAccess || activeTab !== 'overview') return;
    if (hasLoadedOverviewMeta && !isOverviewMetaStale) return;
    loadOverviewMeta();
  }, [projectId, project, isTaskLimitedAccess, activeTab, hasLoadedOverviewMeta, isOverviewMetaStale, loadOverviewMeta]);

  // --- Real-time milestone refresh ---
  // Refreshes milestones in the background without disturbing the rest of the page.
  const refreshMilestones = useCallback(async () => {
    if (!projectId || isTaskLimitedAccess) return;
    try {
      const m = await api.projects.getMilestones(projectId);
      setMilestones(m);
    } catch (e) {
      // Silent fail — no toast, user is not interrupted
    }
  }, [projectId, isTaskLimitedAccess]);

  useEffect(() => {
    if (!projectId || isTaskLimitedAccess) return;
    // Poll every 30 seconds
    const poll = setInterval(refreshMilestones, 30_000);
    // Also listen for an instant refresh event fired by other components
    const onMilestoneChange = () => refreshMilestones();
    window.addEventListener('project:milestone_changed', onMilestoneChange);
    return () => {
      clearInterval(poll);
      window.removeEventListener('project:milestone_changed', onMilestoneChange);
    };
  }, [projectId, isTaskLimitedAccess, refreshMilestones]);

  const refreshReadiness = async () => {
    if (!projectId || isTaskLimitedAccess) return;
    // Small delay to ensure backend state is committed and processed
    setTimeout(async () => {
      try {
        if (activeTab === 'overview') {
          await loadOverviewMeta();
          console.log("Readiness and metrics refreshed");
        } else {
          setIsOverviewMetaStale(true);
          console.log("Readiness and metrics marked stale for next overview visit");
        }
      } catch (e) {
        console.error('Readiness refresh failed', e);
      }
    }, 300);
  };

  const loadData = useCallback(async (requestedProjectId: string | undefined = projectId, requestId: number = latestLoadRef.current) => {
    if (!requestedProjectId) {
      setIsLoadingProject(false);
      return;
    }

    try {
      const p = await api.projects.get(requestedProjectId);
      if (requestId !== latestLoadRef.current) return;

      if (!p) {
        setIsLoadingProject(false);
        return;
      }

      startTransition(() => {
        setProject(p);
      });

      const taskLimitedAccess = Boolean(p.taskLimitedAccess);
      const c = taskLimitedAccess
        ? (p as any).client || null
        : await api.clients.get(p.clientId).catch((error) => {
          console.error('Client failed', error);
          return null;
        });
      if (requestId !== latestLoadRef.current) return;

      startTransition(() => {
        setClient(c || null);
      });

      const canManageProjectTasks = !taskLimitedAccess && !!user && [Role.SUPER_ADMIN, Role.OPS, Role.PM].includes(user.role);
      const canReadProjectTasks = !!user && PermissionsService.canReadTasks(user.role);
      const canReadAssessmentReports = !!user && [Role.SUPER_ADMIN, Role.OPS, Role.PM, Role.QA].includes(user.role);
      setMembersLoading(canManageProjectTasks);
      setMembersError(false);
      setTasksError(false);
      const [m, u, e, th, act, fl, mem, fnd, rep, tsk] = await Promise.all([
        !taskLimitedAccess ? api.projects.getMilestones(requestedProjectId).catch(e => { console.error('Milestones failed', e); return []; }) : Promise.resolve([]),
        !taskLimitedAccess ? api.projects.getUpdates(requestedProjectId).catch(e => { console.error('Updates failed', e); return []; }) : Promise.resolve([]),
        !taskLimitedAccess ? api.projects.getEnvironments(requestedProjectId).catch(e => { console.error('Environments failed', e); return []; }) : Promise.resolve([]),
        !taskLimitedAccess ? api.projects.getDiscussions(requestedProjectId).catch(e => { console.error('Discussions failed', e); return []; }) : Promise.resolve([]),
        !taskLimitedAccess ? api.projects.getActivity(requestedProjectId).catch(e => { console.error('Activity failed', e); return []; }) : Promise.resolve([]),
        !taskLimitedAccess ? api.projects.getFiles(requestedProjectId).catch(e => { console.error('Files failed', e); return []; }) : Promise.resolve([]),
        canManageProjectTasks ? api.projects.getMembers(requestedProjectId).catch(e => { console.error('Members failed', e); setMembersError(true); return []; }) : Promise.resolve([]),
        !taskLimitedAccess ? api.projects.getFindings(requestedProjectId).catch(e => { console.error('Findings failed', e); return []; }) : Promise.resolve([]),
        canReadAssessmentReports && !taskLimitedAccess ? api.projects.getReports(requestedProjectId).catch(e => { console.error('Reports failed', e); return []; }) : Promise.resolve([]),
        canReadProjectTasks ? api.projects.getTasks(requestedProjectId).catch(e => { console.error('Tasks failed', e); setTasksError(true); return []; }) : Promise.resolve([])
      ]);
      if (requestId !== latestLoadRef.current) return;

      startTransition(() => {
        setMilestones(m);
        setUpdates(u);
        setEnvironments(e);
        setDiscussions(th as any);
        setActivity(act);
        setFiles(fl);
        setMembers(mem);
        setFindings(fnd);
        setReports(rep);
        setTasks(tsk);
      });
      setMembersLoading(false);
    } catch (error) {
      if (requestId !== latestLoadRef.current) return;
      console.error("Critical error loading project data", error);
    } finally {
      if (requestId === latestLoadRef.current) {
        setMembersLoading(false);
        setIsLoadingProject(false);
      }
    }
  }, [projectId, user?.role]);

  const retryMembers = async () => {
    if (!projectId) return;
    setMembersLoading(true); setMembersError(false);
    try { setMembers(await api.projects.getMembers(projectId)); }
    catch { setMembersError(true); }
    finally { setMembersLoading(false); }
  };
  const retryTasks = async () => {
    if (!projectId || !user || !PermissionsService.canReadTasks(user.role)) return;
    setTasksError(false);
    try { setTasks(await api.projects.getTasks(projectId)); }
    catch { setTasksError(true); }
  };

  const handlePostUpdate = async (update: Partial<ProjectUpdate>) => {
    if (!project) return;
    await api.projects.createUpdate(project.id, {
      title: update.title!,
      content: update.content!,
      visibility: update.visibility || 'internal'
    });
    const u = await api.projects.getUpdates(project.id);
    setUpdates(u);
  };

  const handleUpsertMilestone = async (m: Partial<Milestone>) => {
    if (!project || !projectId) return;
    await api.projects.upsertMilestone({
      ...m,
      projectId,
      title: m.title!,
      dueDate: m.dueDate!,
      status: m.status || 'PENDING',
      percentComplete: m.percentComplete || 0
    } as Milestone);
    const ms = await api.projects.getMilestones(projectId);
    setMilestones(ms);
    refreshReadiness();
  };

  const handleDeleteMilestone = async (id: string) => {
    if (!projectId) return;
    await api.projects.deleteMilestone(projectId, id);
    const ms = await api.projects.getMilestones(projectId);
    setMilestones(ms);
    refreshReadiness();
  };

  const handleUploadFile = async (file: File, metadata: { name: string; category: string; visibility: string }) => {
    if (!project || !projectId) return;

    try {
      await api.projects.uploadFile(
        projectId,
        file,
        metadata.category,
        metadata.visibility,
        metadata.name || undefined  // Pass display name to backend
      );

      const fl = await api.projects.getFiles(projectId);
      setFiles(fl);
      refreshReadiness();
    } catch (error) {
      console.error("Failed to upload file:", error);
      toast.error(t('m08_upload_failed'));
    }
  };

  const handleDownloadFile = async (fileId: string, download: boolean = true): Promise<string | undefined> => {
    if (!projectId) return undefined;
    return api.projects.downloadFile(projectId, fileId, download);
  };

  const handleDeleteFile = async (fileId: string): Promise<void> => {
    if (!projectId) return;
    const success = await api.projects.deleteFile(projectId, fileId);
    if (success) {
      const fl = await api.projects.getFiles(projectId);
      setFiles(fl);
      refreshReadiness();
    } else {
      toast.error(t('m08_delete_upload_failed'));
    }
  };

  // === Discussion Handlers ===
  const handleCreateDiscussion = async (title: string, body: string, clientRequestId?: string) => {
    if (!projectId) return;
    return api.projects.createDiscussion(projectId, title, body, clientRequestId);
  };

  const handleDeleteDiscussion = async (discussionId: string) => {
    if (!projectId) return;
    await api.projects.deleteDiscussion(projectId, discussionId);
  };

  const handleGetReplies = async (discussionId: string): Promise<DiscussionReply[]> => {
    if (!projectId) return [];
    return api.projects.getReplies(projectId, discussionId);
  };

  const handleCreateReply = async (discussionId: string, body: string, clientRequestId?: string) => {
    if (!projectId) return;
    return api.projects.createReply(projectId, discussionId, body, clientRequestId);
  };

  const handleDeleteReply = async (discussionId: string, replyId: string) => {
    if (!projectId) return;
    await api.projects.deleteReply(projectId, discussionId, replyId);
  };

  const handleUpdateRole = async (userId: string, role: Role) => {
    if (!projectId) return;
    await api.projects.updateMemberRole(projectId, userId, role);
    const mem = await api.projects.getMembers(projectId);
    setMembers(mem);
    refreshReadiness();
  };

  const handleAddMember = async (userId: string, role: Role) => {
    if (!projectId) return;
    await api.projects.addMember(projectId, userId, role);
    const mem = await api.projects.getMembers(projectId);
    setMembers(mem);
    refreshReadiness();
  };

  const handleRemoveMember = async (userId: string) => {
    if (!projectId) return;
    await api.projects.removeMember(projectId, userId);
    const mem = await api.projects.getMembers(projectId);
    setMembers(mem);
    refreshReadiness();
  };

  // --- Finding Handlers ---
  const handleRefreshFindings = async () => {
    if (!projectId) return;
    const fnd = await api.projects.getFindings(projectId);
    setFindings(fnd);
  };

  // --- Task Handlers ---
  const handleUpsertTask = async (t: Partial<Task>): Promise<{ refreshFailed?: boolean } | void> => {
    if (!projectId) return;
    if (t.id) {
      // Stripping relational objects and server-only / system fields
      const {
        id,
        projectId: _pid,
        sourceRecurringId,
        createdAt,
        updatedAt,
        deletedAt,
        // Strip relational objects
        milestone,
        sprint,
        assignee,
        assignedTo,
        dependencies,
        _count,
        // Preserve denormalized fields if necessary, but backend usually expects IDs
        assigneeName,
        // Send the rest
        ...rest
      } = t as any;

      const payload = {
        ...rest,
        // Ensure dates are correctly formatted
        startDate: rest.startDate ? new Date(rest.startDate).toISOString().slice(0, 10) : undefined,
        dueDate: rest.dueDate ? new Date(rest.dueDate).toISOString().slice(0, 10) : undefined,
      };

      await api.projects.updateTask(projectId, t.id, payload);
    } else {
      await api.projects.createTask(projectId, t);
    }
    try { setTasks(await api.projects.getTasks(projectId)); setTasksError(false); }
    catch { setTasksError(true); refreshReadiness(); return { refreshFailed: true }; }
    try { setMilestones(await api.projects.getMilestones(projectId)); } catch { /* Task save already succeeded. */ }
    refreshReadiness();
  };

  const handleDeleteTask = async (id: string) => {
    if (!projectId) return;
    await api.projects.deleteTask(projectId, id);
    const [newTasks, newMilestones] = await Promise.all([
      api.projects.getTasks(projectId),
      api.projects.getMilestones(projectId),
    ]);
    setTasks(newTasks);
    setMilestones(newMilestones);
    refreshReadiness();
  };

  const handleMoveTask = async (id: string, status: any) => {
    if (!projectId) return;
    await api.projects.moveTaskStatus(projectId, id, status);
    const [newTasks, newMilestones] = await Promise.all([
      api.projects.getTasks(projectId),
      api.projects.getMilestones(projectId),
    ]);
    setTasks(newTasks);
    setMilestones(newMilestones);
    refreshReadiness();
  };

  const handleReadinessAction = (action: ReadinessAction) => {
    const currentProjectId = projectId || project?.id;
    console.log("Guided Action Triggered:", action, "Project ID:", currentProjectId);

    if (action.type === 'navigate_tab' && action.target) {
      if (visibleTabs.some(t => t.id === action.target)) {
        console.log("Navigating to tab:", action.target);
        setActiveTab(action.target);
      } else {
        console.warn("Target tab not visible or restricted:", action.target);
      }
    } else if (action.type === 'open_edit_project') {
      const editPath = `/app/projects/${currentProjectId}/edit`;
      const hasPerm = can(Permission.MANAGE_PROJECTS);
      console.log("Action: Open Edit Project", { path: editPath, hasPermission: hasPerm, userRole: user?.role });

      if (hasPerm) {
        navigate(editPath);
      } else {
        console.error("Permission Denied for Edit Project Action");
        toast.error(t('m08_permission_edit'));
      }
    }
  };

  if (isLoadingProject) return <div className="p-10 text-center text-slate-500">{t('loading_mission_data')}</div>;
  if (!project) return <div className="p-10 text-center text-slate-500">{t('m08_project_not_found')}</div>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div className="flex gap-4">
          <Button variant="ghost" onClick={handleGoBack}><ArrowLeft className="w-5 h-5" /></Button>
          <div>

            <h1 className="text-3xl font-bold font-display text-white">{project.name}</h1>
            <div className="flex items-center gap-3 mt-1">
              <p className="text-slate-400 cursor-pointer hover:text-cyan-400 transition-colors" onClick={() => navigate(`/app/clients/${client?.id}`)}>
                {client?.name || t('unknown_client')}
              </p>
              <span className="text-slate-600">•</span>
              <p className="text-slate-500 text-sm">
                {project.startDate ? new Date(project.startDate).toLocaleDateString() : '...'} — {project.deadline || (project as any).endDate ? new Date(project.deadline || (project as any).endDate).toLocaleDateString() : '...'}
              </p>
              {project.tags && project.tags.map((tag: string) => (
                <Badge key={tag} variant="neutral">{tag}</Badge>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-3 items-center">
          {/* AI Feature Hidden
          <Button variant="outline" size="sm" onClick={() => openAI({ projectId: project.id })} title={t('m08_ai_assistant')}>
            <Sparkles className="w-4 h-4 mr-1" /> AI
          </Button>
          */}
          <Badge variant={project.status === 'in_progress' ? 'info' : project.status === 'deployed' ? 'success' : 'neutral'}>
            {projectStatusLabel.toUpperCase()}
          </Badge>
          <PermissionGate permission={Permission.MANAGE_PROJECTS}>
            {![Role.CLIENT_OWNER, Role.CLIENT_MANAGER, Role.CLIENT_MEMBER].includes(user?.role as Role) && (
              <Button variant="secondary" size="sm" onClick={() => navigate(`/app/projects/${project.id}/edit`)}>
                <Edit className="w-4 h-4 mr-2" /> {t('edit')}
              </Button>
            )}
          </PermissionGate>
        </div>
      </div>

      {/* Tabs Nav (Grouped) */}
      <div className="flex flex-col gap-4 border-b border-slate-700/50 pb-1">
        <div className="flex items-center overflow-x-auto scrollbar-none gap-2">
          {PROJECT_TAB_GROUPS.map((group, idx) => {
            const groupTabs = visibleTabs.filter(t => t.group === group.id);
            if (groupTabs.length === 0) return null;

            return (
              <React.Fragment key={group.id}>
                {idx > 0 && <div className="h-6 w-px bg-slate-700/50 mx-2 self-center shrink-0" />}
                <div className="flex items-center gap-1">
                  <span className={`text-[10px] uppercase tracking-widest font-bold ${group.color} opacity-40 px-2 select-none whitespace-nowrap hidden lg:inline`}>
                    {t(`tab_group_${group.id}`)}
                  </span>
                  <div className="flex gap-0.5">
                    {groupTabs.map(tab => (
                      <button
                        key={tab.id}
                        onClick={() => {
                          startTransition(() => {
                            setActiveTab(tab.id);
                          });
                        }}
                        className={`py-1.5 px-2.5 rounded-lg font-medium text-xs transition-all whitespace-nowrap ${activeTab === tab.id
                          ? 'bg-cyan-500/10 text-cyan-400'
                          : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
                          } ${isPending ? 'opacity-50' : ''}`}
                      >
                        {t(`tab_${tab.id}`)}
                      </button>
                    ))}
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="min-h-[400px]">
        <ErrorBoundary fallback={<div className="p-10 text-center text-rose-400 bg-rose-500/5 border border-rose-500/10 rounded-xl">{t('m08_tab_error')}</div>}>
          <React.Suspense fallback={<div className="p-10 text-center text-slate-500 animate-pulse flex flex-col items-center gap-2 font-display">
            <Sparkles className="w-8 h-8 text-cyan-500 animate-spin" />
            Loading {activeTab}...
          </div>}>
            {activeTab === 'overview' && (
              <div className="relative">
                <OverviewTab
                  project={project}
                  stats={{
                    taskCount: tasks.length,
                    completedTasks: tasks.filter(t => t.status?.toLowerCase() === 'done').length,
                    overdueTasks: tasks.filter(t => t.status?.toLowerCase() !== 'done' && t.dueDate && new Date(t.dueDate) < new Date()).length,
                    milestoneCount: milestones.length,
                    completedMilestones: milestones.filter(m => m.status?.toLowerCase() === 'completed').length,
                    atRiskMilestones: milestones.filter(m => m.status?.toLowerCase() !== 'completed' && m.dueDate && new Date(m.dueDate) < new Date()).length,
                    findingCount: findings.length,
                    unresolvedFindings: findings.filter(f => !['closed', 'dismissed'].includes(f.status.toLowerCase())).length
                  }}
                  tasks={tasks}
                  findings={findings}
                  milestones={milestones}
                  onNavigate={(tab) => {
                    if (visibleTabs.some(t => t.id === tab)) {
                      setActiveTab(tab);
                    } else {
                      toast.error(t('m08_permission_view_tab'));
                    }
                  }}
                  onAction={handleReadinessAction}
                  onRefresh={loadData}
                  allowedTabs={visibleTabs.map(t => t.id)}
                  readiness={readiness}
                  metrics={metrics}
                  activity={activity}
                  hiddenOverviewSections={hiddenOverviewSections}
                />
                {isOverviewMetaLoading && (
                  <div className="pointer-events-none absolute right-6 top-10 z-10 w-[320px] max-w-[calc(100%-3rem)]">
                    <div className="rounded-2xl border border-cyan-200/70 bg-white/90 p-4 shadow-lg backdrop-blur-sm dark:border-cyan-500/20 dark:bg-slate-900/90">
                      <div className="flex items-center gap-3">
                        <Sparkles className="h-5 w-5 animate-spin text-cyan-500" />
                        <div>
                          <p role="status" className="text-sm font-semibold text-slate-900 dark:text-white">{t('m08_workflow_loading')}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{t('m08_insights_loading')}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            {activeTab === 'tasks' && <TasksTab
              projectId={projectId!}
              tasks={tasks}
              milestones={milestones}
              members={members}
              onUpsert={handleUpsertTask}
              onDelete={handleDeleteTask}
              onMove={handleMoveTask}
              onJoin={() => handleAddMember(user?.id || '', user?.role as any)}
              currentUserId={user?.id || ''}
              defaultFilter={(user?.role === Role.QA || user?.role === Role.DEV) ? 'my-tasks' : 'all'}
              assessmentTargetUrl={taskFocusId ? (tasks.find((task) => task.id === taskFocusId)?.assessmentTargetUrl || client?.website) : client?.website}
              focusTaskId={taskFocusId}
              canCreateReports={!!user && [Role.SUPER_ADMIN, Role.OPS, Role.PM, Role.QA].includes(user.role) && can(Permission.CREATE_PROJECT_REPORTS)}
              onCreateReportFromTask={(taskId) => { setInitialReportTaskId(taskId); setActiveTab('reports'); }}
              canManageTasks={!!user && [Role.SUPER_ADMIN, Role.OPS, Role.PM].includes(user.role)}
              canUpdateOwnTasks={!!user && [Role.QA, Role.DEV].includes(user.role)}
              membersLoading={membersLoading}
              membersError={membersError}
              onRetryMembers={retryMembers}
              tasksError={tasksError}
              onRetryTasks={retryTasks}
              canJoinTeam={!!user && PermissionsService.canManageTasks(user.role)}
            />}
            {activeTab === 'time' && projectId && <TimeTab projectId={projectId} tasks={tasks} currentUserId={user?.id} />}
            {activeTab === 'timeline' && projectId && <TimelineTab projectId={projectId} tasks={tasks} onRefreshTasks={async () => { if (projectId) { const tsk = await api.projects.getTasks(projectId); setTasks(tsk); refreshReadiness(); } }} />}
            {activeTab === 'sprints' && projectId && <SprintsTab projectId={projectId} tasks={tasks} onRefreshTasks={async () => { if (projectId) { const tsk = await api.projects.getTasks(projectId); setTasks(tsk); refreshReadiness(); } }} onUpsertTask={handleUpsertTask} />}
            {activeTab === 'recurring' && projectId && <RecurringTasksTab projectId={projectId} onRefreshTasks={async () => { if (projectId) { const tsk = await api.projects.getTasks(projectId); setTasks(tsk); refreshReadiness(); } }} />}
            {activeTab === 'milestones' && <MilestonesTab milestones={milestones} onUpsert={handleUpsertMilestone} onDelete={handleDeleteMilestone} />}
            {activeTab === 'updates' && <UpdatesTab updates={updates} onPost={handlePostUpdate} canPost={canInteractWithTab('updates')} />}
            {activeTab === 'files' && (
              <FilesTab
                files={files}
                onUpload={handleUploadFile}
                onDownload={handleDownloadFile}
                onDelete={handleDeleteFile}
                canUpload={canInteractWithTab('files')}
                canDelete={can(Permission.MANAGE_TASKS)}
              />
            )}
            {activeTab === 'team' && <TeamTab members={members} onUpdateRole={handleUpdateRole} onAdd={handleAddMember} onRemove={handleRemoveMember} />}
            {activeTab === 'findings' && <FindingsTab findings={findings} projectId={projectId!} onRefresh={handleRefreshFindings} />}
            {activeTab === 'reports' && <ReportsTab reports={reports} projectName={project?.name} onRefresh={loadData} tasks={tasks} initialTaskId={initialReportTaskId} onInitialTaskHandled={() => setInitialReportTaskId(null)} />}
            {activeTab === 'testing' && <EnvironmentsTab environments={environments} />}
            {activeTab === 'discussions' && <DiscussionsTab
              projectId={projectId!}
              discussions={discussions}
              onCreateThread={handleCreateDiscussion}
              onDeleteThread={handleDeleteDiscussion}
              onGetReplies={handleGetReplies}
              onCreateReply={handleCreateReply}
              onDeleteReply={handleDeleteReply}
              canCreate={canInteractWithTab('discussions')}
            />}
            {activeTab === 'activity' && <ActivityTab activity={activity} onRefresh={loadData} />}
          </React.Suspense>
        </ErrorBoundary>
      </div>
    </div>
  );
};
