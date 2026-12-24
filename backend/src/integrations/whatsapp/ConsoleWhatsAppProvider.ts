import { IWhatsAppProvider, WhatsAppSendInput, WhatsAppSendResult } from './IWhatsAppProvider.js';

/**
 * Development fallback: prints the outbound WhatsApp message to the logs.
 * No message leaves the server, which keeps local runs and tests hermetic.
 */
export class ConsoleWhatsAppProvider implements IWhatsAppProvider {
  readonly name = 'console';

  async sendMessage(input: WhatsAppSendInput): Promise<WhatsAppSendResult> {
    console.log(`[WhatsApp:console] → +${input.to}: ${input.body}`);
    return { externalId: `console-${Date.now()}` };
  }
}
