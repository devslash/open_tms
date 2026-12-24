import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { container, TOKENS } from '../di/index.js';
import { ICommandBus } from '../commands/CommandBus.js';
import { IChatRepository } from '../repositories/ChatRepository.js';
import { START_CONVERSATION, StartConversationPayload, StartConversationResult } from '../commands/chat/StartConversationCommand.js';
import { SEND_CHAT_MESSAGE, SendChatMessagePayload } from '../commands/chat/SendChatMessageCommand.js';
import { commandFailureStatus } from '../commands/types.js';
import { registerOrgScope } from '../auth/orgScopeMiddleware.js';
import { guardWrites } from '../auth/guardWrites.js';

export async function chatRoutes(server: FastifyInstance) {
  const chatRepo = container.resolve<IChatRepository>(TOKENS.IChatRepository);
  const commandBus = container.resolve<ICommandBus>(TOKENS.ICommandBus);

  await registerOrgScope(server);
  server.addHook('preHandler', guardWrites('chat'));

  server.get('/api/v1/chat/conversations', {
    schema: { tags: ['Chat'], summary: 'List WhatsApp/in-app conversations for this org' },
  }, async (req: FastifyRequest) => {
    return { data: await chatRepo.conversations(req.orgId!), error: null };
  });

  server.post('/api/v1/chat/conversations', {
    schema: { tags: ['Chat'], summary: 'Start (or reuse) a conversation with a driver or phone number' },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = z.object({
      driverId: z.string().min(1).optional(),
      phone: z.string().min(6).optional(),
      title: z.string().max(120).optional(),
    }).refine((value) => Boolean(value.driverId || value.phone), {
      message: 'driverId or phone is required',
      path: ['driverId'],
    }).parse((req as any).body);

    const result = await commandBus.dispatch<StartConversationPayload, StartConversationResult>({
      type: START_CONVERSATION,
      orgId: req.orgId!,
      actorId: (req as any).user?.sub ?? null,
      payload: body,
      metadata: { correlationId: randomUUID(), source: 'api' },
    });

    if (!result.success) {
      reply.code(commandFailureStatus(result.error));
      return { data: null, error: result.error };
    }

    reply.code(result.data?.created ? 201 : 200);
    return { data: result.data, error: null };
  });

  server.get('/api/v1/chat/conversations/:id/messages', {
    schema: { tags: ['Chat'], summary: 'List messages in a conversation' },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const orgId = req.orgId!;
    const conversation = await chatRepo.conversationById(id, orgId);
    if (!conversation) {
      reply.code(404);
      return { data: null, error: 'Conversation not found' };
    }
    const limitParam = Number((req.query as any)?.limit);
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(500, Math.floor(limitParam)) : 200;
    const messages = await chatRepo.messages(id, orgId, limit);
    return { data: { conversation, messages }, error: null };
  });

  server.post('/api/v1/chat/conversations/:id/messages', {
    schema: { tags: ['Chat'], summary: 'Send a chat message (WhatsApp delivery queued when the conversation has a phone)' },
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const body = z.object({
      body: z.string().max(4000).default(''),
      attachmentType: z.enum(['invoice', 'shipment', 'document']).nullable().optional(),
      attachmentId: z.string().max(120).nullable().optional(),
      attachmentUrl: z.string().max(500).nullable().optional(),
      senderName: z.string().max(120).optional(),
    }).refine((value) => Boolean(value.body.trim() || value.attachmentType), {
      message: 'Un message ou une pièce jointe est requis.',
      path: ['body'],
    }).parse((req as any).body);

    let senderName = body.senderName;
    if (!senderName && (req as any).user?.sub) {
      const user = await server.prisma.user.findFirst({
        where: { id: (req as any).user.sub, organizationId: req.orgId! },
        select: { firstName: true, lastName: true },
      });
      if (user) senderName = `${user.firstName} ${user.lastName}`.trim();
    }

    const result = await commandBus.dispatch<SendChatMessagePayload, any>({
      type: SEND_CHAT_MESSAGE,
      orgId: req.orgId!,
      actorId: (req as any).user?.sub ?? null,
      payload: {
        conversationId: id,
        body: body.body,
        attachmentType: body.attachmentType ?? null,
        attachmentId: body.attachmentId ?? null,
        attachmentUrl: body.attachmentUrl ?? null,
        senderName,
      },
      metadata: { correlationId: randomUUID(), source: 'api' },
    });

    if (!result.success) {
      reply.code(commandFailureStatus(result.error));
      return { data: null, error: result.error };
    }

    reply.code(201);
    return { data: result.data, error: null };
  });
}
