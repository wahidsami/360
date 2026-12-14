import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Plus, Search, Archive, Folder, Trash2, Eye, Pencil } from 'lucide-react';
import { Project, Client, Permission } from '../types';
import { api } from '../services/api';
import { GlassCard, Button, Badge, Input, Select } from '../components/ui/UIComponents';
import { PermissionGate } from '../components/PermissionGate';
import { useAppDialog } from '../contexts/DialogContext';

export const ProjectsList: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { confirm } = useAppDialog();
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Record<string, string>>({});
  const [filteredProjects, setFilteredProjects] = useState<Project[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    filterProjects();
  }, [searchTerm, statusFilter, projects]);

  const loadData = async () => {
    setLoading(true);
    const [pList, cList] = await Promise.all([
      api.projects.list(),
      api.clients.list()
    ]);

    // Map client IDs to names
    const clientMap: Record<string, string> = {};
    cList.forEach(c => clientMap[c.id] = c.name);

    setClients(clientMap);
    setProjects(pList);
    setLoading(false);
  };

  const filterProjects = () => {
    let result = projects;
    if (searchTerm) {
      result = result.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));
    }
    if (statusFilter !== 'all') {
      result = result.filter(p => p.status === statusFilter);
    } else {
      result = result.filter(p => p.status !== 'archived');
    }
    setFilteredProjects(result);
  };

  const projectStatusLabel = (status: Project['status']) =>
    t(`status_${status}`, { defaultValue: t(status, { defaultValue: status.replace(/_/g, ' ') }) });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display text-white">{t('projects')}</h1>
          <p className="text-slate-400">{t('projects_subtitle')}</p>
        </div>
        <PermissionGate permission={Permission.MANAGE_PROJECTS}>
          <Button type="button" onClick={() => navigate('new')} className="shadow-lg shadow-cyan-500/20">
            <Plus className="w-4 h-4 mr-2" /> {t('add_project')}
          </Button>
        </PermissionGate>
      </div>

      <GlassCard className="p-4">
        <div className="flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 w-5 h-5 text-slate-500 rtl:right-3 rtl:left-auto" />
            <Input
              aria-label={t('search_projects')}
              placeholder={t('search')}
              className="pl-10 rtl:pr-10"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Select aria-label={t('filter_by_status')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="all">{t('all_statuses')}</option>
            <option value="planning">{t('planning')}</option>
            <option value="in_progress">{t('in_progress')}</option>
            <option value="testing">{t('testing')}</option>
            <option value="deployed">{t('deployed')}</option>
            <option value="on_hold">{t('on_hold')}</option>
            <option value="completed">{t('completed')}</option>
            <option value="maintenance">{t('maintenance')}</option>
            <option value="archived">{t('archived')}</option>
          </Select>
        </div>
      </GlassCard>

      <GlassCard className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{t('projects')}</caption>
            <thead>
              <tr className="border-b border-slate-700/50 text-slate-400 text-sm">
                <th scope="col" className="p-6 font-medium">{t('project_name')}</th>
                <th scope="col" className="p-6 font-medium">{t('client_name')}</th>
                <th scope="col" className="p-6 font-medium">{t('status')}</th>
                <th scope="col" className="p-6 font-medium">{t('health')}</th>
                <th scope="col" className="p-6 font-medium">{t('progress')}</th>
                <th scope="col" className="p-6 font-medium">{t('deadline')}</th>
                <th scope="col" className="p-6 font-medium text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr><td colSpan={7} role="status" aria-live="polite" className="p-8 text-center text-slate-500">{t('retrieving_mission_data')}</td></tr>
              ) : filteredProjects.length === 0 ? (
                <tr><td colSpan={7} role="status" className="p-8 text-center text-slate-500">{t('no_projects_found')}</td></tr>
              ) : (
                filteredProjects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/30 transition-colors group">
                    <td className="p-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-cyan-900/20 text-cyan-400 flex items-center justify-center">
                          <Folder className="w-5 h-5" />
                        </div>
                        <Link to={`/app/projects/${p.id}`} className="font-medium text-slate-200 underline-offset-4 hover:underline focus-visible:underline">{p.name}</Link>
                      </div>
                    </td>
                    <td className="p-6 text-slate-400">{clients[p.clientId] || t('unknown')}</td>
                    <td className="p-6"><Badge variant="neutral">{projectStatusLabel(p.status)}</Badge></td>
                    <td className="p-6">
                      <Badge variant={p.health === 'good' ? 'success' : p.health === 'at-risk' ? 'warning' : 'danger'}>
                        {t(p.health).toUpperCase()}
                      </Badge>
                    </td>
                    <td className="p-6">
                      <div className="w-full bg-slate-800 rounded-full h-1.5 w-24">
                        <div className="bg-cyan-500 h-1.5 rounded-full" style={{ width: `${p.progress}%` }} />
                      </div>
                      <span className="text-xs text-slate-500 mt-1 block">{p.progress}%</span>
                    </td>
                    <td className="p-6 text-slate-400 text-sm">{p.deadline || (p as any).endDate}</td>
                    <td className="p-6 text-right">
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="ghost" size="sm" aria-label={`${t('view_project')}: ${p.name}`} onClick={() => navigate(`/app/projects/${p.id}`)}>
                          <Eye className="w-4 h-4 text-slate-400 hover:text-cyan-400" />
                        </Button>
                        <PermissionGate permission={Permission.MANAGE_PROJECTS}>
                          <Button type="button" variant="ghost" size="sm" aria-label={`${t('edit_project')}: ${p.name}`} onClick={() => navigate(`${p.id}/edit`)}>
                            <Pencil className="w-4 h-4 text-slate-400 hover:text-[hsl(var(--brand-warning))]" />
                          </Button>
                          <Button type="button" variant="ghost" size="sm" aria-label={`${t('delete')}: ${p.name}`} onClick={async () => {
                            const shouldDelete = await confirm({
                              title: 'Delete Project',
                              message: 'Are you sure you want to completely delete this project?',
                              confirmText: 'Delete',
                              tone: 'danger',
                            });
                            if (!shouldDelete) return;
                            await api.projects.delete(p.id);
                            loadData();
                          }}>
                            <Trash2 className="w-4 h-4 text-slate-400 hover:text-red-400" />
                          </Button>
                        </PermissionGate>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
};
