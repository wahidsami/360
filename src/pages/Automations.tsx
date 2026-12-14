import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Workflow, Plus, Pencil, Trash2, ToggleLeft, ToggleRight } from 'lucide-react';
import { GlassCard, Button, Input, Label, Modal } from '../components/ui/UIComponents';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useAppDialog } from '../contexts/DialogContext';
import { PermissionGate } from '../components/PermissionGate';
import { Permission } from '../types';
import toast from 'react-hot-toast';

const TRIGGER_ENTITIES = [
  { value: 'TASK', key: 'task' },
  { value: 'FINDING', key: 'finding' },
] as const;

const TRIGGER_EVENTS = [
  { value: 'CREATED', key: 'm08_created' },
  { value: 'UPDATED', key: 'm08_updated' },
  { value: 'STATUS_CHANGED', key: 'm08_status_changed' },
  { value: 'ASSIGNED', key: 'm08_assigned' },
] as const;

export interface AutomationRuleType {
  id: string;
  name: string;
  triggerEntity: string;
  triggerEvent: string;
  triggerConditions: Record<string, any> | null;
  actionType: string;
  actionConfig: Record<string, any>;
  isActive: boolean;
  _count?: { logs: number };
}

const Automations: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { confirm } = useAppDialog();
  const [rules, setRules] = useState<AutomationRuleType[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<AutomationRuleType | null>(null);
  const [form, setForm] = useState({
    name: '',
    triggerEntity: 'TASK',
    triggerEvent: 'ASSIGNED',
    titleTemplate: '{{title}}',
    bodyTemplate: '',
    userIdField: 'assigneeId',
    linkUrlTemplate: '/app/projects/{{projectId}}?tab=tasks',
    isActive: true,
    conditions: [] as { field: string; value: string }[],
  });

  const load = async () => {
    setLoading(true);
    try {
      const list = await api.automation.listRules();
      setRules(list as AutomationRuleType[]);
    } catch (e) {
      console.error('Failed to load automation rules', e);
      toast.error(t('m08_load_rules_failed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditingRule(null);
    setForm({
      name: '',
      triggerEntity: 'TASK',
      triggerEvent: 'ASSIGNED',
      titleTemplate: '{{title}}',
      bodyTemplate: '',
      userIdField: 'assigneeId',
      linkUrlTemplate: '/app/projects/{{projectId}}?tab=tasks',
      isActive: true,
      conditions: [],
    });
    setModalOpen(true);
  };

  const openEdit = (rule: AutomationRuleType) => {
    setEditingRule(rule);
    const config = (rule.actionConfig || {}) as Record<string, any>;
    const cond = rule.triggerConditions as Record<string, any> | null;
    const conditions = cond ? Object.entries(cond).map(([field, value]) => ({ field, value: String(value) })) : [];
    setForm({
      name: rule.name,
      triggerEntity: rule.triggerEntity,
      triggerEvent: rule.triggerEvent,
      titleTemplate: config.titleTemplate ?? '{{title}}',
      bodyTemplate: config.bodyTemplate ?? '',
      userIdField: config.userIdField ?? (rule.triggerEntity === 'FINDING' ? 'assignedToId' : 'assigneeId'),
      linkUrlTemplate: config.linkUrlTemplate ?? '',
      isActive: rule.isActive,
      conditions,
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error(t('m08_rule_required_name'));
      return;
    }
    const triggerConditions = form.conditions.length
      ? form.conditions.reduce((acc, c) => ({ ...acc, [c.field]: c.value }), {} as Record<string, string>)
      : undefined;
    const actionConfig = {
      titleTemplate: form.titleTemplate,
      bodyTemplate: form.bodyTemplate || undefined,
      userIdField: form.userIdField,
      linkUrlTemplate: form.linkUrlTemplate || undefined,
    };
    try {
      if (editingRule) {
        await api.automation.updateRule(editingRule.id, {
          name: form.name,
          triggerEntity: form.triggerEntity,
          triggerEvent: form.triggerEvent,
          triggerConditions,
          actionConfig,
          isActive: form.isActive,
        });
        toast.success(t('m08_rule_updated'));
      } else {
        await api.automation.createRule({
          name: form.name,
          triggerEntity: form.triggerEntity,
          triggerEvent: form.triggerEvent,
          triggerConditions,
          actionType: 'CREATE_NOTIFICATION',
          actionConfig,
          isActive: form.isActive,
        });
        toast.success(t('m08_rule_created'));
      }
      setModalOpen(false);
      load();
    } catch (e: any) {
      toast.error(t('m08_save_rule_failed'));
    }
  };

  const handleDelete = async (id: string) => {
    const shouldDelete = await confirm({
      title: t('m08_delete_rule'),
      message: t('m08_delete_rule_confirm'),
      confirmText: t('delete_btn'),
      tone: 'danger',
    });
    if (!shouldDelete) return;
    try {
      await api.automation.deleteRule(id);
      toast.success(t('m08_rule_deleted'));
      load();
    } catch (e) {
      toast.error(t('m08_delete_rule_failed'));
    }
  };

  const handleToggleActive = async (rule: AutomationRuleType) => {
    try {
      await api.automation.updateRule(rule.id, { isActive: !rule.isActive });
      toast.success(rule.isActive ? t('m08_rule_disabled') : t('m08_rule_enabled'));
      load();
    } catch (e) {
      toast.error(t('m08_update_rule_failed'));
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold font-display text-white flex items-center gap-2">
            <Workflow className="w-8 h-8 text-cyan-500" />
            {t('automations')}
          </h1>
          <p className="text-slate-400 mt-1">{t('m08_rules_change')}</p>
        </div>
        <PermissionGate permission={Permission.MANAGE_PROJECTS}>
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4 mr-2" /> {t('add_rule')}
          </Button>
        </PermissionGate>
      </div>

      {loading ? (
        <p className="text-slate-500 py-8">{t('m08_loading_rules')}</p>
      ) : rules.length === 0 ? (
        <GlassCard className="p-8 text-center">
          <p className="text-slate-500 mb-4">{t('m08_no_rules')}</p>
          <PermissionGate permission={Permission.MANAGE_PROJECTS}>
            <Button variant="secondary" onClick={openCreate}>{t('m08_create_first_rule')}</Button>
          </PermissionGate>
        </GlassCard>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <GlassCard key={rule.id} className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-white">{rule.name}</span>
                  {!rule.isActive && (
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-400">{t('m08_disabled')}</span>
                  )}
                </div>
                <p className="text-sm text-slate-400 mt-0.5">
                  {t('m08_when')} <strong>{rule.triggerEntity === 'TASK' ? t('task') : t('finding')}</strong> {t('m08_trigger_is')} <strong>{t(`m08_${rule.triggerEvent.toLowerCase()}`)}</strong>
                  {rule._count != null && rule._count.logs > 0 && (
                    <span className="ms-2 text-slate-500">· {rule._count.logs} {t('m08_runs')}</span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleActive(rule)}
                  className="p-2 text-slate-400 hover:text-cyan-400"
                  title={rule.isActive ? t('m08_disable') : t('m08_enable')}
                >
                  {rule.isActive ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                </button>
                <PermissionGate permission={Permission.MANAGE_PROJECTS}>
                  <button type="button" onClick={() => openEdit(rule)} className="p-2 text-slate-400 hover:text-cyan-400">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => handleDelete(rule.id)} className="p-2 text-slate-400 hover:text-rose-400">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </PermissionGate>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRule ? t('edit_rule') : t('add_rule')}
      >
        <div className="space-y-4">
          <div>
            <Label>{t('m08_name')}</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder={t('m08_assignment_rule_example')}
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>{t('m08_entity')}</Label>
              <select
                value={form.triggerEntity}
                onChange={(e) => setForm(f => ({ ...f, triggerEntity: e.target.value, userIdField: e.target.value === 'FINDING' ? 'assignedToId' : 'assigneeId' }))}
                className="mt-1 w-full rounded-lg bg-slate-800 border border-slate-600 text-slate-200 px-3 py-2"
              >
                {TRIGGER_ENTITIES.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
              </select>
            </div>
            <div>
              <Label>{t('m08_event')}</Label>
              <select
                value={form.triggerEvent}
                onChange={(e) => setForm(f => ({ ...f, triggerEvent: e.target.value }))}
                className="mt-1 w-full rounded-lg bg-slate-800 border border-slate-600 text-slate-200 px-3 py-2"
              >
                {TRIGGER_EVENTS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
              </select>
            </div>
          </div>
          <div>
            <Label>{t('m08_title_template')}</Label>
            <Input
              value={form.titleTemplate}
              onChange={(e) => setForm(f => ({ ...f, titleTemplate: e.target.value }))}
              placeholder="{{title}}"
              className="mt-1"
            />
          </div>
          <div>
            <Label>{t('m08_body_template_optional')}</Label>
            <Input
              value={form.bodyTemplate}
              onChange={(e) => setForm(f => ({ ...f, bodyTemplate: e.target.value }))}
              placeholder={t('m08_body_template_example')}
              className="mt-1"
            />
          </div>
          <div>
            <Label>{t('m08_conditions')}</Label>
            <div className="mt-1 space-y-2">
              {form.conditions.map((c, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <Input
                    value={c.field}
                    onChange={(e) => setForm(f => ({
                      ...f,
                      conditions: f.conditions.map((cc, j) => j === i ? { ...cc, field: e.target.value } : cc),
                    }))}
                    placeholder={t('m08_field_example')}
                    className="flex-1"
                  />
                  <Input
                    value={c.value}
                    onChange={(e) => setForm(f => ({
                      ...f,
                      conditions: f.conditions.map((cc, j) => j === i ? { ...cc, value: e.target.value } : cc),
                    }))}
                    placeholder={t('m08_value')}
                    className="flex-1"
                  />
                  <button type="button" onClick={() => setForm(f => ({ ...f, conditions: f.conditions.filter((_, j) => j !== i) }))} className="text-rose-400 hover:text-rose-300 p-1">×</button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setForm(f => ({ ...f, conditions: [...f.conditions, { field: '', value: '' }] }))}>
                + {t('m08_add_condition')}
              </Button>
            </div>
          </div>
          <div>
            <Label>{t('m08_user_id_field')}</Label>
            <Input
              value={form.userIdField}
              onChange={(e) => setForm(f => ({ ...f, userIdField: e.target.value }))}
              className="mt-1"
            />
          </div>
          <div>
            <Label>{t('m08_link_template_optional')}</Label>
            <Input
              value={form.linkUrlTemplate}
              onChange={(e) => setForm(f => ({ ...f, linkUrlTemplate: e.target.value }))}
              placeholder="/app/projects/{{projectId}}?tab=tasks"
              className="mt-1"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isActive"
              checked={form.isActive}
              onChange={(e) => setForm(f => ({ ...f, isActive: e.target.checked }))}
              className="rounded border-slate-600"
            />
            <Label htmlFor="isActive">{t('m08_active')}</Label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>{t('cancel')}</Button>
            <Button onClick={handleSubmit}>{editingRule ? t('save') : t('add_rule')}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Automations;
