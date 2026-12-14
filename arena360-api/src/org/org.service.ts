import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { SSOProvider } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

export interface CreateOrgDto {
  name: string;
  slug: string;
  plan?: string;
  maxUsers?: number;
  maxProjects?: number;
  maxStorageMB?: number;
}

export type DigitalInclusionLabProfile = {
  en: { name: string; introduction: string; description: string; purpose: string; bookingProcedure: string; bookingInstructions: string; bookingUrl: string; contact: string; additionalBookingInfo: string; services: Array<{ id: string; name: string; shortDescription: string; description: string; sortOrder: number; active: boolean }> };
  ar: { name: string; introduction: string; description: string; purpose: string; bookingProcedure: string; bookingInstructions: string; bookingUrl: string; contact: string; additionalBookingInfo: string; services: Array<{ id: string; name: string; shortDescription: string; description: string; sortOrder: number; active: boolean }> };
};

const emptyLabProfile = (): DigitalInclusionLabProfile => ({
  en: { name: '', introduction: '', description: '', purpose: '', bookingProcedure: '', bookingInstructions: '', bookingUrl: '', contact: '', additionalBookingInfo: '', services: [] },
  ar: { name: '', introduction: '', description: '', purpose: '', bookingProcedure: '', bookingInstructions: '', bookingUrl: '', contact: '', additionalBookingInfo: '', services: [] },
});

@Injectable()
export class OrgService {
  constructor(private readonly prisma: PrismaService) {}

  async createOrg(dto: CreateOrgDto) {
    const slug = dto.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'org';
    const existing = await this.prisma.org.findUnique({ where: { slug } });
    if (existing) throw new ConflictException('Organization slug already in use');
    return this.prisma.org.create({
      data: {
        name: dto.name.trim(),
        slug,
        plan: dto.plan ?? 'FREE',
        maxUsers: dto.maxUsers ?? 50,
        maxProjects: dto.maxProjects ?? 100,
        maxStorageMB: dto.maxStorageMB ?? 5000,
      },
    });
  }

  async getOrg(orgId: string) {
    const org = await this.prisma.org.findUnique({
      where: { id: orgId },
    });
    if (!org) throw new NotFoundException('Organization not found');
    return org;
  }

  async getDigitalInclusionLab(orgId: string) {
    const org = await this.prisma.org.findUnique({ where: { id: orgId }, select: { digitalInclusionLab: true } });
    if (!org) throw new NotFoundException('Organization not found');
    return org.digitalInclusionLab || emptyLabProfile();
  }

  async updateDigitalInclusionLab(orgId: string, value: unknown) {
    const profile = this.validateDigitalInclusionLab(value);
    return this.prisma.org.update({ where: { id: orgId }, data: { digitalInclusionLab: profile as any }, select: { digitalInclusionLab: true } }).then((result) => result.digitalInclusionLab);
  }

  private validateDigitalInclusionLab(value: unknown): DigitalInclusionLabProfile {
    if (!value || typeof value !== 'object') throw new BadRequestException('Invalid Lab profile');
    const input = value as Record<string, any>;
    const output = emptyLabProfile();
    for (const language of ['en', 'ar'] as const) {
      const section = input[language];
      if (!section || typeof section !== 'object' || !Array.isArray(section.services)) throw new BadRequestException('Both English and Arabic Lab profile sections are required');
      for (const key of ['name', 'introduction', 'description', 'purpose', 'bookingProcedure', 'bookingInstructions', 'bookingUrl', 'contact', 'additionalBookingInfo']) {
        if (typeof section[key] !== 'string') throw new BadRequestException(`Invalid Lab profile field: ${key}`);
        (output[language] as any)[key] = section[key].trim();
      }
      if (section.bookingUrl) {
        let url: URL;
        try { url = new URL(section.bookingUrl); } catch { throw new BadRequestException('Booking URL must be a valid HTTPS URL'); }
        if (url.protocol !== 'https:' || url.username || url.password) throw new BadRequestException('Booking URL must use HTTPS and cannot contain embedded credentials');
      }
      output[language].services = section.services.map((service: any) => {
        if (!service || typeof service.name !== 'string' || typeof service.shortDescription !== 'string' || typeof service.description !== 'string' || !Number.isInteger(service.sortOrder) || typeof service.active !== 'boolean') throw new BadRequestException('Invalid Lab service');
        return { id: typeof service.id === 'string' ? service.id : '', name: service.name.trim(), shortDescription: service.shortDescription.trim(), description: service.description.trim(), sortOrder: service.sortOrder, active: service.active };
      });
    }
    return output;
  }

  async updateOrg(orgId: string, data: { name?: string; slug?: string; plan?: string; logo?: string; primaryColor?: string; accentColor?: string; maxUsers?: number; maxProjects?: number; maxStorageMB?: number }) {
    await this.getOrg(orgId);
    return this.prisma.org.update({
      where: { id: orgId },
      data: {
        ...(data.name != null && { name: data.name }),
        ...(data.slug != null && { slug: data.slug }),
        ...(data.plan != null && { plan: data.plan }),
        ...(data.logo != null && { logo: data.logo }),
        ...(data.primaryColor != null && { primaryColor: data.primaryColor }),
        ...(data.accentColor != null && { accentColor: data.accentColor }),
        ...(data.maxUsers != null && { maxUsers: data.maxUsers }),
        ...(data.maxProjects != null && { maxProjects: data.maxProjects }),
        ...(data.maxStorageMB != null && { maxStorageMB: data.maxStorageMB }),
      },
    });
  }

