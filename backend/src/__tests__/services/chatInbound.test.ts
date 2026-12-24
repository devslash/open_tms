import {
  ChatInboundService,
  parseInboundWhatsAppPayload,
  parseWhatsAppReceipts,
} from '../../services/ChatInboundService.js';
import { buildWhatsAppOutboundText } from '../../commands/chat/SendChatMessageCommand.js';

describe('parseInboundWhatsAppPayload', () => {
  it('parses an Evolution API messages.upsert payload', () => {
    const parsed = parseInboundWhatsAppPayload({
      event: 'messages.upsert',
      data: {
        key: { remoteJid: '212664112233@s.whatsapp.net', fromMe: false, id: 'MSG-1' },
        pushName: 'Ahmed',
        message: { conversation: 'Je serai en retard' },
      },
    });
    expect(parsed).toEqual({
      phone: '212664112233',
      body: 'Je serai en retard',
      contactName: 'Ahmed',
      externalId: 'MSG-1',
      orgId: undefined,
    });
  });

  it('parses a generic payload and ignores own messages', () => {
    expect(parseInboundWhatsAppPayload({ phone: '+212 600 000 001', body: 'Bonjour', id: 'm1' }))
      .toMatchObject({ phone: '212600000001', body: 'Bonjour', externalId: 'm1' });
    expect(parseInboundWhatsAppPayload({
      data: { key: { remoteJid: '212664112233@s.whatsapp.net', fromMe: true }, message: { conversation: 'x' } },
    })).toBeNull();
  });
});

describe('parseWhatsAppReceipts', () => {
  it('maps Evolution messages.update statuses', () => {
    expect(parseWhatsAppReceipts({
      event: 'messages.update',
      data: [{ key: { id: 'MSG-1' }, update: { status: 'DELIVERY_ACK' } }],
    })).toEqual([{ externalId: 'MSG-1', status: 'delivered' }]);

    expect(parseWhatsAppReceipts({
      event: 'messages.update',
      data: [{ key: { id: 'MSG-1' }, update: { status: 'READ' } }],
    })).toEqual([{ externalId: 'MSG-1', status: 'read' }]);
  });

  it('supports simple status payloads and ignores inbound upserts', () => {
    expect(parseWhatsAppReceipts({ externalId: 'MSG-2', status: 'SERVER_ACK' }))
      .toEqual([{ externalId: 'MSG-2', status: 'sent' }]);
    expect(parseWhatsAppReceipts({ event: 'messages.upsert', data: { message: { conversation: 'hi' } } }))
      .toEqual([]);
  });
});

describe('buildWhatsAppOutboundText', () => {
  it('appends the absolute attachment link once', () => {
    expect(buildWhatsAppOutboundText('Voici la facture', '/finance/invoices/inv-1', 'https://tms.example.com'))
      .toBe('Voici la facture\nhttps://tms.example.com/finance/invoices/inv-1');
    expect(buildWhatsAppOutboundText('Voir https://tms.example.com/finance/invoices/inv-1', '/finance/invoices/inv-1', 'https://tms.example.com/'))
      .toBe('Voir https://tms.example.com/finance/invoices/inv-1');
    expect(buildWhatsAppOutboundText('Sans pièce jointe', null, 'https://tms.example.com'))
      .toBe('Sans pièce jointe');
  });
});

describe('ChatInboundService.applyStatusUpdates', () => {
  it('moves statuses forward and never downgrades a read message', async () => {
    const rows = [
      { id: 'm-pending', orgId: 'org-1', status: 'pending', externalId: 'MSG-1' },
      { id: 'm-read', orgId: 'org-1', status: 'read', externalId: 'MSG-1' },
    ];
    const prisma = {
      chatMessage: {
        findMany: jest.fn().mockResolvedValue(rows),
        update: jest.fn().mockResolvedValue({}),
      },
    } as any;
    const service = new ChatInboundService(prisma);

    const updated = await service.applyStatusUpdates({
      event: 'messages.update',
      data: [
        { key: { id: 'MSG-1' }, update: { status: 'SERVER_ACK' } },
        { key: { id: 'MSG-1' }, update: { status: 'SERVER_ACK' } },
      ],
    });

    expect(updated).toBe(1);
    expect(prisma.chatMessage.update).toHaveBeenCalledWith({
      where: { id: 'm-pending', orgId: 'org-1' },
      data: { status: 'sent' },
    });
  });

  it('marks a sent message failed on provider error', async () => {
    const prisma = {
      chatMessage: {
        findMany: jest.fn().mockResolvedValue([{ id: 'm-1', orgId: 'org-1', status: 'sent', externalId: 'X' }]),
        update: jest.fn().mockResolvedValue({}),
      },
    } as any;
    const service = new ChatInboundService(prisma);

    await expect(service.applyStatusUpdates({ externalId: 'X', status: 'ERROR' })).resolves.toBe(1);
    expect(prisma.chatMessage.update).toHaveBeenCalledWith({
      where: { id: 'm-1', orgId: 'org-1' },
      data: { status: 'failed' },
    });
  });
});
