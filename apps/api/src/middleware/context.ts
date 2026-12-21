import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
    }
  }
}

export function correlationMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-correlation-id');
  const correlationId = incoming && incoming.length <= 64 ? incoming : crypto.randomUUID();
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-Id', correlationId);
  next();
}

export function logInfo(event: string, data: Record<string, unknown>): void {
  const safe = redactSensitiveFields(data);
  console.log(JSON.stringify({ level: 'info', ts: new Date().toISOString(), event, ...safe }));
}

export function logError(event: string, data: Record<string, unknown>): void {
  const safe = redactSensitiveFields(data);
  console.error(JSON.stringify({ level: 'error', ts: new Date().toISOString(), event, ...safe }));
}

const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'authorization',
  'cookie',
  'token',
  'accessToken',
  'refreshToken',
  'otp',
  'secret',
  'apiKey',
]);

function redactSensitiveFields(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (REDACTED_KEYS.has(k) || k.toLowerCase().includes('secret') || k.toLowerCase().includes('token')) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = v;
    }
  }
  return out;
}
