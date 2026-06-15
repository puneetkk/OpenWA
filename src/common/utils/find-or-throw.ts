import { NotFoundException } from '@nestjs/common';

/**
 * Retrieves a resource by ID from a lookup function, or throws NotFoundException.
 * Consolidates the repeated pattern of: get item → if null throw NotFoundException.
 */
export function findOrThrow<T>(item: T | undefined | null, entityName: string, id: string): T {
  if (!item) {
    throw new NotFoundException(`${entityName} ${id} not found`);
  }
  return item;
}
