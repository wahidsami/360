import 'reflect-metadata';
import { GlobalRole } from '@prisma/client';
import { ROLES_KEY } from '../auth/roles.decorator';
import { OrgController } from './org.controller';

describe('Digital Inclusion Lab controller access', () => {
  it('allows authenticated organization readers and restricts profile updates to Super Admin', () => {
    expect(Reflect.getMetadata(ROLES_KEY, OrgController.prototype.getDigitalInclusionLab)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, OrgController.prototype.updateDigitalInclusionLab)).toEqual([GlobalRole.SUPER_ADMIN]);
  });
});