  async getUsage(orgId: string) {
    await this.getOrg(orgId);
    const [userCount, projectCount] = await Promise.all([
      this.prisma.user.count({ where: { orgId } }),
      this.prisma.project.count({ where: { orgId, deletedAt: null } }),
    ]);
    const fileAssets = await this.prisma.fileAsset.findMany({
      where: { orgId },
      select: { sizeBytes: true },
    });
    const storageUsedBytes = fileAssets.reduce((sum, f) => sum + f.sizeBytes, 0);
    return {
      users: userCount,
      projects: projectCount,
      storageUsedBytes,
      storageUsedMB: Math.round(storageUsedBytes / (1024 * 1024) * 100) / 100,
    };
  }

  async getSsoConfigs(orgId: string) {
    await this.getOrg(orgId);
    const list = await this.prisma.sSOConfig.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
    });
    return list.map((c) => ({
      id: c.id,
      provider: c.provider,
      name: c.name,
      enabled: c.enabled,
      clientId: c.clientId,
      clientSecret: c.clientSecret ? '••••••••' : null,
      issuer: c.issuer,
      entryPoint: c.entryPoint,
      cert: c.cert ? '(set)' : null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
  }

  async createSsoConfig(
    orgId: string,
    data: {
      provider: SSOProvider;
      name: string;
      enabled?: boolean;
      clientId?: string;
      clientSecret?: string;
      issuer?: string;
      entryPoint?: string;
      cert?: string;
    },
  ) {
    await this.getOrg(orgId);
    return this.prisma.sSOConfig.create({
      data: {
        orgId,
        provider: data.provider,
        name: data.name,
        enabled: data.enabled ?? true,
        clientId: data.clientId ?? null,
        clientSecret: data.clientSecret ?? null,
        issuer: data.issuer ?? null,
        entryPoint: data.entryPoint ?? null,
        cert: data.cert ?? null,
      },
    });
  }

  async updateSsoConfig(
    orgId: string,
    id: string,
    data: {
      name?: string;
      enabled?: boolean;
      clientId?: string;
      clientSecret?: string;
      issuer?: string;
      entryPoint?: string;
      cert?: string;
    },
  ) {
    await this.getOrg(orgId);
    const existing = await this.prisma.sSOConfig.findFirst({
      where: { id, orgId },
    });
    if (!existing) throw new NotFoundException('SSO config not found');
    const update: Record<string, unknown> = {};
    if (data.name != null) update.name = data.name;
    if (data.enabled != null) update.enabled = data.enabled;
    if (data.clientId != null) update.clientId = data.clientId;
    if (data.clientSecret != null) update.clientSecret = data.clientSecret;
    if (data.issuer != null) update.issuer = data.issuer;
    if (data.entryPoint != null) update.entryPoint = data.entryPoint;
    if (data.cert != null) update.cert = data.cert;
    return this.prisma.sSOConfig.update({
      where: { id },
      data: update,
    });
  }

  async deleteSsoConfig(orgId: string, id: string) {
    await this.getOrg(orgId);
    const existing = await this.prisma.sSOConfig.findFirst({
      where: { id, orgId },
    });
    if (!existing) throw new NotFoundException('SSO config not found');
    return this.prisma.sSOConfig.delete({ where: { id } });
  }

  async getOnboardingStatus(orgId: string) {
    const org = await this.prisma.org.findUnique({
      where: { id: orgId },
      select: {
        name: true,
        slug: true,
        onboardingDismissedAt: true,
      },
    });
    if (!org) throw new NotFoundException('Organization not found');
    const [projectCount, userCount, inviteCount] = await Promise.all([
      this.prisma.project.count({ where: { orgId, deletedAt: null } }),
      this.prisma.user.count({ where: { orgId } }),
      this.prisma.userInvite.count({ where: { user: { orgId } } }),
    ]);
    const steps = {
      profile: !!(org.slug && org.name?.trim()),
      firstProject: projectCount >= 1,
      inviteMember: userCount >= 2 || inviteCount >= 1,
    };
    const completed =
      !!org.onboardingDismissedAt || (steps.profile && steps.firstProject && steps.inviteMember);
    return { completed, steps };
  }

  async dismissOnboarding(orgId: string) {
    await this.getOrg(orgId);
    return this.prisma.org.update({
      where: { id: orgId },
      data: { onboardingDismissedAt: new Date() },
      select: { id: true, onboardingDismissedAt: true },
    });
  }

  /** Public: branding and SSO availability for login page (no auth). */
  async getPublicOrgBySlug(slug: string) {
    const org = await this.prisma.org.findUnique({
      where: { slug: slug.trim().toLowerCase() },
      select: { id: true, name: true, slug: true, logo: true, primaryColor: true, accentColor: true },
    });
    if (!org) return null;
    const configs = await this.prisma.sSOConfig.findMany({
      where: { orgId: org.id, enabled: true },
      select: { provider: true },
    });
    const sso = {
      saml: configs.some((c) => c.provider === SSOProvider.SAML),
      google: configs.some((c) => c.provider === SSOProvider.GOOGLE),
    };
    return {
      name: org.name,
      logo: org.logo,
      primaryColor: org.primaryColor,
      accentColor: org.accentColor,
      slug: org.slug,
      sso,
    };
  }
}
