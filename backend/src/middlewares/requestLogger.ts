import type { RequestHandler } from 'express';
import { logger } from '../utils/logger';

export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = Date.now();

  res.on('finish', () => {
    const fields = {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
    };

    if (res.statusCode >= 500) {
      logger.error(fields, 'HTTP request completed');
    } else if (res.statusCode >= 400) {
      logger.warn(fields, 'HTTP request completed');
    } else {
      logger.info(fields, 'HTTP request completed');
    }
  });

  next();
};
