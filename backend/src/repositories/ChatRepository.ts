import { PrismaClient, ChatMessage } from '@prisma/client';

export interface IChatRepository {
  conversations(orgId: string): Promise<any[]>;
  conversationById(id: string, orgId: string): Promise<any | null>;
  messages(conversationId: string, orgId: string, limit?: number): Promise<ChatMessage[]>;
  driverById(id: string, orgId: string): Promise<{ id: string; name: string; phone: string | null } | null>;
}

export class ChatRepository implements IChatRepository {
  constructor(private prisma: PrismaClient) {}

  async conversations(orgId: string): Promise<any[]> {
    return this.prisma.conversation.findMany({
      where: { orgId },
      orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      include: {
        driver: { select: { id: true, name: true, phone: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, body: true, direction: true, status: true, createdAt: true },
        },
      },
    });
  }

  async conversationById(id: string, orgId: string): Promise<any | null> {
    return this.prisma.conversation.findFirst({
      where: { id, orgId },
      include: {
        driver: { select: { id: true, name: true, phone: true } },
      },
    });
  }

  async messages(conversationId: string, orgId: string, limit = 200): Promise<ChatMessage[]> {
    const latest = await this.prisma.chatMessage.findMany({
      where: { conversationId, orgId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return latest.reverse();
  }

  async driverById(id: string, orgId: string): Promise<{ id: string; name: string; phone: string | null } | null> {
    return this.prisma.driver.findFirst({
      where: { id, orgId },
      select: { id: true, name: true, phone: true },
    });
  }
}
