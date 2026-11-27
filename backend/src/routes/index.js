import { Router } from 'express';
import { env } from '../config/env.js';
import { createCnpjRoutes } from './cnpjRoutes.js';
import { createCepRoutes } from './cepRoutes.js';
import { createServicosRoutes } from './servicosRoutes.js';
import { createPedidosRoutes } from './pedidosRoutes.js';

export function createApiRouter(services) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'portal-mei-backend',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString()
    });
  });

  router.use('/cnpj', createCnpjRoutes(services.cnpjService));
  router.use('/cep', createCepRoutes(services.cepService));
  router.use('/', createServicosRoutes(services.servicosService, services.ocupacoesService));
  router.use('/pedidos', createPedidosRoutes(services.pedidosService));

  return router;
}
