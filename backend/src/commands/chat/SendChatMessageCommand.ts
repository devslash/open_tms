import { PrismaClient, ChatMessage } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';
import { IQueueAdapter } from '../../queue/IQueueAdapter.js';
import { QUEUES } from '../../queue/events.js';
import { normalizeWhatsAppPhone } from '../../integrations/whatsapp/IWhatsAppProvider.js';

export const SEND_CHAT_MESSAGE = 'chat.send_message';
export const MAX_CHAT_MESSAGE_LENGTH = 4000;

/** Appends the absolute share link so a driver on WhatsApp can open the invoice/shipment. */
export function buildWhatsAppOutboundText(
  body: string,
  attachmentUrl: string | null | undefined,
  publicBaseUrl: string = process.env.PUBLIC_URL || 'http://localhost:5173',
): string {
  if (!attachmentUrl) return body;
  const base = publicBaseUrl.replace(/\/+$/, '');
  const link = /^https?:\/\//i.test(attachmentUrl)
    ? attachmentUrl
    : `${base}${attachmentUrl.startsWith('/') ? '' : '/'}${attachmentUrl}`;
  return body.includes(link) ? body : `${body}\n${link}`;
}

export interface SendChatMessagePayload {
  conversationId: string;
  body: string;
  attachmentType?: string | null;
  attachmentId?: string | null;
  attachmentUrl?: string | null;
  senderName?: string;
}

export class SendChatMessageCommandHandler extends BaseCommandHandler<SendChatMessagePayload, ChatMessage> {
  readonly commandType = SEND_CHAT_MESSAGE;

  constructor(
    prisma: PrismaClient,
    eventBus: PgBossEventBus,
    private queue: IQueueAdapter,
  ) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<SendChatMessagePayload>,
    tx: TransactionClient,
    _emit: EmitFn,
  ): Promise<ChatMessage> {
    const orgId = command.orgId;
    const { conversationId, attachmentType, attachmentId, attachmentUrl } = command.payload;
    let body = (command.payload.body || '').trim();

    if (!body && attachmentType) {
      const label = attachmentType === 'invoice' ? 'Facture' : attachmentType === 'shipment' ? 'Trajet' : 'Document';
      body = `Partage : ${label}${attachmentId ? ` ${attachmentId.slice(0, 8)}` : ''}`;
    }
    if (!body) throw new Error('Le message ne peut pas être vide.');
    if (body.length > MAX_CHAT_MESSAGE_LENGTH) {
      throw new Error(`Le message dépasse la longueur maximale (${MAX_CHAT_MESSAGE_LENGTH} caractères).`);
    }

    const conversation = await tx.conversation.findFirst({
      where: { id: conversationId, orgId },
      select: { id: true, phone: true },
    });
    if (!conversation) throw new Error('Conversation not found');

    const phone = normalizeWhatsAppPhone(conversation.phone);

    const message = await tx.chatMessage.create({
      data: {
        orgId,
        conversationId: conversation.id,
        direction: 'outbound',
        senderType: 'staff',
        senderId: command.actorId,
        senderName: command.payload.senderName?.trim() || 'Équipe exploitation',
        body,
        attachmentType: attachmentType || null,
        attachmentId: attachmentId || null,
        attachmentUrl: attachmentUrl || null,
        status: phone ? 'pending' : 'sent',
      },
    });

    await tx.conversation.update({
      where: { id: conversation.id, orgId },
      data: { lastMessageAt: new Date() },
    });

    return message;
  }

  /**
   * Publishes the WhatsApp delivery job after the transaction commits (same
   * pattern as CreateShipmentCommand). A failed publish leaves the message in
   * "pending" state so the operator sees it was not confirmed as sent.
   */
  override async execute(command: Command<SendChatMessagePayload>) {
    const result = await super.execute(command);
    const message = result.success ? (result.data as ChatMessage | undefined) : undefined;

    if (message && message.status === 'pending') {
      try {
        const conversation = await this.prisma.conversation.findFirst({
          where: { id: message.conversationId, orgId: command.orgId },
          select: { phone: true },
        });
        const phone = normalizeWhatsAppPhone(conversation?.phone);
        if (phone) {
          const outgoingBody = buildWhatsAppOutboundText(message.body, message.attachmentUrl);
          await this.queue.publish(QUEUES.CHAT_OUTBOUND, {
            type: 'chat.message',
            payload: {
              messageId: message.id,
              orgId: command.orgId,
              phone,
              body: outgoingBody,
            },
          });
        }
      } catch (err) {
        console.error(`[SendChatMessage] Failed to publish WhatsApp job: ${(err as Error).message}`);
      }
    }

    return result;
  }
}
