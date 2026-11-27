import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { createCnpjService } from './services/cnpjService.js';
import { createCepService } from './services/cepService.js';
import { createOcupacoesService } from './services/ocupacoesService.js';
import { createMercadoPagoService } from './services/mercadoPagoService.js';
import { createServicosService } from './services/servicosService.js';
import { createPedidosService } from './services/pedidosService.js';
import { createApiRouter } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

export function createApp(overrides = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const corsOrigin = overrides.corsOrigin ?? env.corsOrigin;
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || corsOrigin === '*') return callback(null, true);
        if (Array.isArray(corsOrigin) && corsOrigin.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      }
    })
  );

  app.use(express.json({ limit: '100kb' }));

  const mercadoPagoConfig = overrides.mercadoPagoConfig ?? env.mercadoPago;
  const mercadoPagoService =
    overrides.mercadoPagoService ||
    createMercadoPagoService({
      config: mercadoPagoConfig,
      appPublicUrl: overrides.appPublicUrl ?? env.appPublicUrl,
      paymentClient: overrides.mpPaymentClient ?? null,
      preferenceClient: overrides.mpPreferenceClient ?? null
    });

  const servicosService =
    overrides.servicosService ||
    createServicosService({
      mercadoPagoService,
      mercadoPagoConfig,
      supportConfig: overrides.supportConfig ?? env.support
    });

  const services = {
    cnpjService:
      overrides.cnpjService ||
      createCnpjService({ fetchImpl: overrides.fetchImpl ?? fetch }),
    cepService:
      overrides.cepService ||
      createCepService({ fetchImpl: overrides.fetchImpl ?? fetch }),
    ocupacoesService:
      overrides.ocupacoesService || createOcupacoesService(),
    mercadoPagoService,
    servicosService,
    pedidosService:
      overrides.pedidosService ||
      createPedidosService({
        servicosService,
        storagePath: overrides.ordersStoragePath ?? env.storage.ordersPath
      })
  };

  app.get('/', (_req, res) => {
    res.json({
      service: 'portal-mei-backend',
      status: 'ok',
      paymentProvider: 'mercadopago',
      health: '/api/health'
    });
  });

  app.use('/api', createApiRouter(services));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
