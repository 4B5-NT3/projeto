import { Router } from 'express';
import { env } from '../config/env.js';
import { createCnpjRoutes } from './cnpjRoutes.js';
import { createCepRoutes } from './cepRoutes.js';
import { createServicosRoutes } from './servicosRoutes.js';
import { createPedidosRoutes } from './pedidosRoutes.js';
import { createPagamentosRoutes } from './pagamentosRoutes.js';
import { createWebhooksRoutes } from './webhooksRoutes.js';

export function createApiRouter(services) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'portal-mei-backend',
      environment: env.nodeEnv,
      runtime: env.isVercel ? 'vercel-serverless' : 'node',
      storageMode: env.storage.mode,
      paymentProvider: 'mercadopago',
      mercadoPagoConfigured: services.mercadoPagoService.isAvailable(),
      timestamp: new Date().toISOString()
    });
  });

  router.use('/cnpj', createCnpjRoutes(services.cnpjService));
  router.use('/cep', createCepRoutes(services.cepService));
  router.use('/', createServicosRoutes(services.servicosService, services.ocupacoesService));
  router.use('/pedidos', createPedidosRoutes(services.pedidosService));
  router.use(
    '/pagamentos',
    createPagamentosRoutes({
      mercadoPagoService: services.mercadoPagoService,
      pedidosService: services.pedidosService,
      servicosService: services.servicosService
    })
  );
  router.use(
    '/webhooks',
    createWebhooksRoutes({
      mercadoPagoService: services.mercadoPagoService,
      pedidosService: services.pedidosService
    })
  );

  return router;
}
