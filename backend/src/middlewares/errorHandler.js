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
  const isAppError = err instanceof AppError;
  const statusCode = isAppError ? err.statusCode : 500;
  const payload = {
    error: isAppError ? err.message : 'Erro interno no servidor.'
  };

  if (isAppError && err.details) {
    payload.details = err.details;
  }

  if (!isAppError && process.env.NODE_ENV !== 'test') {
    console.error('[backend:error]', err);
  }

  res.status(statusCode).json(payload);
}
