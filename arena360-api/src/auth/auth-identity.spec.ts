import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

describe('authentication uses one stable User ID', () => {
  const qa = { id: 'qa-a-user-id', email: 'scanner@example.test', name: 'Scanner', role: 'QA', orgId: 'org-1', isActive: true, twoFactorEnabled: false };

  it('places the authenticated User primary key in the login token subject and returned user', async () => {
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue(qa) } } as any;
    const jwt = { sign: jest.fn().mockReturnValue('synthetic-access-token') } as any;
    const service = new AuthService(prisma, jwt, {} as any, {} as any);
    const loginResult = await service.login(qa);

    expect(jwt.sign).toHaveBeenCalledWith({ email: qa.email, sub: qa.id, role: qa.role, orgId: qa.orgId });
    expect(loginResult.user.id).toBe(qa.id);
    expect(loginResult.accessToken).toBe('synthetic-access-token');
  });

  it('loads the JWT subject as the exact authenticated database user', async () => {
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue({ ...qa, clientMemberships: [], projectMemberships: [] }) } } as any;
    const strategy = new JwtStrategy({ get: () => 'test-secret' } as any, prisma);
    const authenticated = await strategy.validate({ sub: qa.id, email: 'stale@example.test', role: 'PM', orgId: 'other-org' });

    expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: qa.id } }));
    expect(authenticated.id).toBe(qa.id);
    expect(authenticated.role).toBe(qa.role);
    expect(authenticated.orgId).toBe(qa.orgId);
  });
});
