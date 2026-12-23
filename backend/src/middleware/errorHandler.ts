// errorHandler.ts - the single place where errors become HTTP responses.
// Clients get a stable shape: { error: { code, message, details? } }.
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../lib/errors';
import { env } from '../config/env';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  // Malformed JSON body etc. (thrown by Express body parser)
  if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: { code: 'BAD_REQUEST', message: 'Invalid request' } });
    return;
  }
  // Unknown error: log safe metadata on the server, tell the client nothing sensitive.
  if (env.NODE_ENV !== 'test') {
    console.error({
      name: err?.name,
      code: err?.code,
      message: err?.message,
      stack: env.NODE_ENV === 'development' ? err?.stack : undefined,
    });
  }
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
};
