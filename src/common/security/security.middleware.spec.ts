import {
  SecurityMiddleware,
  sanitizeString,
  isValidSessionName,
  isValidChatId,
  isValidPhoneNumber,
  maskSensitiveData,
  SecurityConfig,
} from './security.middleware';
import { Request, Response } from 'express';

describe('SecurityMiddleware', () => {
  let middleware: SecurityMiddleware;
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let nextFn: jest.Mock;

  beforeEach(() => {
    middleware = new SecurityMiddleware();
    mockReq = { headers: {} };
    mockRes = {
      setHeader: jest.fn(),
      removeHeader: jest.fn(),
    };
    nextFn = jest.fn();
  });

  it('should generate a request ID when none is provided', () => {
    middleware.use(mockReq as Request, mockRes as Response, nextFn);

    expect(mockReq.headers!['x-request-id']).toBeDefined();
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-Request-ID', expect.any(String));
    expect(nextFn).toHaveBeenCalled();
  });

  it('should preserve an existing request ID', () => {
    mockReq.headers = { 'x-request-id': 'existing-id' };

    middleware.use(mockReq as Request, mockRes as Response, nextFn);

    expect(mockReq.headers['x-request-id']).toBe('existing-id');
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-Request-ID', 'existing-id');
  });

  it('should set security headers', () => {
    middleware.use(mockReq as Request, mockRes as Response, nextFn);

    expect(mockRes.setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-XSS-Protection', '1; mode=block');
  });

  it('should remove X-Powered-By header', () => {
    middleware.use(mockReq as Request, mockRes as Response, nextFn);

    expect(mockRes.removeHeader).toHaveBeenCalledWith('X-Powered-By');
  });
});

describe('sanitizeString', () => {
  it('should escape HTML special characters', () => {
    expect(sanitizeString('<script>alert("xss")</script>')).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;&#x2F;script&gt;',
    );
  });

  it('should escape single quotes and backticks', () => {
    expect(sanitizeString("it's a `test`")).toBe('it&#x27;s a &#x60;test&#x60;');
  });

  it('should escape backslashes', () => {
    expect(sanitizeString('path\\to\\file')).toBe('path&#x5C;to&#x5C;file');
  });

  it('should return non-string input unchanged', () => {
    expect(sanitizeString(123 as unknown as string)).toBe(123);
  });

  it('should handle empty string', () => {
    expect(sanitizeString('')).toBe('');
  });
});

describe('isValidSessionName', () => {
  it('should accept valid session names', () => {
    expect(isValidSessionName('my-session')).toBe(true);
    expect(isValidSessionName('session_123')).toBe(true);
    expect(isValidSessionName('ABC')).toBe(true);
  });

  it('should reject names shorter than 3 characters', () => {
    expect(isValidSessionName('ab')).toBe(false);
    expect(isValidSessionName('')).toBe(false);
  });

  it('should reject names longer than 50 characters', () => {
    expect(isValidSessionName('a'.repeat(51))).toBe(false);
  });

  it('should reject names with special characters', () => {
    expect(isValidSessionName('my session')).toBe(false);
    expect(isValidSessionName('my.session')).toBe(false);
    expect(isValidSessionName('my@session')).toBe(false);
  });
});

describe('isValidChatId', () => {
  it('should accept valid individual chat IDs', () => {
    expect(isValidChatId('1234567890@c.us')).toBe(true);
  });

  it('should accept valid group chat IDs', () => {
    expect(isValidChatId('120363123456789012@g.us')).toBe(true);
  });

  it('should reject invalid chat IDs', () => {
    expect(isValidChatId('invalid')).toBe(false);
    expect(isValidChatId('abc@c.us')).toBe(false);
    expect(isValidChatId('123@unknown.us')).toBe(false);
    expect(isValidChatId('')).toBe(false);
  });
});

describe('isValidPhoneNumber', () => {
  it('should accept valid phone numbers (10-15 digits)', () => {
    expect(isValidPhoneNumber('1234567890')).toBe(true);
    expect(isValidPhoneNumber('123456789012345')).toBe(true);
  });

  it('should reject phone numbers with wrong length', () => {
    expect(isValidPhoneNumber('123456789')).toBe(false);
    expect(isValidPhoneNumber('1234567890123456')).toBe(false);
  });

  it('should reject non-digit characters', () => {
    expect(isValidPhoneNumber('+1234567890')).toBe(false);
    expect(isValidPhoneNumber('123-456-7890')).toBe(false);
  });
});

describe('maskSensitiveData', () => {
  it('should mask data leaving first N chars visible', () => {
    expect(maskSensitiveData('mySecretApiKey123')).toBe('mySe********');
  });

  it('should return *** for short data', () => {
    expect(maskSensitiveData('abc')).toBe('***');
    expect(maskSensitiveData('abcd')).toBe('***');
  });

  it('should return *** for empty/null data', () => {
    expect(maskSensitiveData('')).toBe('***');
  });

  it('should respect custom visible chars parameter', () => {
    expect(maskSensitiveData('mySecretApiKey123', 6)).toBe('mySecr********');
  });

  it('should cap mask length at 8 asterisks', () => {
    expect(maskSensitiveData('a'.repeat(100), 4)).toBe('aaaa********');
  });
});

describe('SecurityConfig', () => {
  it('should have rate limit defaults', () => {
    expect(SecurityConfig.rateLimit.short.ttl).toBe(1000);
    expect(SecurityConfig.rateLimit.short.limit).toBe(10);
    expect(SecurityConfig.rateLimit.medium.ttl).toBe(60000);
    expect(SecurityConfig.rateLimit.long.ttl).toBe(3600000);
  });

  it('should have input validation limits', () => {
    expect(SecurityConfig.inputLimits.maxTextLength).toBe(65536);
    expect(SecurityConfig.inputLimits.maxSessionNameLength).toBe(50);
    expect(SecurityConfig.inputLimits.maxUrlLength).toBe(2048);
    expect(SecurityConfig.inputLimits.maxArrayItems).toBe(100);
  });

  it('should have API key configuration', () => {
    expect(SecurityConfig.apiKey.prefix).toBe('owa_k1_');
    expect(SecurityConfig.apiKey.hashAlgorithm).toBe('sha256');
  });
});
