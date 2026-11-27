import { Router } from 'express';

export function createCepRoutes(cepService) {
  const router = Router();

  router.get('/:cep', async (req, res, next) => {
    try {
      const endereco = await cepService.consultarCep(req.params.cep);
      res.json(endereco);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
