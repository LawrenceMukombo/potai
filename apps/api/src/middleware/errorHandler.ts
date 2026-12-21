import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logError } from './context.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(statusCode: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      correlationId: req.correlationId,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Request validation failed.',
      code: 'VALIDATION_ERROR',
      correlationId: req.correlationId,
      details: {
        issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }

  logError('unhandled_api_error', {
    correlationId: req.correlationId,
    method: req.method,
    path: req.path,
    errorName: err instanceof Error ? err.name : 'UnknownError',
  });

  res.status(500).json({
    success: false,
    message: 'An unexpected internal error occurred. Please try again later.',
    code: 'INTERNAL_SERVER_ERROR',
    correlationId: req.correlationId,
  });
}
