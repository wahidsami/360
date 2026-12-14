import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

describe('inactive account enforcement', () => {
  it('does not validate inactive password credentials', async () => {
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', passwordHash: 'hash', isActive: false }) } } as any;
    const service = new AuthService(prisma, {} as any, {} as any, {} as any);
    await expect(service.validateUser('inactive@example.test', 'secret')).resolves.toBeNull();
  });

  it('rejects inactive accounts during login and two factor completion', async () => {
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', isActive: false, twoFactorEnabled: false }) } } as any;
    const service = new AuthService(prisma, {} as any, {} as any, {} as any);
    await expect(service.login({ id: 'u1' })).rejects.toBeInstanceOf(UnauthorizedException);
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', isActive: false, twoFactorSecret: 'secret' });
    await expect(service.verify2faLogin('challenge', '000000')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an existing JWT when its account has been deactivated', async () => {
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', isActive: false }) } } as any;
    const strategy = new JwtStrategy({ get: () => 'secret' } as any, prisma);
    await expect(strategy.validate({ sub: 'u1' })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
