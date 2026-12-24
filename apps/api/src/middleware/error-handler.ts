import type { Request, Response, NextFunction } from 'express';
import type { ApiErrorResponse } from '@eta/types';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import {
  AppError,
  BadRequestError,
  ConflictError,
  PayloadTooLargeError,
  ValidationError,
} from '../common/errors.js';

/** Turns errors caused by bad input into the matching 4xx error. */
function normalizeError(err: Error): Error {
  if (err instanceof ZodError) {
    return new ValidationError(
      err.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    );
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return new ValidationError(
      Object.values(err.errors).map((issue) => ({ field: issue.path, message: issue.message })),
    );
  }
  if (err instanceof mongoose.Error.CastError) {
    return new ValidationError([{ field: err.path, message: `Invalid value for ${err.path}` }]);
  }
  if (err instanceof mongoose.Error.VersionError) {
    return new ConflictError('This record was changed by someone else. Reload and try again.');
  }
  if (err.name === 'BSONError') return new BadRequestError('Invalid identifier');

  const { code, type } = err as Error & { code?: unknown; type?: unknown };
  if (code === 11000) return new ConflictError('A record with the same unique value already exists');
  if (type === 'entity.parse.failed') return new BadRequestError('Request body is not valid JSON');
  if (type === 'entity.too.large') return new PayloadTooLargeError();
  return err;
}

/**
 * Global error handler middleware — PRD §66, §78
 *
 * Catches all errors and returns consistent API error responses.
 * Operational errors return their specific status/message.
 * Unexpected errors return a generic 500 to avoid leaking internals.
 */
export function errorHandler(
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const err = normalizeError(error);

  if (err instanceof ValidationError) {
    const response: ApiErrorResponse = {
      success: false,
      message: err.message,
      code: err.code,
      errors: err.errors,
    };
    res.status(err.statusCode).json(response);
    return;
  }

  if (err instanceof AppError) {
    const response: ApiErrorResponse = {
      success: false,
      message: err.message,
      code: err.code,
    };
    res.status(err.statusCode).json(response);
    return;
  }

  // Database disconnected / buffering timeout handling — PRD §62 degraded mode
  const isDbDisconnectedError =
    err.name === 'MongooseError' ||
    err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoServerSelectionError' ||
    err.name === 'MongoNetworkError' ||
    err.message?.includes('buffering timed out') ||
    err.message?.includes('connection is disconnected');

  if (isDbDisconnectedError) {
    console.warn(`⚠️  Database query bypassed [${_req.method} ${_req.originalUrl}]:`, err.message);

    if (process.env.NODE_ENV === 'development') {
      if (_req.method === 'GET') {
        res.status(200).json({
          success: true,
          message: 'Degraded mode: Database disconnected (live data unavailable)',
          data: [],
          meta: { total: 0, page: 1, limit: 20, pages: 0 },
        });
        return;
      }
    }

    const response: ApiErrorResponse = {
      success: false,
      message: 'The service is temporarily unavailable. Please try again shortly.',
      code: 'DATABASE_UNAVAILABLE',
    };
    res.status(503).json(response);
    return;
  }

  // Unexpected error — log but don't expose details in production
  console.error('Unhandled error:', err);

  const isDev = process.env.NODE_ENV === 'development';
  const response: ApiErrorResponse = {
    success: false,
    message: isDev ? (err.message || 'Internal server error') : 'Internal server error',
    code: 'INTERNAL_ERROR',
  };
  res.status(500).json(response);
}
