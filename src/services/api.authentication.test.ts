import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, AUTH_SESSION_INVALIDATED_EVENT } from './api';

function response(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body == null ? '' : JSON.stringify(body),
  };
}

describe('authenticated API session lifecycle', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stores a successful login token and loads the same identity through /auth/me', async () => {
    const user = { id: 'admin-1', name: 'Admin', role: 'SUPER_ADMIN' };
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(response(200, { accessToken: 'token-admin', user }) as Response);
    fetchMock.mockResolvedValueOnce(response(200, { user }) as Response);

    await expect(api.auth.login('admin@example.test', 'password')).resolves.toMatchObject({ user, token: 'token-admin' });
    expect(localStorage.getItem('auth_token')).toBe('token-admin');
    await expect(api.auth.me()).resolves.toEqual(user);
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({ Authorization: 'Bearer token-admin' });
  });

  it('clears a rejected bootstrap token and announces session invalidation without returning a cached user', async () => {
    localStorage.setItem('auth_token', 'expired-token');
    localStorage.setItem('nebula_auth_token', 'old-demo-session');
    const invalidated = vi.fn();
    window.addEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidated);
    vi.mocked(fetch).mockResolvedValueOnce(response(401, { message: 'Unauthorized' }) as Response);

    await expect(api.auth.me()).resolves.toBeNull();
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('nebula_auth_token')).toBeNull();
    expect(invalidated).toHaveBeenCalledTimes(1);
    window.removeEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidated);
  });

  it('rejects an authenticated task action when the server rejects the current token', async () => {
    localStorage.setItem('auth_token', 'invalid-token');
    vi.mocked(fetch).mockResolvedValueOnce(response(401, { message: 'Unauthorized' }) as Response);
    await expect(api.tasks.resolveAssignmentNotification('task-1')).rejects.toThrow('Unauthorized');
    expect(localStorage.getItem('auth_token')).toBeNull();
  });

  it('does not invalidate a newer account token when an older request returns 401 late', async () => {
    localStorage.setItem('auth_token', 'token-qa-a');
    const invalidated = vi.fn();
    window.addEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidated);
    let resolveResponse!: (value: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise<Response>((resolve) => { resolveResponse = resolve; }));
    const pendingProfile = api.auth.me();
    localStorage.setItem('auth_token', 'token-qa-b');
    resolveResponse(response(401, { message: 'Unauthorized' }) as Response);

    await expect(pendingProfile).resolves.toBeNull();
    expect(localStorage.getItem('auth_token')).toBe('token-qa-b');
    expect(invalidated).not.toHaveBeenCalled();
    window.removeEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidated);
  });
});
