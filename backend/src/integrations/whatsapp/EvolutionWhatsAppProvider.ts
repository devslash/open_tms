import { IWhatsAppProvider, WhatsAppSendInput, WhatsAppSendResult } from './IWhatsAppProvider.js';

export interface EvolutionConfig {
  baseUrl: string;
  apiKey: string;
  instance: string;
}

/**
 * Free, self-hosted WhatsApp gateway backed by Evolution API
 * (open-source, github.com/EvolutionAPI/evolution-api).
 *
 * Sends through POST {baseUrl}/message/sendText/{instance} with the `apikey`
 * header, which is the Evolution API v1/v2 text-message contract.
 */
export class EvolutionWhatsAppProvider implements IWhatsAppProvider {
  readonly name = 'evolution';

  constructor(private readonly config: EvolutionConfig) {}

  async sendMessage(input: WhatsAppSendInput): Promise<WhatsAppSendResult> {
    const baseUrl = this.config.baseUrl.replace(/\/+$/, '');
    const url = `${baseUrl}/message/sendText/${encodeURIComponent(this.config.instance)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: this.config.apiKey,
      },
      body: JSON.stringify({
        number: input.to,
        text: input.body,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Evolution API HTTP ${res.status}: ${detail.slice(0, 300)}`);
    }

    const json: any = await res.json().catch(() => ({}));
    return {
      externalId: json?.key?.id || json?.id || json?.messageId || undefined,
    };
  }
}
