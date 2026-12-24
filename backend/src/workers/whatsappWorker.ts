import type { PrismaClient } from '@prisma/client';
import type { QueueMessage } from '../queue/IQueueAdapter.js';
import type { IWhatsAppProvider } from '../integrations/whatsapp/IWhatsAppProvider.js';

export interface ChatOutboundJob {
  messageId: string;
  orgId: string;
  phone: string;
  body: string;
}

/**
 * Delivers outbound chat messages through the configured WhatsApp provider.
 * Idempotent: a message already marked sent/delivered is skipped on redelivery.
 * On provider error the message is marked "failed" and the job is re-thrown so
 * pg-boss retries it with backoff.
 */
export function createWhatsAppOutboundWorker(prisma: PrismaClient, provider: IWhatsAppProvider) {
  return async (queueMessage: QueueMessage): Promise<void> => {
    const job = (queueMessage.payload ?? {}) as ChatOutboundJob;
    if (!job.messageId || !job.orgId || !job.phone || !job.body) {
      throw new Error('Invalid chat outbound job payload');
    }

    const message = await prisma.chatMessage.findFirst({
      where: { id: job.messageId, orgId: job.orgId },
    });
    if (!message) return;
    if (message.status === 'sent' || message.status === 'delivered' || message.status === 'received') return;

    try {
      const result = await provider.sendMessage({ to: job.phone, body: job.body });
      await prisma.chatMessage.update({
        where: { id: message.id, orgId: message.orgId },
        data: { status: 'sent', externalId: result.externalId ?? message.externalId },
      });
    } catch (err: any) {
      await prisma.chatMessage
        .update({ where: { id: message.id, orgId: message.orgId }, data: { status: 'failed' } })
        .catch(() => {});
      console.error(`[WhatsAppWorker] Delivery failed for message ${message.id}: ${err?.message ?? err}`);
      throw err;
    }
  };
}
