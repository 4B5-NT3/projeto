import { Router } from 'express';

export function createServicosRoutes(servicosService, ocupacoesService) {
  const router = Router();

  router.get('/servicos', (_req, res) => {
    res.json({ servicos: servicosService.listarServicos() });
  });

  router.get('/servicos/:slug', (req, res, next) => {
    try {
      const servico = servicosService.obterServico(req.params.slug);
      res.json(servico);
    } catch (err) {
      next(err);
    }
  });

  router.get('/ocupacoes', async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const ocupacoes = await ocupacoesService.listarOcupacoes(q);
      res.json({ total: ocupacoes.length, ocupacoes });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
