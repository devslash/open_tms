import { buildServer } from './app.js';
import { loadConfig } from './config.js';
import { createPrismaClient } from './db/client.js';
import { loadSigningKeyFile, rawPublicKeyBase64 } from './crypto/signingKey.js';
import { PrismaLicenseRepository } from './repositories/PrismaLicenseRepository.js';

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const privateKey = loadSigningKeyFile(config.privateKeyFile);

  if (config.publicKeyBase64 && config.publicKeyBase64 !== rawPublicKeyBase64(privateKey)) {
    throw new Error('LICENSE_PUBLIC_KEY ne correspond pas à la clé privée chargée.');
  }

  const prisma = createPrismaClient(config.databaseUrl);
  const app = await buildServer({
    repository: new PrismaLicenseRepository(prisma),
    privateKey,
    trustProxy: config.trustProxy,
  });
  app.addHook('onClose', async () => {
    await prisma.$disconnect();
  });

  await app.listen({ host: config.host, port: config.port });
}

main().catch((err: Error) => {
  console.error(`Démarrage du serveur de licences impossible : ${err.message}`);
  process.exit(1);
});
