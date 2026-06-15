import { HttpExceptionFilter } from './http-exception.filter';
import {
  HttpException,
  HttpStatus,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ArgumentsHost } from '@nestjs/common';
import { ApiResponse } from '../interfaces/response.interface';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;
  let mockHost: ArgumentsHost;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });

    mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ headers: { 'x-request-id': 'req-123' } }),
      }),
      getArgs: jest.fn(),
      getArgByIndex: jest.fn(),
      switchToRpc: jest.fn(),
      switchToWs: jest.fn(),
      getType: jest.fn(),
    } as unknown as ArgumentsHost;
  });

  function getLastResponse(): ApiResponse {
    const calls = mockJson.mock.calls as ApiResponse[][];
    return calls[calls.length - 1][0];
  }

  it('should handle HttpException with string response', () => {
    filter.catch(new HttpException('Not Found', HttpStatus.NOT_FOUND), mockHost);

    expect(mockStatus).toHaveBeenCalledWith(404);
    const resp = getLastResponse();
    expect(resp.success).toBe(false);
    expect(resp.error?.code).toBe('NOT_FOUND');
    expect(resp.error?.message).toBe('Not Found');
  });

  it('should handle HttpException with object response', () => {
    filter.catch(
      new HttpException(
        { message: 'Custom error', error: 'CUSTOM_CODE', details: { field: 'name' } },
        HttpStatus.BAD_REQUEST,
      ),
      mockHost,
    );

    expect(mockStatus).toHaveBeenCalledWith(400);
    const resp = getLastResponse();
    expect(resp.success).toBe(false);
    expect(resp.error?.code).toBe('CUSTOM_CODE');
    expect(resp.error?.message).toBe('Custom error');
    expect(resp.error?.details).toEqual({ field: 'name' });
  });

  it('should handle validation errors (array of messages)', () => {
    filter.catch(
      new BadRequestException({
        message: ['field1 is required', 'field2 must be a string'],
        error: 'Bad Request',
      }),
      mockHost,
    );

    expect(mockStatus).toHaveBeenCalledWith(400);
    const resp = getLastResponse();
    expect(resp.error?.message).toBe('Validation failed');
    expect(resp.error?.details).toEqual({
      errors: ['field1 is required', 'field2 must be a string'],
    });
  });

  it('should handle generic Error (non-HttpException)', () => {
    filter.catch(new Error('Something went wrong'), mockHost);

    expect(mockStatus).toHaveBeenCalledWith(500);
    const resp = getLastResponse();
    expect(resp.success).toBe(false);
    expect(resp.error?.code).toBe('INTERNAL_ERROR');
    expect(resp.error?.message).toBe('Something went wrong');
  });

  it('should handle unknown exception type', () => {
    filter.catch('string error', mockHost);

    expect(mockStatus).toHaveBeenCalledWith(500);
    const resp = getLastResponse();
    expect(resp.error?.code).toBe('INTERNAL_ERROR');
    expect(resp.error?.message).toBe('An unexpected error occurred');
  });

  it('should include meta with timestamp and requestId', () => {
    filter.catch(new Error('test'), mockHost);

    const resp = getLastResponse();
    expect(resp.meta?.timestamp).toBeDefined();
    expect(resp.meta?.requestId).toBe('req-123');
  });

  it('should map status codes to error codes correctly', () => {
    const testCases: Array<[HttpException, string]> = [
      [new UnauthorizedException(), 'UNAUTHORIZED'],
      [new ForbiddenException(), 'FORBIDDEN'],
      [new NotFoundException(), 'NOT_FOUND'],
      [new HttpException('Conflict', HttpStatus.CONFLICT), 'CONFLICT'],
      [new HttpException('Unprocessable', HttpStatus.UNPROCESSABLE_ENTITY), 'VALIDATION_ERROR'],
      [new HttpException('Rate limited', HttpStatus.TOO_MANY_REQUESTS), 'TOO_MANY_REQUESTS'],
    ];

    for (const [exception, expectedCode] of testCases) {
      filter.catch(exception, mockHost);
      const response = getLastResponse();
      expect(response.error?.code).toBe(expectedCode);
    }
  });

  it('should handle HttpException with object response but no error field', () => {
    filter.catch(new HttpException({ message: 'Server error' }, HttpStatus.INTERNAL_SERVER_ERROR), mockHost);

    expect(mockStatus).toHaveBeenCalledWith(500);
    const resp = getLastResponse();
    expect(resp.error?.code).toBe('INTERNAL_ERROR');
    expect(resp.error?.message).toBe('Server error');
  });
});
