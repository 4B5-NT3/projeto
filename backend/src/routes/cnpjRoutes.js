import { Router } from 'express';

export function createCnpjRoutes(cnpjService) {
  const router = Router();

  const handleLookup = async (rawCnpj, res, next) => {
    try {
      const resultado = await cnpjService.consultarCnpj(rawCnpj);
      res.json(resultado);
    } catch (err) {
      next(err);
    }
  };

  router.get('/', (req, res, next) => handleLookup(req.query.cnpj, res, next));
  router.get('/:cnpj', (req, res, next) => handleLookup(req.params.cnpj, res, next));
  router.get('/:prefix/:suffix', (req, res, next) =>
    handleLookup(`${req.params.prefix}/${req.params.suffix}`, res, next)
  );

  return router;
}
