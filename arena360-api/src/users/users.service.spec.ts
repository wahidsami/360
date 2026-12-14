import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../common/prisma.service';
import { EmailService } from '../email/email.service';

describe('UsersService', () => {
  let service: UsersService;

  const prismaMock = {
    org: {
      findFirst: jest.fn(),
    },
    user: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
    },
    clientMember: {
      deleteMany: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    projectMember: {
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const emailServiceMock = {
    sendInvite: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: EmailService, useValue: emailServiceMock },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('merges accessibility preference updates without replacing dashboard preferences', async () => {
    const existing = {
      widgets: [{ id: 'projects', order: 2 }],
      accessibility: { spokenGuidanceEnabled: false, announcements: { navigation: false, completionExports: true } },
      unrelatedPreference: 'preserved',
    };
    const updated = {
      ...existing,
      accessibility: { spokenGuidanceEnabled: true, announcements: { navigation: false, completionExports: false } },
    };
    prismaMock.user.findUnique
      .mockResolvedValueOnce({ dashboardPreferences: existing })
      .mockResolvedValueOnce({ dashboardPreferences: updated });
    prismaMock.user.update.mockResolvedValue({});

    const result = await service.updateDashboardPreferences('user-1', {
      accessibility: { spokenGuidanceEnabled: true, announcements: { completionExports: false } },
    });

    expect(prismaMock.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'user-1' },
      data: { dashboardPreferences: updated },
    }));
    expect(result).toEqual({ widgets: existing.widgets, accessibility: updated.accessibility });
  });
});
