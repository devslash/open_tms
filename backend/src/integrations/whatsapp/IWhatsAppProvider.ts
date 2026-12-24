export interface WhatsAppSendInput {
  /** Recipient phone in international digits format, e.g. 2126XXXXXXXX */
  to: string;
  body: string;
}

export interface WhatsAppSendResult {
  externalId?: string;
}

/**
 * Delivery adapter for WhatsApp messages. The default is the free,
 * open-source Evolution API gateway (https://github.com/EvolutionAPI/evolution-api)
 * running on the operator's own infrastructure. When no gateway is configured
 * the console provider logs the message instead of delivering it.
 */
export interface IWhatsAppProvider {
  readonly name: string;
  sendMessage(input: WhatsAppSendInput): Promise<WhatsAppSendResult>;
}

export function normalizeWhatsAppPhone(raw: string | null | undefined): string {
  return (raw || '').replace(/[^\d]/g, '');
}
