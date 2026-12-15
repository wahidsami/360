import { NotificationsService } from './notifications.service';

describe('authenticated notification identity scope', () => {
  const prisma = { notification: { findMany: jest.fn(), count: jest.fn() } } as any;
  const service = new NotificationsService(prisma, {} as any, {} as any);

  beforeEach(() => jest.clearAllMocks());

  it('uses the authenticated recipient for notification listing and unread count', async () => {
    prisma.notification.findMany.mockResolvedValue([]);
    prisma.notification.count.mockResolvedValue(0);
    await service.findAllForUser('qa-a-user-id', false, 50);
    await service.findAllForUser('qa-b-user-id', true, 50);
    await service.getUnreadCount('qa-a-user-id');

    expect(prisma.notification.findMany.mock.calls[0][0]).toMatchObject({ where: { userId: 'qa-a-user-id' }, take: 50 });
    expect(prisma.notification.findMany.mock.calls[1][0]).toMatchObject({ where: { userId: 'qa-b-user-id', readAt: null }, take: 50 });
    expect(prisma.notification.count).toHaveBeenCalledWith({ where: { userId: 'qa-a-user-id', readAt: null } });
  });
});
