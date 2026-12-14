import { BadRequestException } from '@nestjs/common';
import { OrgService } from './org.service';

describe('Digital Inclusion Lab organization profile', () => {
  const prisma = { org: { findUnique: jest.fn(), update: jest.fn() } } as any;
  const service = new OrgService(prisma);
  const profile = (url = '') => ({
    en: { name: 'Lab', introduction: '', description: '', purpose: '', bookingProcedure: '', bookingInstructions: '', bookingUrl: url, contact: '', additionalBookingInfo: '', services: [] },
    ar: { name: 'المختبر', introduction: '', description: '', purpose: '', bookingProcedure: '', bookingInstructions: '', bookingUrl: '', contact: '', additionalBookingInfo: '', services: [] },
  });

  beforeEach(() => jest.clearAllMocks());

  it('loads empty organization-scoped content without making up Lab details', async () => {
    prisma.org.findUnique.mockResolvedValue({ digitalInclusionLab: null });
    const data = await service.getDigitalInclusionLab('org-a');
    expect(prisma.org.findUnique).toHaveBeenCalledWith({ where: { id: 'org-a' }, select: { digitalInclusionLab: true } });
    expect(data.en.services).toEqual([]);
    expect(data.en.name).toBe('');
  });

  it('validates booking destinations and preserves both language profiles', async () => {
    const cleaned = (service as any).validateDigitalInclusionLab(profile('https://lab.example/book'));
    expect(cleaned.en.bookingUrl).toBe('https://lab.example/book');
    expect(cleaned.ar.name).toBe('المختبر');
    expect(() => (service as any).validateDigitalInclusionLab(profile('javascript:alert(1)'))).toThrow(BadRequestException);
    expect(() => (service as any).validateDigitalInclusionLab(profile('http://lab.example'))).toThrow(BadRequestException);
  });

  it('saves profile content to the current organization record', async () => {
    prisma.org.update.mockResolvedValue({ digitalInclusionLab: profile() });
    await service.updateDigitalInclusionLab('org-a', profile());
    expect(prisma.org.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'org-a' }, data: { digitalInclusionLab: expect.objectContaining({ en: expect.any(Object), ar: expect.any(Object) }) } }));
  });
});
