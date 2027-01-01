import Fastify from 'fastify';
import { BRAND } from '@open-tms/shared';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUI from '@fastify/swagger-ui';
import { validateProductionEnv } from './config/validateEnv.js';
import prismaPlugin from './plugins/prisma.js';
import errorHandlerPlugin from './plugins/errorHandler.js';
import { registerDependencies } from './di/index.js';
import { container } from './di/container.js';
import { TOKENS } from './di/tokens.js';
import { IQueueAdapter } from './queue/IQueueAdapter.js';
import { QUEUES } from './queue/events.js';
import { createInboundWebhookWorker } from './workers/inboundWebhookWorker.js';
import { createDocumentGenerationWorker } from './workers/documentGenerationWorker.js';
import type { IDocumentGenerationService } from './services/DocumentGenerationService.js';
import type { IGeneratedDocumentRepository } from './repositories/GeneratedDocumentRepository.js';
import { createEtaMonitorWorker, registerEtaMonitorSchedule, ETA_MONITOR_QUEUE } from './workers/etaMonitorWorker.js';
import { createSlaMonitorWorker, registerSlaMonitorSchedule, SLA_MONITOR_QUEUE } from './workers/slaMonitorWorker.js';
import { createCutoffMonitorWorker, registerCutoffMonitorSchedule, CUTOFF_MONITOR_QUEUE } from './workers/cutoffMonitorWorker.js';
import { ShipmentCutoffMonitorService } from './services/cutoff/ShipmentCutoffMonitorService.js';
import { createOrderAutoArchiveWorker, registerOrderAutoArchiveSchedule, ORDER_AUTO_ARCHIVE_QUEUE } from './workers/orderAutoArchiveWorker.js';
import { OrderAutoArchiveService } from './services/OrderAutoArchiveService.js';
import { createCarrierUserAnonymizeWorker, registerCarrierUserAnonymizeSchedule, CARRIER_USER_ANONYMIZE_QUEUE } from './workers/carrierUserAnonymizeWorker.js';
import { CarrierUserAnonymizationService } from './services/CarrierUserAnonymizationService.js';
import { registerEventHandlers } from './events/registerHandlers.js';
import { ICommandBus } from './commands/CommandBus.js';
import type { IEventBus } from './events/IEventBus.js';
import { createWebhookRetryWorker, registerWebhookRetrySchedule, WEBHOOK_RETRY_QUEUE } from './workers/webhookRetryWorker.js';
import { createWhatsAppOutboundWorker } from './workers/whatsappWorker.js';
import { createWhatsAppProvider } from './integrations/whatsapp/createWhatsAppProvider.js';
import { CustomerWebhookDeliveryService } from './services/webhooks/CustomerWebhookDeliveryService.js';
import {
  createQuoteExpirationWorker, registerQuoteExpirationSchedule, QUOTE_EXPIRATION_QUEUE,
  createInvoiceOverdueWorker, registerInvoiceOverdueSchedule, INVOICE_OVERDUE_QUEUE,
  createInvoiceDueSoonWorker, registerInvoiceDueSoonSchedule, INVOICE_DUE_SOON_QUEUE,
  createInvoiceConsolidationWorker, registerInvoiceConsolidationSchedule, INVOICE_CONSOLIDATION_QUEUE,
  createCarrierPaymentBatchWorker, registerCarrierPaymentBatchSchedule, CARRIER_PAYMENT_BATCH_QUEUE,
} from './workers/financialCronWorkers.js';
import { ISlaEvaluationService } from './services/SlaEvaluationService.js';
import { OrderDeliveryService } from './services/OrderDeliveryService.js';
import { ArrivalCriteriaEvaluationService } from './services/ArrivalCriteriaEvaluationService.js';
import { IShipmentEtaMonitorService } from './services/routing/ShipmentEtaMonitorService.js';
import {
  createCarrierTrackingPollWorker, registerCarrierTrackingPollSchedule, CARRIER_TRACKING_POLL_QUEUE,
} from './workers/carrierTrackingPollWorker.js';
import { CarrierTrackingService } from './services/carrierTracking/CarrierTrackingService.js';
import { ICarrierTrackingIntegrationRepository } from './repositories/CarrierTrackingIntegrationRepository.js';
import type { ITradingPartnerRepository } from './repositories/TradingPartnerRepository.js';
import type { IOutboundEdiDeliveryService } from './services/OutboundEdiDeliveryService.js';
import { authenticateJWT } from './middleware/jwtAuth.js';
import { registerStrictOrgScope } from './auth/orgScopeMiddleware.js';
import { registerLicenseGate } from './license/licenseGate.js';
import { isLicenceEnforced } from './license/licenseProfile.js';
import type { LicenseService } from './license/LicenseService.js';
import { registerCorePublicRoutes, registerCoreAuthenticatedRoutes } from './routes/modules/core.js';
import { registerFinancePublicRoutes, registerFinanceAuthenticatedRoutes } from './routes/modules/finance.js';
import { registerQualityPublicRoutes, registerQualityAuthenticatedRoutes } from './routes/modules/quality.js';
import { registerTmsPublicRoutes, registerTmsAuthenticatedRoutes } from './routes/modules/tms.js';

