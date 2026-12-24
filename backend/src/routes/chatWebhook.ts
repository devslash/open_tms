import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ChatInboundService } from '../services/ChatInboundService.js';

/**
 * Inbound WhatsApp webhook (public, authenticated by shared token).
 *
 * Compatible with the free open-source Evolution API `messages.upsert` webhook
 * as well as a generic payload `{ phone, body, contactName? }`.
 *
 * Set WHATSAPP_WEBHOOK_TOKEN to require `x-webhook-token` (or ?token=).
 * In production the token is mandatory; local development may omit it.
 */
export async function chatWebhookRoutes(server: FastifyInstance) {
  const inboundService = new ChatInboundService(server.prisma);

  server.post('/api/v1/chat/whatsapp/webhook', async (req: FastifyRequest, reply: FastifyReply) => {
    const expected = process.env.WHATSAPP_WEBHOOK_TOKEN?.trim();
    if (expected) {
      const headerToken = (req.headers['x-webhook-token'] as string | undefined) || (req.headers['apikey'] as string | undefined);
      const queryToken = (req.query as any)?.token as string | undefined;
      if (headerToken !== expected && queryToken !== expected) {
        reply.code(401);
        return { data: null, error: 'Invalid webhook token' };
      }
    } else if (process.env.NODE_ENV === 'production') {
      reply.code(503);
      return { data: null, error: 'WHATSAPP_WEBHOOK_TOKEN is not configured' };
    }

    try {
      const result = await inboundService.processWebhook(req.body);
      return { data: result ?? { ignored: true }, error: null };
    } catch (err: any) {
      req.log.error({ err }, 'WhatsApp webhook processing failed');
      return { data: null, error: 'Webhook processing failed' };
    }
  });
}
