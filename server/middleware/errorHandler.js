import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  const status = err.statusCode || err.status || 500;
  logger.error('Unhandled API error', {
    method: req.method,
    path: req.originalUrl,
    status,
    error: err.message,
  });

  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message,
    code: err.code || 'INTERNAL_ERROR',
  });
}