const server = Fastify({
  logger: true,
  trustProxy: process.env.TRUST_PROXY === 'true',
});

async function start() {
  validateProductionEnv();

  // CORS: restrict origins in production, allow all in dev
  const allowedOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map(o => o.trim())
    : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000'];
  await server.register(cors, {
    origin: process.env.NODE_ENV === 'production' ? allowedOrigins : true,
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  });

  // Baseline API rate limit (security rule). Keyed by authenticated principal when available,
  // otherwise by IP. Auth endpoints should use stricter per-route limits.
  await server.register(rateLimit, {
    global: true,
    hook: 'preHandler',
    max: Number(process.env.RATE_LIMIT_MAX || 300),
    timeWindow: process.env.RATE_LIMIT_WINDOW || '1 minute',
    keyGenerator: (req) => {
      const authUser = (req as any).user;
      if (authUser?.sub || authUser?.id) return `user:${authUser.sub || authUser.id}`;
      const carrier = (req as any).carrierUser;
      if (carrier?.sub) return `carrier:${carrier.sub}`;
      const customer = (req as any).customerUser;
      if (customer?.sub) return `customer:${customer.sub}`;
      const apiKey = req.headers['x-api-key'];
      if (typeof apiKey === 'string' && apiKey.length > 0) return `apikey:${apiKey.slice(0, 16)}`;
      return req.ip;
    },
  });

  // Security headers for API responses (defense in depth; Caddy also sets them in TLS mode).
  server.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    if (process.env.NODE_ENV === 'production') {
      reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
  });
  // After CORS, so forwarded responses still carry the CORS headers.
  await server.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } });
  await server.register(swagger, {
    openapi: {
      info: { title: `${BRAND.name} API`, version: '0.1.0' },
      components: {
        securitySchemes: {
          ApiKeyAuth: {
            type: 'apiKey',
            in: 'header',
            name: 'x-api-key',
            description: 'Customer-scoped API key. Create one via POST /api/v1/api-keys with a customerId. Can also be passed as Authorization: Bearer <key>.'
          },
          BearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Internal user JWT from POST /api/v1/auth/login. Required for most admin/back-office endpoints.'
          }
        }
      },
      // Default security requirement for any operation that doesn't declare
      // its own `security` array. Most routes sit behind the global
      // authenticateJWT hook (see the authenticatedRoutes block below), so
      // BearerAuth is the sane default; self-authenticating routes (login,
      // customer/carrier portals, ApiKeyAuth-scoped endpoints, etc.) already
      // override this with their own per-route `security`.
      security: [{ BearerAuth: [] }]
    }
  });
  // Only expose Swagger UI in non-production environments
  if (process.env.NODE_ENV !== 'production') {
    await server.register(swaggerUI, { routePrefix: '/docs' });
  }
  await server.register(prismaPlugin);
  await server.register(errorHandlerPlugin);

  // Initialize Dependency Injection Container
  registerDependencies(server.prisma);

  // Licence: verified offline on boot, then re-checked by the service's timer. Registered before
  // any route so the gate covers every mutating route.
  const licenseService = container.resolve<LicenseService>(TOKENS.ILicenseService);
  await licenseService.start();
  registerLicenseGate(server, () => licenseService.current());
  server.log.info(`Profil de build : ${isLicenceEnforced() ? 'client (licence exigée)' : 'demo (licence non exigée)'}`);
  server.addHook('onClose', async () => licenseService.stop());

  // Seed built-in shipment types (idempotent)
  try {
    const { seedBuiltInShipmentTypes } = await import('./bootstrap/seedShipmentTypes.js');
    await seedBuiltInShipmentTypes(server.prisma);
  } catch (err) {
    server.log.warn(`[Bootstrap] Shipment type seed failed: ${(err as Error).message}`);
  }

  // Health check (liveness)
  server.get('/health', async () => ({ status: 'ok' }));

  // Readiness check (DB reachable). Used by deploy/scripts; not a substitute for liveness.
  server.get('/ready', async (_req, reply) => {
    try {
      await server.prisma.$queryRaw`SELECT 1`;
      return { status: 'ready' };
    } catch {
      return reply.code(503).send({ status: 'not_ready' });
    }
  });

  // ── Public & self-authenticating routes ──────────────────────────────
  // These routes either need no auth or manage their own auth internally.
  // Each is registered at the root level so the global JWT hook does NOT apply.

  await registerCorePublicRoutes(server);
  await registerFinancePublicRoutes(server);
  await registerQualityPublicRoutes(server);
  await registerTmsPublicRoutes(server);

  // ── Authenticated routes (require JWT) ───────────────────────────────
  // All routes below require a valid internal user JWT token.
  // The onRequest hook rejects unauthenticated requests with 401 before
  // the route handler runs.
  await server.register(async function authenticatedRoutes(app) {
    app.addHook('onRequest', authenticateJWT);
    await registerStrictOrgScope(app);
    await registerCoreAuthenticatedRoutes(app);
    await registerFinanceAuthenticatedRoutes(app);
    await registerQualityAuthenticatedRoutes(app);
    await registerTmsAuthenticatedRoutes(app);
  });

  // Start queue adapter (needed for publishing events, even if workers run elsewhere)
  try {
    const queue = container.resolve<IQueueAdapter>(TOKENS.IQueueAdapter);
    await queue.start();
    server.log.info('Queue adapter started');

    // Register embedded workers ONLY if no separate worker container is running.
    // Set DISABLE_EMBEDDED_WORKERS=true when using `docker compose up` with the worker service.
    if (process.env.DISABLE_EMBEDDED_WORKERS !== 'true') {
      // CQRS event handlers (projections, audit, notifications) — wired in the
      // backend process for dev. In prod with a separate worker container,
      // DISABLE_EMBEDDED_WORKERS=true keeps these out so they aren't processed twice; this process
      // then runs no handlers, so its events go to the dispatch queue for the worker (#327).
      try {
        const eventBus = container.resolve<IEventBus>(TOKENS.IEventBus);
        // With the command bus, the command-driven handlers (issue engine, route planning) run
        // here too, as they do in the standalone worker (#327).
        await registerEventHandlers(
          eventBus, server.prisma, undefined, undefined, undefined,
          container.resolve<ICommandBus>(TOKENS.ICommandBus),
        );
        await eventBus.start();
        server.log.info('Embedded event handlers registered (projections + audit + notifications)');
      } catch (err) {
        server.log.warn('Failed to register embedded event handlers: ' + (err as Error).message);
      }

      const webhookCommandBus = container.resolve<any>(TOKENS.ICommandBus);
      const deliveryService = new OrderDeliveryService(server.prisma, webhookCommandBus);
      const arrivalCriteriaService = new ArrivalCriteriaEvaluationService(
        server.prisma, deliveryService, webhookCommandBus, container.resolve(TOKENS.IGeofenceRepository),
      );
      // Legacy outbound carrier/tracking workers removed — replaced by Edi856AutoSendHandler + Edi810AutoSendHandler
      await queue.subscribe(QUEUES.INBOUND_WEBHOOK, createInboundWebhookWorker(server.prisma, deliveryService, arrivalCriteriaService));

      // WhatsApp outbound worker (free self-hosted Evolution API gateway, console fallback)
      try {
        const whatsappProvider = createWhatsAppProvider();
        await queue.subscribe(QUEUES.CHAT_OUTBOUND, createWhatsAppOutboundWorker(server.prisma, whatsappProvider));
        server.log.info(`WhatsApp outbound worker registered (provider: ${whatsappProvider.name})`);
      } catch (err) {
        server.log.warn('WhatsApp outbound worker failed to register: ' + (err as Error).message);
      }

      // Async document generation worker. Pulls PDF rendering off the
      // request path; clients poll /api/v1/documents/jobs/:correlationId
      // for completion.
      try {
        const docService = container.resolve<IDocumentGenerationService>(TOKENS.IDocumentGenerationService);
        const docRepo = container.resolve<IGeneratedDocumentRepository>(TOKENS.IGeneratedDocumentRepository);
        await queue.subscribe(QUEUES.DOCUMENT_GENERATION, createDocumentGenerationWorker(docService, docRepo));
        server.log.info('Document generation worker registered');
      } catch (err) {
        server.log.warn('Document generation worker failed to register: ' + (err as Error).message);
      }

      // ETA Monitor — register cron schedule and worker if routing provider is configured
      if (process.env.ROUTING_PROVIDER && process.env.ROUTING_PROVIDER !== 'none') {
        try {
          const etaMonitorService = container.resolve<IShipmentEtaMonitorService>(TOKENS.IShipmentEtaMonitorService);
          const boss = (queue as any).boss; // Access pg-boss instance for schedule()
          if (boss) {
            await registerEtaMonitorSchedule(boss);
            await queue.subscribe(ETA_MONITOR_QUEUE, createEtaMonitorWorker(etaMonitorService));
            server.log.info(`ETA monitor worker registered (provider: ${process.env.ROUTING_PROVIDER})`);
          }
        } catch (err) {
          server.log.warn('ETA monitor worker failed to register: ' + (err as Error).message);
        }
      }

      // Cutoff-at-risk monitor — register cron schedule and worker (always enabled)
      try {
        const cutoffBoss = (queue as any).boss;
        if (cutoffBoss) {
          const eventBus = container.resolve<any>(TOKENS.IEventBus);
          const cutoffService = new ShipmentCutoffMonitorService(server.prisma, eventBus);
          await registerCutoffMonitorSchedule(cutoffBoss);
          await queue.subscribe(CUTOFF_MONITOR_QUEUE, createCutoffMonitorWorker(cutoffService));
          server.log.info('Agent de surveillance du seuil de risque enregistré');
        }
      } catch (err) {
        server.log.warn('L\'agent de surveillance du seuil de risque n\'a pas pu être enregistré : ' + (err as Error).message);
      }

      // Order auto-archive worker — archives delivered/cancelled orders after the retention window
      try {
        const archiveBoss = (queue as any).boss;
        if (archiveBoss) {
          const commandBus = container.resolve<any>(TOKENS.ICommandBus);
          const retentionDays = Number(process.env.ORDER_AUTO_ARCHIVE_DAYS) || 30;
          const archiveService = new OrderAutoArchiveService(server.prisma, commandBus, retentionDays);
          await registerOrderAutoArchiveSchedule(archiveBoss);
          await queue.subscribe(ORDER_AUTO_ARCHIVE_QUEUE, createOrderAutoArchiveWorker(archiveService));
          server.log.info(`Agent d'archivage automatique des commandes enregistré (rétention : ${retentionDays} jours)`);
        }
      } catch (err) {
        server.log.warn('L\'agent d\'archivage automatique des commandes n\'a pas pu être enregistré : ' + (err as Error).message);
      }

      // Carrier-user anonymisation worker — scrubs PII from portal users whose
      // carrier has been archived/deleted for longer than the retention window.
      try {
        const anonBoss = (queue as any).boss;
        if (anonBoss) {
          const anonDays = Number(process.env.CARRIER_USER_ANONYMIZE_DAYS) || 365;
          const anonService = new CarrierUserAnonymizationService(server.prisma, anonDays);
          await registerCarrierUserAnonymizeSchedule(anonBoss);
          await queue.subscribe(CARRIER_USER_ANONYMIZE_QUEUE, createCarrierUserAnonymizeWorker(anonService));
          server.log.info(`Agent d'anonymisation des utilisateurs du transporteur enregistré (rétention : ${anonDays} jours)`);
        }
      } catch (err) {
        server.log.warn('L\'agent d\'anonymisation des utilisateurs du transporteur n\'a pas pu être enregistré : ' + (err as Error).message);
      }

      // Webhook retry worker — re-sends failed CustomerWebhookDelivery rows with exponential backoff
      try {
        const retryBoss = (queue as any).boss;
        if (retryBoss) {
          const deliveryService = new CustomerWebhookDeliveryService(server.prisma);
          await registerWebhookRetrySchedule(retryBoss);
          await queue.subscribe(WEBHOOK_RETRY_QUEUE, createWebhookRetryWorker(deliveryService));
          server.log.info('Agent de réessai des webhooks enregistré');
        }
      } catch (err) {
        server.log.warn('L\'agent de réessai des webhooks n\'a pas pu être enregistré : ' + (err as Error).message);
      }

      // SLA Monitor — register cron schedule and worker (always enabled)
      try {
        const slaService = container.resolve<ISlaEvaluationService>(TOKENS.ISlaEvaluationService);
        const slaBoss = (queue as any).boss;
        if (slaBoss) {
          await registerSlaMonitorSchedule(slaBoss);
          await queue.subscribe(SLA_MONITOR_QUEUE, createSlaMonitorWorker(server.prisma, slaService));
          server.log.info('Agent de surveillance SLA enregistré');
        }
      } catch (err) {
        server.log.warn('L\'agent de surveillance SLA n\'a pas pu être enregistré : ' + (err as Error).message);
      }

      // Financial cron workers — always enabled
      try {
        const finBoss = (queue as any).boss;
        if (finBoss) {
          await registerQuoteExpirationSchedule(finBoss);
          await queue.subscribe(QUOTE_EXPIRATION_QUEUE, createQuoteExpirationWorker(server.prisma));
          await registerInvoiceOverdueSchedule(finBoss);
          await queue.subscribe(INVOICE_OVERDUE_QUEUE, createInvoiceOverdueWorker(server.prisma));
          await registerInvoiceDueSoonSchedule(finBoss);
          await queue.subscribe(INVOICE_DUE_SOON_QUEUE, createInvoiceDueSoonWorker(server.prisma));
          await registerInvoiceConsolidationSchedule(finBoss);
          await queue.subscribe(INVOICE_CONSOLIDATION_QUEUE, createInvoiceConsolidationWorker(server.prisma));
          await registerCarrierPaymentBatchSchedule(finBoss);
          await queue.subscribe(CARRIER_PAYMENT_BATCH_QUEUE, createCarrierPaymentBatchWorker(server.prisma));
          server.log.info('Agents cron financiers enregistrés (expiration des devis, factures en retard, factures à échéance prochaine, consolidation des factures, lot de paiement des transporteurs)');
        }
      } catch (err) {
        server.log.warn('Les agents cron financiers n\'ont pas pu être enregistrés : ' + (err as Error).message);
      }

      // Carrier Tracking Poll -- register cron schedule and worker (always enabled)
      try {
        const carrierTrackingService = container.resolve<CarrierTrackingService>(TOKENS.ICarrierTrackingService);
        const carrierTrackingRepo = container.resolve<ICarrierTrackingIntegrationRepository>(TOKENS.ICarrierTrackingIntegrationRepository);
        const ctBoss = (queue as any).boss;
        if (ctBoss) {
          await registerCarrierTrackingPollSchedule(ctBoss);
          await queue.subscribe(
            CARRIER_TRACKING_POLL_QUEUE,
            createCarrierTrackingPollWorker(server.prisma, carrierTrackingService, carrierTrackingRepo),
          );
          server.log.info('Agent de sondage du suivi des transporteurs enregistré');
        }
      } catch (err) {
        server.log.warn('L\'agent de sondage du suivi des transporteurs n\'a pas pu être enregistré : ' + (err as Error).message);
      }

      // EDI Retry Worker — retries failed outbound EDI deliveries
      try {
        const ediRetryBoss = (queue as any).boss;
        if (ediRetryBoss) {
          const { createEdiRetryWorker, registerEdiRetrySchedule, EDI_RETRY_QUEUE } = await import('./workers/ediRetryWorker.js');
          const ediPartnerRepo = container.resolve<ITradingPartnerRepository>(TOKENS.ITradingPartnerRepository);
          const ediDeliveryService = container.resolve<IOutboundEdiDeliveryService>(TOKENS.IOutboundEdiDeliveryService);
          await registerEdiRetrySchedule(ediRetryBoss);
          await queue.subscribe(EDI_RETRY_QUEUE, createEdiRetryWorker(server.prisma, ediPartnerRepo, ediDeliveryService));
          server.log.info('Agent de réessai EDI enregistré');
        }
      } catch (err) {
        server.log.warn('L\'agent de réessai EDI n\'a pas pu être enregistré : ' + (err as Error).message);
      }

      server.log.info('Travailleurs de file d\'attente intégrés enregistrés (définir DISABLE_EMBEDDED_WORKERS=true pour utiliser un conteneur de travailleur séparé)');
    } else {
      server.log.info('Travailleurs intégrés désactivés — utilisation d\'un conteneur de travailleur séparé');
    }

    // Graceful shutdown
    server.addHook('onClose', async () => {
      server.log.info('Arrêt de l\'adaptateur de file d\'attente...');
      await queue.stop();
    });
  } catch (err) {
    server.log.warn('L\'adaptateur de file d\'attente n\'a pas pu démarrer, exécution sans traitement de file d\'attente : ' + (err as Error).message);
  }

  // Start the server with automatic port retry
  const preferredPort = Number(process.env.PORT || 3001);
  let port = preferredPort;
  let attempts = 0;
  const maxAttempts = 10;

  while (attempts < maxAttempts) {
    try {
      await server.listen({ port, host: '0.0.0.0' });
      server.log.info(`API running on http://localhost:${port}`);
      if (port !== preferredPort) {
        server.log.warn(`Port ${preferredPort} was unavailable, using port ${port} instead`);
        server.log.warn(`Update VITE_API_URL in frontend/.env to: http://localhost:${port}`);
      }
      break;
    } catch (err: any) {
      if (err.code === 'EADDRINUSE') {
        attempts++;
        port++;
        if (attempts < maxAttempts) {
          server.log.warn(`Port ${port - 1} is in use, trying ${port}...`);
        } else {
          server.log.error(`Could not find available port after ${maxAttempts} attempts`);
          throw err;
        }
      } else {
        throw err;
      }
    }
  }
}

// Start the application
start().catch((err) => {
  server.log.error(err);
  process.exit(1);
});
