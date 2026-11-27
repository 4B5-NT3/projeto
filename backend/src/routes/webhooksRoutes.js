import { Router } from 'express';
import { mapMercadoPagoStatusToOrderStatus } from '../services/mercadoPagoService.js';

export function createWebhooksRoutes({ mercadoPagoService, pedidosService }) {
  const router = Router();

  router.post('/mercadopago', async (req, res, next) => {
    try {
      const xSignature = req.headers['x-signature'];
      const xRequestId = req.headers['x-request-id'];
      const queryDataId = req.query['data.id'] ?? req.query.id;
      const bodyDataId = req.body?.data?.id;
      const dataId = queryDataId ?? bodyDataId;

      const verification = mercadoPagoService.validarAssinaturaWebhook({
        xSignature,
        xRequestId,
        dataId
      });

      if (!verification.valid) {
        return res.status(401).json({ error: 'Assinatura de webhook inválida.' });
      }

      const eventType = String(req.body?.type || req.query?.type || req.query?.topic || '').toLowerCase();
      const action = String(req.body?.action || '').toLowerCase();
      const isPaymentEvent = eventType === 'payment' || action.startsWith('payment.');

      let synced = false;
      let orderStatus = null;

      if (isPaymentEvent && dataId && mercadoPagoService.isAvailable()) {
        const paymentInfo = await mercadoPagoService.consultarPagamento(String(dataId));
        orderStatus = mapMercadoPagoStatusToOrderStatus(paymentInfo.status);

        if (paymentInfo.externalReference) {
          await pedidosService.atualizarPagamentoPedido(paymentInfo.externalReference, {
            status: orderStatus,
            pagamentoMp: {
              mpPaymentId: paymentInfo.paymentId,
              mpStatus: paymentInfo.status,
              mpStatusDetail: paymentInfo.statusDetail
            }
          });
          synced = true;
        }
      }

      return res.status(200).json({
        received: true,
        verifiedBySecret: verification.verifiedBySecret,
        synced,
        ...(orderStatus ? { pedidoStatus: orderStatus } : {})
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
