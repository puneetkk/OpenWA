import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuditService } from './audit.service';
import { AuditLog, AuditAction, AuditSeverity } from './entities/audit-log.entity';
import { Between } from 'typeorm';
import { ApiKey } from '../auth/entities/api-key.entity';

describe('AuditService', () => {
  let service: AuditService;
  let mockRepository: Record<string, jest.Mock>;

  beforeEach(async () => {
    mockRepository = {
      create: jest
        .fn()
        .mockImplementation((data: Partial<AuditLog>): AuditLog => ({ id: 'audit-1', ...data }) as AuditLog),
      save: jest.fn().mockImplementation((entity: AuditLog): Promise<AuditLog> => Promise.resolve(entity)),
      find: jest.fn().mockResolvedValue([]),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
      delete: jest.fn().mockResolvedValue({ affected: 0 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        {
          provide: getRepositoryToken(AuditLog, 'main'),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<AuditService>(AuditService);
  });

  describe('log', () => {
    it('should create and save an audit log entry', async () => {
      const context = {
        ipAddress: '192.168.1.1',
        method: 'POST',
        path: '/api/sessions',
        statusCode: 201,
      };

      const result = await service.log(AuditAction.SESSION_CREATED, context, AuditSeverity.INFO);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.SESSION_CREATED,
          severity: AuditSeverity.INFO,
          ipAddress: '192.168.1.1',
          method: 'POST',
          path: '/api/sessions',
          statusCode: 201,
        }),
      );
      expect(mockRepository.save).toHaveBeenCalled();
      expect(result.action).toBe(AuditAction.SESSION_CREATED);
    });

    it('should handle missing context fields with null', async () => {
      await service.log(AuditAction.API_KEY_CREATED);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKeyId: null,
          apiKeyName: null,
          sessionId: null,
          sessionName: null,
          ipAddress: null,
          userAgent: null,
          method: null,
          path: null,
          statusCode: null,
          metadata: null,
          errorMessage: null,
        }),
      );
    });

    it('should include API key info when provided', async () => {
      const apiKey = { id: 'key-1', name: 'Test Key' } as ApiKey;
      await service.log(AuditAction.API_KEY_USED, { apiKey });

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKeyId: 'key-1',
          apiKeyName: 'Test Key',
        }),
      );
    });
  });

  describe('logInfo', () => {
    it('should log with INFO severity', async () => {
      await service.logInfo(AuditAction.SESSION_STARTED, { sessionId: 's1' });

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: AuditSeverity.INFO,
          sessionId: 's1',
        }),
      );
    });
  });

  describe('logWarn', () => {
    it('should log with WARN severity', async () => {
      await service.logWarn(AuditAction.API_KEY_AUTH_FAILED);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: AuditSeverity.WARN,
        }),
      );
    });
  });

  describe('logError', () => {
    it('should log with ERROR severity', async () => {
      await service.logError(AuditAction.MESSAGE_FAILED, {
        errorMessage: 'Connection timeout',
      });

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          severity: AuditSeverity.ERROR,
          errorMessage: 'Connection timeout',
        }),
      );
    });
  });

  describe('findAll', () => {
    it('should return paginated results with defaults', async () => {
      const mockData: AuditLog[] = [{ id: '1' } as AuditLog];
      mockRepository.findAndCount.mockResolvedValue([mockData, 1]);

      const result = await service.findAll();

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: {},
        order: { createdAt: 'DESC' },
        take: 50,
        skip: 0,
      });
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('should apply filters from options', async () => {
      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll({
        action: AuditAction.SESSION_CREATED,
        apiKeyId: 'key-1',
        sessionId: 's1',
        severity: AuditSeverity.WARN,
        limit: 10,
        offset: 20,
      });

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: {
          action: AuditAction.SESSION_CREATED,
          apiKeyId: 'key-1',
          sessionId: 's1',
          severity: AuditSeverity.WARN,
        },
        order: { createdAt: 'DESC' },
        take: 10,
        skip: 20,
      });
    });

    it('should apply date range filter', async () => {
      mockRepository.findAndCount.mockResolvedValue([[], 0]);
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      await service.findAll({ startDate, endDate });

      const callArgs = mockRepository.findAndCount.mock.calls[0] as [Record<string, unknown>];
      const where = callArgs[0].where as Record<string, unknown>;
      expect(where.createdAt).toEqual(Between(startDate, endDate));
    });
  });

  describe('getRecentByApiKey', () => {
    it('should find recent logs by API key', async () => {
      await service.getRecentByApiKey('key-1', 5);

      expect(mockRepository.find).toHaveBeenCalledWith({
        where: { apiKeyId: 'key-1' },
        order: { createdAt: 'DESC' },
        take: 5,
      });
    });

    it('should default to 10 results', async () => {
      await service.getRecentByApiKey('key-1');

      expect(mockRepository.find).toHaveBeenCalledWith(expect.objectContaining({ take: 10 }));
    });
  });

  describe('getRecentBySession', () => {
    it('should find recent logs by session ID', async () => {
      await service.getRecentBySession('s1', 3);

      expect(mockRepository.find).toHaveBeenCalledWith({
        where: { sessionId: 's1' },
        order: { createdAt: 'DESC' },
        take: 3,
      });
    });
  });

  describe('cleanup', () => {
    it('should delete logs older than specified days', async () => {
      mockRepository.delete.mockResolvedValue({ affected: 5 });

      const result = await service.cleanup(7);

      expect(mockRepository.delete).toHaveBeenCalled();
      const callArgs = mockRepository.delete.mock.calls[0] as [Record<string, unknown>];
      expect(callArgs[0].createdAt).toBeDefined();
      expect(result).toBe(5);
    });

    it('should default to 30 days', async () => {
      mockRepository.delete.mockResolvedValue({ affected: 0 });

      const deleted = await service.cleanup();

      expect(mockRepository.delete).toHaveBeenCalled();
      expect(deleted).toBe(0);
    });
  });
});
