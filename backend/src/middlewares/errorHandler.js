export class AppError extends Error {
  constructor(message, statusCode = 500, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'Rota não encontrada.',
    path: req.originalUrl
  });
}

export function errorHandler(err, _req, res, _next) {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const payload = {
    error: statusCode >= 500 ? 'Erro interno no servidor.' : err.message
  };

  if (err instanceof AppError && err.details) {
    payload.details = err.details;
  }

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[backend:error]', err);
  }

  res.status(statusCode).json(payload);
}
