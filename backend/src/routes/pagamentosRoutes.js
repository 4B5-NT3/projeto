import { Router } from 'express';
import { AppError } from '../middlewares/errorHandler.js';
import { mapMercadoPagoStatusToOrderStatus } from '../services/mercadoPagoService.js';

function getRequestOrigin(req) {
  const host = req.get('host');
  if (!host) return '';
  return `${req.protocol}://${host}`;
}

export function createPagamentosRoutes({
  mercadoPagoService,
  pedidosService,
  servicosService
}) {
  const router = Router();

  router.get('/config', (_req, res) => {
    res.json(mercadoPagoService.getPublicConfig());
  });

  router.post('/pix', async (req, res, next) => {
    try {
      const protocolo = String(req.body?.protocolo || '').trim().toUpperCase();
      if (!protocolo) {
        throw new AppError('Informe o protocolo do pedido para gerar o Pix.', 400);
      }

      const pedido = await pedidosService.obterPedidoInterno(protocolo);
      const servico = servicosService.obterServico(pedido.servicoSlug);

      const existingPix = pedido.pagamentoMp?.pix;
      const isExistingValid =
        existingPix?.qrCode &&
        existingPix?.status === 'pending' &&
        (!existingPix.dateOfExpiration || Date.parse(existingPix.dateOfExpiration) > Date.now() + 60_000);

      if (isExistingValid) {
        return res.json({
          protocolo: pedido.protocolo,
          ...existingPix
        });
      }

      const pix = await mercadoPagoService.criarPagamentoPix({
        pedido,
        servico,
        pagador: pedido.dados,
        requestPublicUrl: getRequestOrigin(req)
      });

      await pedidosService.atualizarPagamentoPedido(pedido.protocolo, {
        status: mapMercadoPagoStatusToOrderStatus(pix.status),
        pagamentoMp: {
          mpPaymentId: pix.paymentId,
          mpStatus: pix.status,
          mpStatusDetail: pix.statusDetail,
          pix
        }
      });

      return res.status(201).json({
        protocolo: pedido.protocolo,
        ...pix
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/checkout', async (req, res, next) => {
    try {
      const protocolo = String(req.body?.protocolo || '').trim().toUpperCase();
      if (!protocolo) {
        throw new AppError('Informe o protocolo do pedido para gerar o checkout.', 400);
      }

      const pedido = await pedidosService.obterPedidoInterno(protocolo);
      const servico = servicosService.obterServico(pedido.servicoSlug);

      const existingCheckout = pedido.pagamentoMp?.checkoutPro;
      if (existingCheckout?.checkoutUrl) {
        return res.json({
          protocolo: pedido.protocolo,
          ...existingCheckout
        });
      }

      const checkout = await mercadoPagoService.criarPreferenciaCheckoutPro({
        pedido,
        servico,
        pagador: pedido.dados,
        requestPublicUrl: getRequestOrigin(req)
      });

      await pedidosService.atualizarPagamentoPedido(pedido.protocolo, {
        pagamentoMp: {
          mpPreferenceId: checkout.preferenceId,
          checkoutPro: checkout
        }
      });

      return res.status(201).json({
        protocolo: pedido.protocolo,
        ...checkout
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:paymentId/status', async (req, res, next) => {
    try {
      const info = await mercadoPagoService.consultarPagamento(req.params.paymentId);
      const orderStatus = mapMercadoPagoStatusToOrderStatus(info.status);

      if (info.externalReference) {
        await pedidosService.atualizarPagamentoPedido(info.externalReference, {
          status: orderStatus,
          pagamentoMp: {
            mpPaymentId: info.paymentId,
            mpStatus: info.status,
            mpStatusDetail: info.statusDetail
          }
        });
      }

      res.json({
        ...info,
        protocolo: info.externalReference || null,
        pedidoStatus: orderStatus
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
