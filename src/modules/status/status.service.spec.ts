import { NotFoundException } from '@nestjs/common';
import { StatusService } from './status.service';
import { SessionService } from '../session/session.service';

describe('StatusService', () => {
  let service: StatusService;
  let mockSessionService: { getEngine: jest.Mock };
  let mockEngine: Record<string, jest.Mock>;

  beforeEach(() => {
    mockEngine = {
      getContactStatuses: jest.fn().mockResolvedValue([]),
      getContactStatus: jest.fn().mockResolvedValue([]),
      postTextStatus: jest.fn().mockResolvedValue({ id: 'status-1' }),
      postImageStatus: jest.fn().mockResolvedValue({ id: 'status-2' }),
      postVideoStatus: jest.fn().mockResolvedValue({ id: 'status-3' }),
      deleteStatus: jest.fn().mockResolvedValue(undefined),
    };

    mockSessionService = {
      getEngine: jest.fn().mockReturnValue(mockEngine),
    };

    service = new StatusService(mockSessionService as unknown as SessionService);
  });

  describe('getStatuses', () => {
    it('should return statuses from engine', async () => {
      const statuses = [{ id: '1', body: 'Hello' }];
      mockEngine.getContactStatuses.mockResolvedValue(statuses);

      const result = await service.getStatuses('session-1');

      expect(mockSessionService.getEngine).toHaveBeenCalledWith('session-1');
      expect(result).toEqual(statuses);
    });

    it('should throw NotFoundException when session not found', async () => {
      mockSessionService.getEngine.mockReturnValue(null);

      await expect(service.getStatuses('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getContactStatus', () => {
    it('should return contact-specific statuses', async () => {
      const statuses = [{ id: '1', body: 'Hi' }];
      mockEngine.getContactStatus.mockResolvedValue(statuses);

      const result = await service.getContactStatus('session-1', 'contact-1');

      expect(mockEngine.getContactStatus).toHaveBeenCalledWith('contact-1');
      expect(result).toEqual(statuses);
    });

    it('should throw NotFoundException when session not found', async () => {
      mockSessionService.getEngine.mockReturnValue(null);

      await expect(service.getContactStatus('missing', 'c1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('postTextStatus', () => {
    it('should post text status via engine', async () => {
      const result = await service.postTextStatus('session-1', 'Hello world', { backgroundColor: '#000' });

      expect(mockEngine.postTextStatus).toHaveBeenCalledWith('Hello world', { backgroundColor: '#000' });
      expect(result).toEqual({ id: 'status-1' });
    });

    it('should throw NotFoundException when session not found', async () => {
      mockSessionService.getEngine.mockReturnValue(null);

      await expect(service.postTextStatus('missing', 'text')).rejects.toThrow(NotFoundException);
    });
  });

  describe('postImageStatus', () => {
    it('should post image status with URL', async () => {
      await service.postImageStatus('session-1', { url: 'https://img.com/photo.jpg' }, 'Caption');

      expect(mockEngine.postImageStatus).toHaveBeenCalledWith(
        { mimetype: 'image/jpeg', data: 'https://img.com/photo.jpg' },
        'Caption',
      );
    });

    it('should post image status with base64', async () => {
      await service.postImageStatus('session-1', { base64: 'iVBORw0KGgo...' });

      expect(mockEngine.postImageStatus).toHaveBeenCalledWith(
        { mimetype: 'image/jpeg', data: 'iVBORw0KGgo...' },
        undefined,
      );
    });

    it('should use empty string when neither url nor base64 provided', async () => {
      await service.postImageStatus('session-1', {});

      expect(mockEngine.postImageStatus).toHaveBeenCalledWith({ mimetype: 'image/jpeg', data: '' }, undefined);
    });

    it('should throw NotFoundException when session not found', async () => {
      mockSessionService.getEngine.mockReturnValue(null);

      await expect(service.postImageStatus('missing', { url: 'x' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('postVideoStatus', () => {
    it('should post video status with URL', async () => {
      await service.postVideoStatus('session-1', { url: 'https://vid.com/clip.mp4' }, 'Video caption');

      expect(mockEngine.postVideoStatus).toHaveBeenCalledWith(
        { mimetype: 'video/mp4', data: 'https://vid.com/clip.mp4' },
        'Video caption',
      );
    });

    it('should throw NotFoundException when session not found', async () => {
      mockSessionService.getEngine.mockReturnValue(null);

      await expect(service.postVideoStatus('missing', { url: 'x' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteStatus', () => {
    it('should delete status via engine', async () => {
      await service.deleteStatus('session-1', 'status-123');

      expect(mockEngine.deleteStatus).toHaveBeenCalledWith('status-123');
    });

    it('should throw NotFoundException when session not found', async () => {
      mockSessionService.getEngine.mockReturnValue(null);

      await expect(service.deleteStatus('missing', 'status-1')).rejects.toThrow(NotFoundException);
    });
  });
});
