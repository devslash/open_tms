import { PrismaClient } from '@prisma/client';
import { PgBossEventBus } from '../../events/PgBossEventBus.js';
import { BaseCommandHandler, TransactionClient, EmitFn } from '../BaseCommandHandler.js';
import { Command } from '../types.js';
import { normalizeWhatsAppPhone } from '../../integrations/whatsapp/IWhatsAppProvider.js';

export const START_CONVERSATION = 'chat.start_conversation';

export interface StartConversationPayload {
  driverId?: string;
  phone?: string;
  title?: string;
}

export interface StartConversationResult {
  id: string;
  title: string;
  phone: string | null;
  driverId: string | null;
  created: boolean;
}

export class StartConversationCommandHandler extends BaseCommandHandler<StartConversationPayload, StartConversationResult> {
  readonly commandType = START_CONVERSATION;

  constructor(prisma: PrismaClient, eventBus: PgBossEventBus) {
    super(prisma, eventBus);
  }

  protected async handle(
    command: Command<StartConversationPayload>,
    tx: TransactionClient,
    _emit: EmitFn,
  ): Promise<StartConversationResult> {
    const orgId = command.orgId;
    const driverId = command.payload.driverId?.trim() || undefined;
    const phone = normalizeWhatsAppPhone(command.payload.phone);
    const title = command.payload.title?.trim() || '';

    if (driverId) {
      const driver = await tx.driver.findFirst({
        where: { id: driverId, orgId },
        select: { id: true, name: true, phone: true },
      });
      if (!driver) throw new Error('Driver not found');

      const existing = await tx.conversation.findFirst({
        where: { orgId, driverId: driver.id },
        orderBy: { createdAt: 'asc' },
      });
      if (existing) {
        return {
          id: existing.id,
          title: existing.title,
          phone: existing.phone,
          driverId: existing.driverId,
          created: false,
        };
      }

      const created = await tx.conversation.create({
        data: {
          orgId,
          driverId: driver.id,
          title: driver.name,
          phone: normalizeWhatsAppPhone(driver.phone) || null,
        },
      });
      return { id: created.id, title: created.title, phone: created.phone, driverId: created.driverId, created: true };
    }

    if (!phone || phone.length < 6) {
      throw new Error('Un chauffeur ou un numéro de téléphone valide est requis');
    }

    const existing = await tx.conversation.findFirst({
      where: { orgId, phone },
      orderBy: { createdAt: 'asc' },
    });
    if (existing) {
      return {
        id: existing.id,
        title: existing.title,
        phone: existing.phone,
        driverId: existing.driverId,
        created: false,
      };
    }

    const created = await tx.conversation.create({
      data: {
        orgId,
        phone,
        title: title || `Contact ${phone}`,
      },
    });
    return { id: created.id, title: created.title, phone: created.phone, driverId: created.driverId, created: true };
  }
}
