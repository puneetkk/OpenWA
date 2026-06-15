import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BulkMessageService } from './bulk-message.service';
import { MessageBatch, BatchStatus } from './entities/message-batch.entity';
import { SessionService } from '../session/session.service';
import { SendBulkMessageDto } from './dto/bulk-message.dto';

describe('BulkMessageService', () => {
  let service: BulkMessageService;
  let mockBatchRepo: Record<string, jest.Mock>;
  let mockSessionService: { getEngine: jest.Mock };
  let mockEngine: Record<string, jest.Mock>;

  beforeEach(async () => {
    mockEngine = {
      sendText: jest.fn().mockResolvedValue({ id: { _serialized: 'msg-1' } }),
    };

    mockSessionService = {
      getEngine: jest.fn().mockReturnValue(mockEngine),
    };

    mockBatchRepo = {
      create: jest
        .fn()
        .mockImplementation(
          (data: Partial<MessageBatch>): MessageBatch => ({ id: 'batch-db-1', ...data }) as MessageBatch,
        ),
      save: jest.fn().mockImplementation((entity: MessageBatch): Promise<MessageBatch> => Promise.resolve(entity)),
      findOne: jest.fn().mockResolvedValue(null),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BulkMessageService,
        {
          provide: getRepositoryToken(MessageBatch, 'data'),
          useValue: mockBatchRepo,
        },
        {
          provide: SessionService,
          useValue: mockSessionService,
        },
      ],
    }).compile();

    service = module.get<BulkMessageService>(BulkMessageService);
  });

  describe('createBatch', () => {
    const dto: SendBulkMessageDto = {
      messages: [
        { chatId: '123@c.us', type: 'text', content: { text: 'Hello' } },
        { chatId: '456@c.us', type: 'text', content: { text: 'World' } },
      ],
      options: { delayBetweenMessages: 1000, randomizeDelay: false, stopOnError: true },
    };

    it('should create a batch with correct initial state', async () => {
      await service.createBatch('session-1', dto);

      expect(mockBatchRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: 'session-1',
          status: BatchStatus.PENDING,
          messages: dto.messages,
          options: { delayBetweenMessages: 1000, randomizeDelay: false, stopOnError: true },
          progress: { total: 2, sent: 0, failed: 0, pending: 2, cancelled: 0 },
          results: [],
          currentIndex: 0,
        }),
      );
      expect(mockBatchRepo.save).toHaveBeenCalled();
    });

    it('should throw BadRequestException when session is not active', async () => {
      mockSessionService.getEngine.mockReturnValue(null);

      await expect(service.createBatch('missing', dto)).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when batchId already exists', async () => {
      mockBatchRepo.findOne.mockResolvedValueOnce({ id: 'existing' });
      const dtoWithBatch: SendBulkMessageDto = { ...dto, batchId: 'existing-batch' };

      await expect(service.createBatch('session-1', dtoWithBatch)).rejects.toThrow(BadRequestException);
    });

    it('should use default options when not provided', async () => {
      const minimalDto: SendBulkMessageDto = {
        messages: [{ chatId: '123@c.us', type: 'text', content: { text: 'Hi' } }],
      };

      await service.createBatch('session-1', minimalDto);

      expect(mockBatchRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          options: { delayBetweenMessages: 3000, randomizeDelay: true, stopOnError: false },
        }),
      );
    });

    it('should use provided batchId when given', async () => {
      const dtoWithId: SendBulkMessageDto = { ...dto, batchId: 'my-custom-batch' };

      await service.createBatch('session-1', dtoWithId);

      expect(mockBatchRepo.create).toHaveBeenCalledWith(expect.objectContaining({ batchId: 'my-custom-batch' }));
    });
  });

  describe('getBatchStatus', () => {
    it('should return batch when found', async () => {
      const batch = { id: '1', batchId: 'b1', sessionId: 's1', status: BatchStatus.PROCESSING };
      mockBatchRepo.findOne.mockResolvedValue(batch);

      const result = await service.getBatchStatus('s1', 'b1');

      expect(result).toEqual(batch);
      expect(mockBatchRepo.findOne).toHaveBeenCalledWith({
        where: { batchId: 'b1', sessionId: 's1' },
      });
    });

    it('should throw NotFoundException when batch not found', async () => {
      mockBatchRepo.findOne.mockResolvedValue(null);

      await expect(service.getBatchStatus('s1', 'nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('cancelBatch', () => {
    it('should cancel a processing batch', async () => {
      const batch = {
        id: 'db-1',
        batchId: 'b1',
        sessionId: 's1',
        status: BatchStatus.PROCESSING,
        progress: { total: 10, sent: 3, failed: 0, pending: 7, cancelled: 0 },
        completedAt: null,
      };
      mockBatchRepo.findOne.mockResolvedValue(batch);

      const result = await service.cancelBatch('s1', 'b1');

      expect(result.status).toBe(BatchStatus.CANCELLED);
      expect(result.progress.cancelled).toBe(7);
      expect(result.progress.pending).toBe(0);
      expect(result.completedAt).toBeInstanceOf(Date);
      expect(mockBatchRepo.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException when batch not found', async () => {
      mockBatchRepo.findOne.mockResolvedValue(null);

      await expect(service.cancelBatch('s1', 'missing')).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when batch is already completed', async () => {
      mockBatchRepo.findOne.mockResolvedValue({
        status: BatchStatus.COMPLETED,
        batchId: 'b1',
      });

      await expect(service.cancelBatch('s1', 'b1')).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when batch is already cancelled', async () => {
      mockBatchRepo.findOne.mockResolvedValue({
        status: BatchStatus.CANCELLED,
        batchId: 'b1',
      });

      await expect(service.cancelBatch('s1', 'b1')).rejects.toThrow(BadRequestException);
    });
  });
});
