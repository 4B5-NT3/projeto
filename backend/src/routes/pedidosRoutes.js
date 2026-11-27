import { Router } from 'express';

export function createPedidosRoutes(pedidosService) {
  const router = Router();

  router.post('/', async (req, res, next) => {
    try {
      const pedido = await pedidosService.criarPedido(req.body);
      res.status(201).json(pedido);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:protocolo', async (req, res, next) => {
    try {
      const pedido = await pedidosService.consultarPedido(req.params.protocolo);
      res.json(pedido);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
