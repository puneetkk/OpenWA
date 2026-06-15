import configuration from './configuration';

describe('configuration', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('should return default values when no env vars are set', () => {
    delete process.env.PORT;
    delete process.env.REDIS_HOST;
    delete process.env.REDIS_PORT;

    const config = configuration();

    expect(config.port).toBe(2785);
    expect(config.redis.host).toBe('localhost');
    expect(config.redis.port).toBe(6379);
    expect(config.redis.password).toBeUndefined();
  });

  it('should respect PORT env var', () => {
    process.env.PORT = '3000';
    const config = configuration();
    expect(config.port).toBe(3000);
  });

  it('should configure queue and cache from env', () => {
    process.env.QUEUE_ENABLED = 'true';
    process.env.CACHE_ENABLED = 'true';
    const config = configuration();

    expect(config.queue.enabled).toBe(true);
    expect(config.cache.enabled).toBe(true);
  });

  it('should default queue and cache to disabled', () => {
    delete process.env.QUEUE_ENABLED;
    delete process.env.CACHE_ENABLED;
    const config = configuration();

    expect(config.queue.enabled).toBe(false);
    expect(config.cache.enabled).toBe(false);
  });

  it('should configure main database as SQLite', () => {
    const config = configuration();
    expect(config.database.type).toBe('sqlite');
    expect(config.database.database).toBe('./data/main.sqlite');
    expect(config.database.synchronize).toBe(true);
  });

  it('should configure data database from env', () => {
    process.env.DATABASE_TYPE = 'postgres';
    process.env.DATABASE_HOST = 'db.example.com';
    process.env.DATABASE_PORT = '5433';
    process.env.DATABASE_NAME = 'mydb';
    process.env.DATABASE_USERNAME = 'user';
    process.env.DATABASE_PASSWORD = 'pass';
    process.env.DATABASE_SYNCHRONIZE = 'true';
    process.env.DATABASE_LOGGING = 'true';
    process.env.DATABASE_POOL_SIZE = '20';
    process.env.DATABASE_SSL = 'true';

    const config = configuration();

    expect(config.dataDatabase.type).toBe('postgres');
    expect(config.dataDatabase.host).toBe('db.example.com');
    expect(config.dataDatabase.port).toBe(5433);
    expect(config.dataDatabase.database).toBe('mydb');
    expect(config.dataDatabase.username).toBe('user');
    expect(config.dataDatabase.password).toBe('pass');
    expect(config.dataDatabase.synchronize).toBe(true);
    expect(config.dataDatabase.logging).toBe(true);
    expect(config.dataDatabase.poolSize).toBe(20);
    expect(config.dataDatabase.ssl).toBe(true);
  });

  it('should configure engine defaults', () => {
    delete process.env.ENGINE_TYPE;
    delete process.env.PUPPETEER_HEADLESS;
    delete process.env.PUPPETEER_ARGS;

    const config = configuration();

    expect(config.engine.type).toBe('whatsapp-web.js');
    expect(config.engine.puppeteer.headless).toBe(true);
    expect(config.engine.puppeteer.args).toContain('--no-sandbox');
    expect(config.engine.sessionDataPath).toBe('./data/sessions');
  });

  it('should set headless to false when env is "false"', () => {
    process.env.PUPPETEER_HEADLESS = 'false';
    const config = configuration();
    expect(config.engine.puppeteer.headless).toBe(false);
  });

  it('should configure webhook settings from env', () => {
    process.env.WEBHOOK_TIMEOUT = '5000';
    process.env.WEBHOOK_MAX_RETRIES = '5';
    process.env.WEBHOOK_RETRY_DELAY = '10000';

    const config = configuration();

    expect(config.webhook.timeout).toBe(5000);
    expect(config.webhook.maxRetries).toBe(5);
    expect(config.webhook.retryDelay).toBe(10000);
  });

  it('should configure rate limiting from env', () => {
    process.env.RATE_LIMIT_SHORT_TTL = '500';
    process.env.RATE_LIMIT_SHORT_LIMIT = '5';

    const config = configuration();

    expect(config.api.rateLimit.shortTtl).toBe(500);
    expect(config.api.rateLimit.shortLimit).toBe(5);
  });

  it('should configure storage from env', () => {
    process.env.STORAGE_TYPE = 's3';
    process.env.S3_BUCKET = 'my-bucket';
    process.env.S3_REGION = 'us-east-1';

    const config = configuration();

    expect(config.storage.type).toBe('s3');
    expect(config.storage.s3.bucket).toBe('my-bucket');
    expect(config.storage.s3.region).toBe('us-east-1');
  });

  it('should default storage to local', () => {
    delete process.env.STORAGE_TYPE;
    const config = configuration();

    expect(config.storage.type).toBe('local');
    expect(config.storage.localPath).toBe('./data/media');
  });

  it('should handle DATABASE_SSL_REJECT_UNAUTHORIZED correctly', () => {
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = 'false';
    const config = configuration();
    expect(config.dataDatabase.sslRejectUnauthorized).toBe(false);

    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = 'true';
    const config2 = configuration();
    expect(config2.dataDatabase.sslRejectUnauthorized).toBe(true);
  });
});
