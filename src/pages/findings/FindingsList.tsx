import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert, Filter, Search, Plus, Eye, ArrowRight, Trash2,
  AlertTriangle, CheckCircle, AlertCircle, Calendar, Download
} from 'lucide-react';
import toast from 'react-hot-toast';
import { GlassCard, Button, Badge, Input, Select, KpiCard, Modal, TextArea } from "@/components/ui/UIComponents";
import { api } from '@/services/api';
import { Finding, Project, Client, Role } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useAppDialog } from '@/contexts/DialogContext';

interface FindingsListProps {
  initialFindings?: Finding[];
  projectId?: string;
  onRefresh?: () => void;
}

export const FindingsList: React.FC<FindingsListProps> = ({ initialFindings, projectId, onRefresh }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { confirm } = useAppDialog();

  const [findings, setFindings] = useState<Finding[]>(initialFindings || []);
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(!initialFindings);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(projectId || '');

  // Filters State
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [clientFilter, setClientFilter] = useState('all');

  useEffect(() => {
    const loadData = async () => {
      if (!initialFindings) {
        setLoading(true);
        const fData = projectId ? await api.projects.getFindings(projectId) : await api.findings.list();
        setFindings(fData);
      }

      const [pData, cData] = await Promise.all([
        api.projects.list(),
        api.clients.list()
      ]);
      setProjects(pData);
      setClients(cData);
      // Pre-select first project when on global page
      if (!projectId && pData.length > 0) setSelectedProjectId(pData[0].id);
      setLoading(false);
    };
    loadData();
  }, [initialFindings, projectId]);

  useEffect(() => {
    if (initialFindings) {
      setFindings(initialFindings);
    }
  }, [initialFindings]);

  useEffect(() => {
    if (user?.role === Role.FINANCE) {
      navigate('/app/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const handleCreateFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    // Use the prop projectId if available, otherwise fall back to the modal's selected project
    const targetProjectId = projectId || selectedProjectId;
    if (!targetProjectId) {
      toast.error(t('m08_select_project_required'));
      return;
    }

    const formData = new FormData(e.target as HTMLFormElement);
    const getVal = (key: string, fallback: string = '') => {
      const val = formData.get(key);
      return (val ? String(val) : fallback).toUpperCase();
    };
    
    const payload = {
      title: formData.get('title') as string,
      description: formData.get('description') as string,
      severity: getVal('severity', 'medium') as any,
      status: getVal('status', 'open') as any,
      visibility: getVal('visibility', 'INTERNAL') as any
    };

    const newFinding = await api.projects.createFinding(targetProjectId, payload);
    if (newFinding) {
      setIsModalOpen(false);
      toast.success(t('m08_finding_created_mock'));
      if (onRefresh) onRefresh();
      else {
        const updated = projectId
          ? await api.projects.getFindings(targetProjectId)
          : await api.findings.list();
        setFindings(updated);
      }
    }
  };

  const handleDeleteFinding = async (f: Finding) => {
    const shouldDelete = await confirm({
      title: t('m08_delete_finding'),
      message: t('m08_delete_finding_confirm', { title: f.title }),
      confirmText: t('delete_btn'),
      tone: 'danger',
    });
    if (!shouldDelete) return;
    try {
      await api.projects.deleteFinding(f.projectId, f.id);
      toast.success(t('m08_deleted_finding'));
      if (onRefresh) onRefresh();
      else {
        const updated = projectId
          ? await api.projects.getFindings(projectId)
          : await api.findings.list();
        setFindings(updated);
      }
    } catch (e) {
      toast.error(t('m08_delete_finding_failed'));
    }
  };

  // Helper to resolve IDs
  const getProjectName = (pid: string) => projects.find(p => p.id === pid)?.name || t('m08_unknown_project');
  const getClientName = (pid: string) => {
    const proj = projects.find(p => p.id === pid);
    if (!proj) return t('m08_unknown_client');
    return clients.find(c => c.id === proj.clientId)?.name || t('m08_unknown_client');
  };

  const filteredData = findings.filter(f => {
    const matchSearch = f.title.toLowerCase().includes(search.toLowerCase());
    const matchSev = severityFilter === 'all' || f.severity === severityFilter;
    const matchStatus = statusFilter === 'all' || f.status === statusFilter;

    // Client filter needs resolving from project ID
    const clientName = f.projectId ? getClientName(f.projectId) : t('m08_unknown');
    const matchClient = clientFilter === 'all' || clientName === clientFilter;

    return matchSearch && matchSev && matchStatus && matchClient;
  });

  const getSeverityBadge = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critical': return <Badge variant="danger">{t('m08_critical')}</Badge>;
      case 'high': return <Badge variant="warning">{t('high')}</Badge>;
      case 'medium': return <Badge variant="info">{t('medium')}</Badge>;
      case 'low': return <Badge variant="neutral">{t('low')}</Badge>;
      default: return <Badge variant="neutral">{t('severity')}</Badge>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'closed': return <Badge variant="neutral">{t('m08_status_closed')}</Badge>;
      case 'open': return <Badge variant="danger">{t('m08_status_open')}</Badge>;
      case 'in_review': return <Badge variant="warning">{t('m08_status_in_review')}</Badge>;
      case 'in_progress': return <Badge variant="info">{t('m08_status_in_progress')}</Badge>;
      case 'blocked': return <Badge variant="danger">{t('m08_status_blocked')}</Badge>;
      default: return <Badge variant="neutral">{t('status')}</Badge>;
    }
  };

  if (loading) return <div role="status" className="p-12 text-center text-slate-500">{t('m08_assessments_loading')}</div>;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display text-white">{t('findings')}</h1>
          <p className="text-slate-400">{t('findings_subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await api.export.findingsCsv();
                toast.success(t('m08_findings_exported'));
              } catch {
                toast.error(t('m08_export_failed'));
              }
            }}
          >
            <Download className="w-4 h-4 mr-2" /> {t('export_csv')}
          </Button>
          {![Role.CLIENT_OWNER, Role.CLIENT_MANAGER, Role.CLIENT_MEMBER].includes(user?.role as Role) && (
            <Button onClick={() => setIsModalOpen(true)} className="shadow-[0_0_15px_rgba(6,182,212,0.4)]">
              <Plus className="w-4 h-4 mr-2" /> {t('create_finding')}
            </Button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <KpiCard label={t('critical_issues')} value={findings.filter(f => f.severity.toLowerCase() === 'critical').length} icon={<ShieldAlert className="text-rose-500" />} />
        <KpiCard label={t('open_findings')} value={findings.filter(f => f.status.toLowerCase() === 'open').length} icon={<AlertCircle className="text-[hsl(var(--brand-warning))]" />} />
        <KpiCard label={t('resolution_rate')} value={findings.length ? `${Math.round((findings.filter(f => f.status.toLowerCase() === 'closed').length / findings.length) * 100)}%` : '0%'} icon={<CheckCircle className="text-[hsl(var(--brand-success))]" />} trend={12} />
        <KpiCard label={t('avg_resolution_time')} value={t('m08_avg_days')} icon={<Calendar className="text-cyan-500" />} />
      </div>

      {/* Filters */}
      <GlassCard className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4 relative">
            <Search className="absolute start-3 top-2.5 w-4 h-4 text-slate-500" />
            <Input
              placeholder={t('search_findings')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
            />
          </div>
          <div className="md:col-span-2">
            <Select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
              <option value="all">{t('severity_all')}</option>
              <option value="critical">{t('m08_critical')}</option>
              <option value="high">{t('high')}</option>
              <option value="medium">{t('medium')}</option>
              <option value="low">{t('low')}</option>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">{t('status_all')}</option>
              <option value="open">{t('m08_status_open')}</option>
              <option value="in_progress">{t('m08_status_in_progress')}</option>
              <option value="in_review">{t('m08_status_in_review')}</option>
              <option value="blocked">{t('m08_status_blocked')}</option>
              <option value="closed">{t('m08_status_closed')}</option>
              <option value="dismissed">{t('m08_status_dismissed')}</option>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="all">{t('client_all')}</option>
              {clients.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
            </Select>
          </div>
          <div className="md:col-span-2 flex items-center justify-end">
            <Button variant="ghost" className="text-slate-400 hover:text-white">
              <Filter className="w-4 h-4 mr-2" /> {t('advanced_filters')}
            </Button>
          </div>
        </div>
      </GlassCard>

      {/* Data Table */}
      <GlassCard className="p-0 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900/50 text-slate-400 border-b border-slate-700/50">
            <tr>
              <th className="p-4 font-medium">{t('title')}</th>
              <th className="p-4 font-medium">{t('project')}</th>
              <th className="p-4 font-medium">{t('severity')}</th>
              <th className="p-4 font-medium">{t('status')}</th>
              <th className="p-4 font-medium">{t('owner')}</th>
              <th className="p-4 font-medium">{t('last_updated')}</th>
              <th className="p-4 font-medium text-end">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {filteredData.map(f => (
              <tr
                key={f.id}
                className="hover:bg-slate-800/40 transition-colors cursor-pointer group"
                onClick={() => navigate(`/app/findings/${f.id}`)}
              >
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    <div className="font-medium text-slate-200 group-hover:text-cyan-400 transition-colors uppercase tracking-tight">{f.title}</div>
                    {(user?.role === Role.PM || user?.role === Role.QA || user?.role === Role.SUPER_ADMIN) && (
                    <Badge variant="info" className="text-[10px] py-0.5 px-1 bg-cyan-500/10 text-cyan-400 border-cyan-500/20">{t('m08_manage')}</Badge>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 md:hidden">{getClientName(f.projectId)}</div>
                </td>
                <td className="p-4">
                  <div className="text-slate-300">{getProjectName(f.projectId)}</div>
                  <div className="text-xs text-slate-500">{getClientName(f.projectId)}</div>
                </td>
                <td className="p-4">{getSeverityBadge(f.severity)}</td>
                <td className="p-4">{getStatusBadge(f.status)}</td>
                <td className="p-4 text-slate-300">{f.assignedTo?.name || t('unassigned')}</td>
                <td className="p-4 text-slate-400 text-xs">{f.updatedAt ? new Date(f.updatedAt).toLocaleDateString(i18n.language) : '-'}</td>
                <td className="p-4 text-end" onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-2 opacity-100 md:opacity-85 md:group-hover:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-9 w-9 p-0 rounded-xl border border-slate-700/80 bg-slate-800/80 text-slate-200 shadow-sm hover:border-cyan-500/40 hover:bg-slate-700 hover:text-cyan-300"
                      title={t('m08_view_finding')}
                      aria-label={t('m08_view_finding')}
                      onClick={() => navigate(`/app/findings/${f.id}`)}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-9 w-9 p-0 rounded-xl border border-slate-700/80 bg-slate-800/80 text-slate-200 shadow-sm hover:border-rose-500/40 hover:bg-slate-700 hover:text-rose-300"
                      title={t('m08_delete_finding')}
                      aria-label={t('m08_delete_finding')}
                      onClick={() => handleDeleteFinding(f)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-9 w-9 p-0 rounded-xl border border-slate-700/80 bg-slate-800/80 text-slate-200 shadow-sm hover:border-slate-500/60 hover:bg-slate-700 hover:text-white"
                      title={t('m08_open_finding_details')}
                      aria-label={t('m08_open_finding_details')}
                      onClick={() => navigate(`/app/findings/${f.id}`)}
                    >
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {filteredData.length === 0 && (
              <tr>
                <td colSpan={7} className="p-20 text-center">
                  <div className="flex flex-col items-center justify-center bg-slate-800/20 border border-dashed border-slate-700 rounded-xl py-12">
                    <ShieldAlert className="w-12 h-12 mb-4 text-slate-600 opacity-20" />
                    <h4 className="text-slate-300 font-medium italic">{t('m08_no_findings_display')}</h4>
                    <p className="text-slate-500 text-sm mt-1 max-w-xs mx-auto">{t('m08_no_findings_desc')}</p>
                    {![Role.CLIENT_OWNER, Role.CLIENT_MANAGER, Role.CLIENT_MEMBER].includes(user?.role as Role) && (
                      <Button variant="secondary" size="sm" className="mt-6" onClick={() => setIsModalOpen(true)}>
                        <Plus className="w-4 h-4 mr-2" /> {t('create_finding')}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </GlassCard>

      {/* Create Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={t('m08_create_new_finding')}>
        <form onSubmit={handleCreateFinding} className="space-y-4">
          {/* Project selector — only shown on global page where no projectId prop */}
          {!projectId && (
            <Select
              label={t('project')}
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              required
            >
              <option value="">{t('m08_select_project')}</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}
          <Input name="title" label={t('m08_finding_title')} placeholder={t('m08_finding_placeholder')} required />
          <TextArea name="description" label={t('description')} placeholder={t('m08_finding_details_placeholder')} required />
          <div className="grid grid-cols-2 gap-4">
            <Select name="severity" label={t('severity')} defaultValue="medium">
              <option value="low">{t('low')}</option>
              <option value="medium">{t('medium')}</option>
              <option value="high">{t('high')}</option>
              <option value="critical">{t('m08_critical')}</option>
            </Select>
            <Select name="status" label={t('status')} defaultValue="open">
              <option value="open">{t('m08_status_open')}</option>
              <option value="in_progress">{t('m08_status_in_progress')}</option>
              <option value="in_review">{t('m08_status_in_review')}</option>
              <option value="blocked">{t('m08_status_blocked')}</option>
              <option value="closed">{t('m08_status_closed')}</option>
              <option value="dismissed">{t('m08_status_dismissed')}</option>
            </Select>
          </div>
          {user && [Role.DEV, Role.QA].includes(user.role as Role) ? (
            <Select name="visibility" label={t('m08_visibility')} defaultValue="INTERNAL" disabled>
              <option value="INTERNAL">{t('m08_internal_restricted')}</option>
            </Select>
          ) : (
            <Select name="visibility" label={t('m08_visibility')} defaultValue="INTERNAL">
              <option value="INTERNAL">{t('m08_internal_only')}</option>
              <option value="CLIENT">{t('m08_visible_to_client')}</option>
            </Select>
          )}
          <div className="flex justify-end gap-3 mt-6">
            <Button variant="ghost" onClick={() => setIsModalOpen(false)}>{t('cancel')}</Button>
            <Button type="submit">{t('create_finding')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
