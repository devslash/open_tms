import { PrismaClient } from '@prisma/client';
import { normalizeWhatsAppPhone } from '../integrations/whatsapp/IWhatsAppProvider.js';

export interface NormalizedInboundMessage {
  phone: string;
  body: string;
  contactName?: string;
  externalId?: string;
  orgId?: string;
}

function firstData(payload: any): any {
  const data = payload?.data;
  return Array.isArray(data) ? data[0] : data;
}

/**
 * Accepts either an Evolution API `messages.upsert` webhook or a simple
 * gateway payload `{ phone, body, contactName? }`.
 */
export function parseInboundWhatsAppPayload(payload: any): NormalizedInboundMessage | null {
  const data = firstData(payload) ?? payload;
  if (!data || typeof data !== 'object') return null;
  if (data?.key?.fromMe === true) return null;

  const remoteJid = typeof data?.key?.remoteJid === 'string' ? data.key.remoteJid.split('@')[0] : '';
  const phoneRaw = data?.phone ?? data?.from ?? data?.number ?? remoteJid;
  const phone = normalizeWhatsAppPhone(String(phoneRaw || ''));

  const body = String(
    data?.body ??
    data?.text ??
    data?.message?.conversation ??
    data?.message?.extendedTextMessage?.text ??
    data?.message?.imageMessage?.caption ??
    '',
  ).trim();

  if (!phone || !body) return null;

  return {
    phone,
    body,
    contactName: data?.contactName ?? data?.pushName ?? data?.name ?? undefined,
    externalId: data?.key?.id ?? data?.id ?? payload?.messageId ?? undefined,
    orgId: payload?.orgId ?? data?.orgId ?? undefined,
  };
}

export interface InboundResult {
  conversationId: string;
  messageId: string;
}

export type DeliveryReceiptStatus = 'sent' | 'delivered' | 'read' | 'failed';

export interface ParsedWhatsAppReceipt {
  externalId: string;
  status: DeliveryReceiptStatus;
}

const STATUS_RANK: Record<string, number> = {
  pending: 0,
  failed: 0,
  sent: 1,
  delivered: 2,
  read: 3,
};

function mapProviderStatus(raw: unknown): DeliveryReceiptStatus | null {
  const value = String(raw ?? '').trim().toUpperCase();
  if (!value) return null;
  if (['READ', 'PLAYED', 'VIEWED', '4'].includes(value)) return 'read';
  if (['DELIVERY_ACK', 'DELIVERED', 'DELIVERY', '3'].includes(value)) return 'delivered';
  if (['SERVER_ACK', 'SENT', 'ACK', '2'].includes(value)) return 'sent';
  if (['ERROR', 'FAILED', 'FAILURE'].includes(value)) return 'failed';
  return null;
}

/**
 * Parses Evolution API delivery/read receipt webhooks (`messages.update`,
 * `message-receipt.update`, `MESSAGE_RECEIPTS`) and simple status payloads
 * `{ externalId, status }`.
 */
export function parseWhatsAppReceipts(payload: any): ParsedWhatsAppReceipt[] {
  if (!payload || typeof payload !== 'object') return [];
  const event = String(payload.event ?? payload.type ?? '').toLowerCase();
  const rawData = payload.data ?? payload.messages ?? payload.receipts;
  const items: any[] = Array.isArray(rawData) ? rawData : rawData ? [rawData] : [];
  if (items.length === 0 && (payload.externalId || payload.messageId) && payload.status) {
    items.push(payload);
  }
  const isReceiptEvent = /update|receipt|ack|status/.test(event);
  const hasReceiptShape = isReceiptEvent || items.some((item) =>
    item?.update !== undefined || item?.receipt !== undefined || item?.status !== undefined || item?.state !== undefined,
  );
  if (!hasReceiptShape) return [];

  const receipts: ParsedWhatsAppReceipt[] = [];
  for (const item of items) {
    const externalId = String(item?.key?.id ?? item?.externalId ?? item?.messageId ?? item?.id ?? '').trim();
    const rawStatus = typeof item?.update === 'string'
      ? item.update
      : item?.update?.status ?? item?.status ?? item?.receipt?.status ?? item?.state;
    const status = mapProviderStatus(rawStatus);
    if (externalId && status) receipts.push({ externalId, status });
  }
  return receipts;
}

/**
 * Ingests an inbound WhatsApp message: resolves the driver (or org), stores the
 * message, and notifies the org's users so the team sees it in the bell.
 */
