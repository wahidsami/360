import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/services/i18n';
import { syncDocumentLocale } from '@/services/documentLocale';
import { OverviewTab } from './OverviewTab';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'qa-1', role: 'PM' } }) }));

describe('Project overview task preview runtime', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
    syncDocumentLocale('en');
  });

  it('renders an active task without calling the task object as a translation function', () => {
    render(
      <OverviewTab
        project={{ id: 'project-1', name: 'QA project', status: 'active' } as any}
        stats={{ taskCount: 1, completedTasks: 0, overdueTasks: 0, milestoneCount: 0, completedMilestones: 0, atRiskMilestones: 0, findingCount: 0, unresolvedFindings: 0 }}
        tasks={[{ id: 'task-1', title: 'Review the report', status: 'in_progress' }]}
      />,
    );

    expect(screen.getByText('Review the report')).toBeTruthy();
    expect(screen.getByText('No due date')).toBeTruthy();
  });
});
