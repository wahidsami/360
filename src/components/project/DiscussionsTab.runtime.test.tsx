import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { socketHandlers, socket, apiMock } = vi.hoisted(() => {
  const handlers: Record<string, (...args: any[]) => void> = {};
  const fakeSocket = {
    on: vi.fn((event: string, handler: (...args: any[]) => void) => { handlers[event] = handler; }),
    emit: vi.fn((event: string, ...args: any[]) => {
      if (event === 'project-discussions:join') args[1]?.({ ok: true });
    }),
    disconnect: vi.fn(),
  };
  return {
    socketHandlers: handlers,
    socket: fakeSocket,
    apiMock: { projects: { getDiscussions: vi.fn() } },
  };
});

vi.mock('socket.io-client', () => ({ io: vi.fn(() => socket) }));
vi.mock('@/services/api', () => ({ api: apiMock }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'qa-1', name: 'QA' } }) }));
vi.mock('@/contexts/DialogContext', () => ({ useAppDialog: () => ({ confirm: vi.fn().mockResolvedValue(false) }) }));

import { DiscussionsTab } from './DiscussionsTab';

describe('Project Discussions runtime catch-up', () => {
  beforeEach(() => {
    localStorage.setItem('auth_token', 'test-only-token');
    apiMock.projects.getDiscussions.mockResolvedValue([]);
  });

  afterEach(() => localStorage.removeItem('auth_token'));

  it('refreshes project discussions after the authenticated socket joins', async () => {
    render(
      <DiscussionsTab
        projectId="project-1"
        discussions={[]}
        onCreateThread={vi.fn().mockResolvedValue(undefined)}
        onDeleteThread={vi.fn().mockResolvedValue(undefined)}
        onGetReplies={vi.fn().mockResolvedValue([])}
        onCreateReply={vi.fn().mockResolvedValue(undefined)}
        onDeleteReply={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    socketHandlers.connect?.();
    await waitFor(() => expect(apiMock.projects.getDiscussions).toHaveBeenCalledWith('project-1'));
  });
});
