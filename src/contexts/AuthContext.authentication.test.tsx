import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_SESSION_INVALIDATED_EVENT } from '../services/api';
import { AuthProvider, useAuth } from './AuthContext';

const apiMock = vi.hoisted(() => ({ me: vi.fn(), login: vi.fn(), verify2faLogin: vi.fn(), signupOrg: vi.fn(), demoLogin: vi.fn() }));
vi.mock('../services/api', () => ({
  AUTH_SESSION_INVALIDATED_EVENT: 'arena360:auth-session-invalidated',
  api: { auth: apiMock },
}));

function AuthHarness() {
  const { user, login, logout, sessionExpired } = useAuth();
  return <div>
    <output data-testid="identity">{user?.id || 'signed-out'}</output>
    <output data-testid="session-state">{sessionExpired ? 'expired' : 'normal'}</output>
    <button onClick={() => void login('qa-b@example.test', 'password')}>Sign in QA-B</button>
    <button onClick={logout}>Sign out</button>
  </div>;
}

describe('AuthContext identity lifecycle', () => {
  beforeEach(() => {
    localStorage.clear();
    apiMock.me.mockResolvedValue(null);
    apiMock.login.mockImplementation(async () => {
      localStorage.setItem('auth_token', 'token-qa-b');
      return { user: { id: 'qa-b-user-id', name: 'QA B', role: 'QA' }, token: 'token-qa-b' };
    });
  });

  it('uses the profile returned by successful /auth/me bootstrap', async () => {
    apiMock.me.mockResolvedValue({ id: 'admin-1', name: 'Admin', role: 'SUPER_ADMIN' });
    render(<AuthProvider><AuthHarness /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('identity').textContent).toBe('admin-1'));
  });

  it('drops an in-memory identity when the API invalidates its session', async () => {
    apiMock.me.mockResolvedValue({ id: 'qa-a-user-id', name: 'QA A', role: 'QA' });
    localStorage.setItem('auth_token', 'token-qa-a');
    render(<AuthProvider><AuthHarness /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('identity').textContent).toBe('qa-a-user-id'));

    localStorage.removeItem('auth_token');
    window.dispatchEvent(new Event(AUTH_SESSION_INVALIDATED_EVENT));
    await waitFor(() => expect(screen.getByTestId('identity').textContent).toBe('signed-out'));
    expect(screen.getByTestId('session-state').textContent).toBe('expired');
  });

  it('clears QA-A on logout and starts a clean authenticated session as QA-B', async () => {
    apiMock.me.mockResolvedValue({ id: 'qa-a-user-id', name: 'QA A', role: 'QA' });
    localStorage.setItem('auth_token', 'token-qa-a');
    render(<AuthProvider><AuthHarness /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('identity').textContent).toBe('qa-a-user-id'));

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByTestId('identity').textContent).toBe('signed-out');
    expect(localStorage.getItem('auth_token')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in QA-B' }));
    await waitFor(() => expect(screen.getByTestId('identity').textContent).toBe('qa-b-user-id'));
    expect(screen.getByTestId('session-state').textContent).toBe('normal');
  });

  it('revalidates a different account token from another tab before showing that identity', async () => {
    apiMock.me.mockResolvedValueOnce({ id: 'qa-a-user-id', name: 'QA A', role: 'QA' });
    localStorage.setItem('auth_token', 'token-qa-a');
    render(<AuthProvider><AuthHarness /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('identity').textContent).toBe('qa-a-user-id'));
    apiMock.me.mockResolvedValueOnce({ id: 'qa-b-user-id', name: 'QA B', role: 'QA' });
    localStorage.setItem('auth_token', 'token-qa-b');

    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'auth_token', oldValue: 'token-qa-a', newValue: 'token-qa-b' })));
    expect(screen.getByTestId('identity').textContent).toBe('signed-out');
    await waitFor(() => expect(screen.getByTestId('identity').textContent).toBe('qa-b-user-id'));
  });
});
