import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { StatsService } from './stats.service';
import { Session, SessionStatus } from '../session/entities/session.entity';
import { Message } from '../message/entities/message.entity';
import { CacheService } from '../../common/cache';

describe('StatsService', () => {
  let service: StatsService;
  let mockSessionRepo: Record<string, jest.Mock>;
  let mockMessageRepo: Record<string, jest.Mock>;
  let mockCacheService: Record<string, jest.Mock>;
  let mockQueryBuilder: Record<string, jest.Mock>;

  beforeEach(async () => {
    mockQueryBuilder = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
      getCount: jest.fn().mockResolvedValue(0),
    };

    mockSessionRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
    };

    mockMessageRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
      count: jest.fn().mockResolvedValue(0),
    };

    mockCacheService = {
      setSessionsStats: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatsService,
        {
          provide: getRepositoryToken(Session, 'data'),
          useValue: mockSessionRepo,
        },
        {
          provide: getRepositoryToken(Message, 'data'),
          useValue: mockMessageRepo,
        },
        {
          provide: CacheService,
          useValue: mockCacheService,
        },
      ],
    }).compile();

    service = module.get<StatsService>(StatsService);
  });

  describe('getOverview', () => {
    it('should return overview stats with no data', async () => {
      mockSessionRepo.find.mockResolvedValue([]);
      mockQueryBuilder.getRawMany.mockResolvedValue([]);
      mockMessageRepo.count.mockResolvedValue(0);

      const result = await service.getOverview();

      expect(result.sessions).toEqual({ active: 0, total: 0, byStatus: {} });
      expect(result.messages).toEqual({
        sent: 0,
        received: 0,
        failed: 0,
        today: { sent: 0, received: 0 },
      });
    });

    it('should count sessions by status', async () => {
      mockSessionRepo.find.mockResolvedValue([
        { status: SessionStatus.READY },
        { status: SessionStatus.READY },
        { status: SessionStatus.DISCONNECTED },
      ]);

      const result = await service.getOverview();

      expect(result.sessions.active).toBe(2);
      expect(result.sessions.total).toBe(3);
      expect(result.sessions.byStatus).toEqual({
        [SessionStatus.READY]: 2,
        [SessionStatus.DISCONNECTED]: 1,
      });
    });

    it('should aggregate message counts', async () => {
      mockSessionRepo.find.mockResolvedValue([]);
      mockQueryBuilder.getRawMany
        .mockResolvedValueOnce([
          { direction: 'outgoing', count: '50' },
          { direction: 'incoming', count: '30' },
        ])
        .mockResolvedValueOnce([
          { direction: 'outgoing', count: '5' },
          { direction: 'incoming', count: '3' },
        ]);
      mockMessageRepo.count.mockResolvedValue(2);

      const result = await service.getOverview();

      expect(result.messages.sent).toBe(50);
      expect(result.messages.received).toBe(30);
      expect(result.messages.failed).toBe(2);
      expect(result.messages.today.sent).toBe(5);
      expect(result.messages.today.received).toBe(3);
    });

    it('should cache session stats', async () => {
      mockSessionRepo.find.mockResolvedValue([{ status: SessionStatus.READY }]);

      await service.getOverview();

      expect(mockCacheService.setSessionsStats).toHaveBeenCalledWith({
        active: 1,
        total: 1,
        byStatus: { [SessionStatus.READY]: 1 },
      });
    });
  });

  describe('getMessageStats', () => {
    it('should return message stats for 24h period', async () => {
      mockQueryBuilder.getRawMany.mockResolvedValue([]);
      mockSessionRepo.find.mockResolvedValue([]);

      const result = await service.getMessageStats('24h');

      expect(result).toEqual({
        timeSeries: [],
        byType: {},
        bySession: [],
        topChats: [],
      });
    });

    it('should aggregate message types', async () => {
      mockQueryBuilder.getRawMany
        .mockResolvedValueOnce([]) // time series
        .mockResolvedValueOnce([
          { type: 'text', count: '100' },
          { type: 'image', count: '20' },
          { type: null, count: '5' },
        ])
        .mockResolvedValueOnce([]) // by session
        .mockResolvedValueOnce([]); // top chats

      mockSessionRepo.find.mockResolvedValue([]);

      const result = await service.getMessageStats('7d');

      expect(result.byType).toEqual({ text: 100, image: 20, unknown: 5 });
    });

    it('should aggregate per-session stats', async () => {
      mockQueryBuilder.getRawMany
        .mockResolvedValueOnce([]) // time series
        .mockResolvedValueOnce([]) // by type
        .mockResolvedValueOnce([
          { sessionId: 's1', direction: 'outgoing', count: '10' },
          { sessionId: 's1', direction: 'incoming', count: '8' },
          { sessionId: 's2', direction: 'outgoing', count: '5' },
        ])
        .mockResolvedValueOnce([]); // top chats

      mockSessionRepo.find.mockResolvedValue([
        { id: 's1', name: 'Session 1' },
        { id: 's2', name: 'Session 2' },
      ]);

      const result = await service.getMessageStats('30d');

      expect(result.bySession).toEqual([
        { sessionId: 's1', name: 'Session 1', sent: 10, received: 8 },
        { sessionId: 's2', name: 'Session 2', sent: 5, received: 0 },
      ]);
    });
  });

  describe('getSessionStats', () => {
    it('should throw NotFoundException when session does not exist', async () => {
      mockSessionRepo.findOne.mockResolvedValue(null);

      await expect(service.getSessionStats('nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('should return session stats', async () => {
      mockSessionRepo.findOne.mockResolvedValue({
        id: 's1',
        name: 'Test Session',
        status: SessionStatus.READY,
      });

      mockQueryBuilder.getRawMany
        .mockResolvedValueOnce([
          { direction: 'outgoing', count: '25' },
          { direction: 'incoming', count: '15' },
        ])
        .mockResolvedValueOnce([{ chatId: '123@c.us', count: '10', lastActive: '2024-01-15' }])
        .mockResolvedValueOnce([]); // hourly activity

      mockQueryBuilder.getCount.mockResolvedValue(5);
      mockMessageRepo.count.mockResolvedValue(2);

      const result = await service.getSessionStats('s1');

      expect(result.session).toEqual({
        id: 's1',
        name: 'Test Session',
        status: SessionStatus.READY,
      });
      expect(result.messages.sent).toBe(25);
      expect(result.messages.received).toBe(15);
      expect(result.messages.today).toBe(5);
      expect(result.messages.failed).toBe(2);
      expect(result.topChats).toEqual([{ chatId: '123@c.us', count: 10, lastActive: '2024-01-15' }]);
    });
  });
});
