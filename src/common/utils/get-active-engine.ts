import { BadRequestException } from '@nestjs/common';
import { IWhatsAppEngine } from '../../engine/interfaces/whatsapp-engine.interface';

/**
 * Retrieves the active engine for a given session or throws a standardized error.
 * Consolidates the duplicated getEngine() pattern used across controllers and services.
 */
export function getActiveEngine(
  engineGetter: { getEngine(sessionId: string): IWhatsAppEngine | undefined },
  sessionId: string,
): IWhatsAppEngine {
  const engine = engineGetter.getEngine(sessionId);
  if (!engine) {
    throw new BadRequestException(`Session '${sessionId}' is not active. Start the session first.`);
  }
  return engine;
}
