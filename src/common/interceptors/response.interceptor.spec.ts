import { ResponseInterceptor } from './response.interceptor';
import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of, lastValueFrom } from 'rxjs';

describe('ResponseInterceptor', () => {
  let interceptor: ResponseInterceptor<unknown>;

  beforeEach(() => {
    interceptor = new ResponseInterceptor();
  });

  function createMockContext(requestId?: string): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: requestId ? { 'x-request-id': requestId } : {},
        }),
      }),
    } as unknown as ExecutionContext;
  }

  function createMockCallHandler(data: unknown): CallHandler {
    return { handle: () => of(data) };
  }

  it('should wrap response data in ApiResponse format', async () => {
    const context = createMockContext('req-abc');
    const handler = createMockCallHandler({ id: 1, name: 'test' });

    const result = await lastValueFrom(interceptor.intercept(context, handler));

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ id: 1, name: 'test' });
    expect(result.meta?.timestamp).toBeDefined();
    expect(result.meta?.requestId).toBe('req-abc');
  });

  it('should handle null data', async () => {
    const context = createMockContext('req-xyz');
    const handler = createMockCallHandler(null);

    const result = await lastValueFrom(interceptor.intercept(context, handler));

    expect(result.success).toBe(true);
    expect(result.data).toBeNull();
  });

  it('should set requestId to undefined when header is missing', async () => {
    const context = createMockContext();
    const handler = createMockCallHandler('test');

    const result = await lastValueFrom(interceptor.intercept(context, handler));

    expect(result.meta?.requestId).toBeUndefined();
  });

  it('should include a valid ISO timestamp', async () => {
    const context = createMockContext();
    const handler = createMockCallHandler({});

    const result = await lastValueFrom(interceptor.intercept(context, handler));

    const ts = result.meta!.timestamp;
    expect(() => new Date(ts)).not.toThrow();
    expect(new Date(ts).toISOString()).toBe(ts);
  });
});
