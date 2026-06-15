import { Repository } from 'typeorm';
import { MessageResult } from '../../engine/interfaces/whatsapp-engine.interface';
import { Message, MessageStatus } from '../../modules/message/entities/message.entity';
import { MessageResponseDto } from '../../modules/message/dto/send-message.dto';

/**
 * Wraps a message-sending engine call with persistence tracking:
 * 1. Executes the engine send function
 * 2. On success: updates message record with WhatsApp ID and SENT status
 * 3. On failure: marks message as FAILED and rethrows
 *
 * Consolidates the repeated try/catch pattern across all send* methods.
 */
export async function sendAndTrack(
  message: Message,
  messageRepository: Repository<Message>,
  sendFn: () => Promise<MessageResult>,
): Promise<MessageResponseDto> {
  try {
    const result = await sendFn();

    message.waMessageId = result.id;
    message.status = MessageStatus.SENT;
    message.timestamp = result.timestamp;
    await messageRepository.save(message);

    return {
      messageId: result.id,
      timestamp: result.timestamp,
    };
  } catch (error) {
    message.status = MessageStatus.FAILED;
    await messageRepository.save(message);
    throw error;
  }
}
