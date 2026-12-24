import { IWhatsAppProvider } from './IWhatsAppProvider.js';
import { ConsoleWhatsAppProvider } from './ConsoleWhatsAppProvider.js';
import { EvolutionWhatsAppProvider } from './EvolutionWhatsAppProvider.js';

/**
 * Picks the WhatsApp delivery provider from the environment.
 *
 * Env vars for the free open-source Evolution API gateway:
 *   EVOLUTION_API_URL       e.g. http://localhost:8080
 *   EVOLUTION_API_KEY       instance API key
 *   EVOLUTION_API_INSTANCE  instance name, e.g. open-tms
 *
 * Without them the console provider logs messages so dev/test stays hermetic.
 */
export function createWhatsAppProvider(): IWhatsAppProvider {
  const baseUrl = process.env.EVOLUTION_API_URL?.trim();
  const apiKey = process.env.EVOLUTION_API_KEY?.trim();
  const instance = process.env.EVOLUTION_API_INSTANCE?.trim();

  if (baseUrl && apiKey && instance) {
    console.log(`[WhatsApp] Evolution API provider configured (${baseUrl}, instance "${instance}")`);
    return new EvolutionWhatsAppProvider({ baseUrl, apiKey, instance });
  }

  console.log(
    '[WhatsApp] No Evolution API configured — using console provider (messages are logged, not delivered). ' +
    'Set EVOLUTION_API_URL, EVOLUTION_API_KEY and EVOLUTION_API_INSTANCE to enable WhatsApp delivery.',
  );
  return new ConsoleWhatsAppProvider();
}