export class ChatInboundService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Applies provider delivery/read receipts to outbound messages. Only moves
   * forward (pending -> sent -> delivered -> read) so out-of-order webhooks
   * cannot downgrade a message that was already read.
   */
  async applyStatusUpdates(payload: any): Promise<number> {
    const receipts = parseWhatsAppReceipts(payload);
    if (receipts.length === 0) return 0;

    // Collapse several receipts for the same provider message id into the furthest status.
    const targetByExternalId = new Map<string, DeliveryReceiptStatus>();
    for (const receipt of receipts) {
      const current = targetByExternalId.get(receipt.externalId);
      if (!current) {
        targetByExternalId.set(receipt.externalId, receipt.status);
        continue;
      }
      if (receipt.status === 'failed') {
        if (current === 'sent') {
          targetByExternalId.set(receipt.externalId, 'failed');
        }
        continue;
      }
      if ((STATUS_RANK[receipt.status] ?? 0) > (STATUS_RANK[current] ?? 0)) {
        targetByExternalId.set(receipt.externalId, receipt.status);
      }
    }
    const externalIds = [...targetByExternalId.keys()];

    // tenancy-exempt: delivery receipts arrive without a tenant; the provider message id is global, and every update below is scoped to the row's orgId.
    const rows = await this.prisma.chatMessage.findMany({
      where: { externalId: { in: externalIds } },
      select: { id: true, orgId: true, status: true, externalId: true },
    });
    let updated = 0;
    for (const row of rows) {
      const nextStatus = row.externalId ? targetByExternalId.get(row.externalId) : undefined;
      if (!nextStatus) continue;
      if (nextStatus === 'failed') {
        if (row.status === 'failed' || row.status === 'read') continue;
      } else if ((STATUS_RANK[nextStatus] ?? 0) <= (STATUS_RANK[row.status] ?? 0)) {
        continue;
      }
      await this.prisma.chatMessage.update({
        where: { id: row.id, orgId: row.orgId },
        data: { status: nextStatus },
      });
      updated++;
    }
    return updated;
  }

  /** Entry point for the WhatsApp webhook: receipts first, then inbound messages. */
  async processWebhook(payload: any): Promise<InboundResult | { statusUpdated: number } | null> {
    const statusUpdated = await this.applyStatusUpdates(payload);
    if (statusUpdated > 0 && !parseInboundWhatsAppPayload(payload)) {
      return { statusUpdated };
    }
    return this.handleInbound(payload);
  }

  async handleInbound(payload: any): Promise<InboundResult | null> {
    const inbound = parseInboundWhatsAppPayload(payload);
    if (!inbound) return null;

    // Phone numbers are stored formatted ("+212 664 11 22 33") while gateways send
    // digits only, so match on normalized digits instead of a SQL substring.
    // tenancy-exempt: the webhook has no tenant yet; it resolves the org from the sender's normalized phone, then scopes every subsequent read and write to that org.
    const phoneMatches = await this.prisma.driver.findMany({
      where: { phone: { not: null } },
      select: { id: true, orgId: true, name: true, phone: true },
    });
    const driver = phoneMatches.find((d) => normalizeWhatsAppPhone(d.phone) === inbound.phone) ?? null;

    // Tenant resolution: explicit orgId, matched driver's org, or configured default.
    const allowedOrgId = inbound.orgId || driver?.orgId || process.env.WHATSAPP_DEFAULT_ORG_ID || null;
    if (driver && allowedOrgId && driver.orgId !== allowedOrgId) {
      return null;
    }
    const orgId = allowedOrgId;
    if (!orgId) {
      console.warn(`[ChatInbound] No organization resolved for WhatsApp message from ${inbound.phone}`);
      return null;
    }

    const displayName = inbound.contactName?.trim() || driver?.name || `Contact ${inbound.phone}`;

    let conversation = driver
      ? await this.prisma.conversation.findFirst({ where: { orgId, driverId: driver.id }, orderBy: { createdAt: 'asc' } })
      : null;
    if (!conversation) {
      conversation = await this.prisma.conversation.findFirst({ where: { orgId, phone: inbound.phone }, orderBy: { createdAt: 'asc' } });
    }
    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: {
          orgId,
          driverId: driver?.id ?? null,
          title: driver?.name || displayName,
          phone: inbound.phone,
        },
      });
    }

    // Idempotency: gateways retry webhooks; skip a message we already stored.
    if (inbound.externalId) {
      const duplicate = await this.prisma.chatMessage.findFirst({
        where: { orgId, externalId: inbound.externalId },
        select: { id: true, conversationId: true },
      });
      if (duplicate) {
        return { conversationId: duplicate.conversationId, messageId: duplicate.id };
      }
    }

    const message = await this.prisma.chatMessage.create({
      data: {
        orgId,
        conversationId: conversation.id,
        direction: 'inbound',
        senderType: 'driver',
        senderId: driver?.id ?? null,
        senderName: displayName,
        body: inbound.body.slice(0, 4000),
        status: 'received',
        externalId: inbound.externalId ?? null,
      },
    });

    await this.prisma.conversation.update({
      where: { id: conversation.id, orgId },
      data: { lastMessageAt: new Date() },
    });

    const users = await this.prisma.user.findMany({
      where: { organizationId: orgId, active: true },
      select: { id: true },
    });
    if (users.length > 0) {
      const preview = inbound.body.length > 140 ? `${inbound.body.slice(0, 140)}…` : inbound.body;
      await this.prisma.notification.createMany({
        data: users.map((user) => ({
          userId: user.id,
          orgId,
          title: `Nouveau message WhatsApp de ${displayName}`,
          body: preview,
          category: 'chat',
          severity: 'info',
          entityType: 'conversation',
          entityId: conversation!.id,
          actionUrl: `/messages?conversation=${conversation!.id}`,
          eventType: 'chat.message_received',
        })),
      });
    }

    return { conversationId: conversation.id, messageId: message.id };
  }
}
