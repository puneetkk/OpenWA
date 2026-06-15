import { DateTransformer } from './date.transformer';

describe('DateTransformer', () => {
  describe('from (database → application)', () => {
    it('should return null for null input', () => {
      expect(DateTransformer.from(null)).toBeNull();
    });

    it('should return Date as-is when input is already a Date', () => {
      const date = new Date('2024-01-15T10:30:00.000Z');
      const result = DateTransformer.from(date) as Date;

      expect(result).toBe(date);
      expect(result).toBeInstanceOf(Date);
    });

    it('should convert ISO string to Date', () => {
      const result = DateTransformer.from('2024-01-15T10:30:00.000Z') as Date;

      expect(result).toBeInstanceOf(Date);
      expect(result.toISOString()).toBe('2024-01-15T10:30:00.000Z');
    });

    it('should handle date-only strings', () => {
      const result = DateTransformer.from('2024-01-15') as Date;

      expect(result).toBeInstanceOf(Date);
      expect(result.getFullYear()).toBe(2024);
    });
  });

  describe('to (application → database)', () => {
    const originalEnv = process.env.DATABASE_TYPE;

    afterEach(() => {
      if (originalEnv === undefined) {
        delete process.env.DATABASE_TYPE;
      } else {
        process.env.DATABASE_TYPE = originalEnv;
      }
    });

    it('should return null for null input', () => {
      expect(DateTransformer.to(null)).toBeNull();
    });

    it('should return ISO string for SQLite (default)', () => {
      delete process.env.DATABASE_TYPE;
      const date = new Date('2024-01-15T10:30:00.000Z');

      const result = DateTransformer.to(date) as string;

      expect(typeof result).toBe('string');
      expect(result).toBe('2024-01-15T10:30:00.000Z');
    });

    it('should return Date object for PostgreSQL', () => {
      process.env.DATABASE_TYPE = 'postgres';
      const date = new Date('2024-01-15T10:30:00.000Z');

      const result = DateTransformer.to(date) as Date;

      expect(result).toBe(date);
      expect(result).toBeInstanceOf(Date);
    });

    it('should pass through non-Date values unchanged', () => {
      const result = DateTransformer.to('2024-01-15') as string;

      expect(result).toBe('2024-01-15');
    });
  });
});
