import cors from 'cors';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import { getEnv } from '../config/env.js';
import { ForbiddenError } from '../utils/errors.js';

export function buildHelmetMiddleware(): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: true,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-site' },
    hsts: {
      maxAge: 31_536_000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: 'no-referrer' },
  });
}

export function buildCorsMiddleware(): RequestHandler {
  const env = getEnv();
  const allowlist = new Set(env.CORS_ALLOWED_ORIGINS);

  return cors({
    origin(origin, callback) {
      // Native mobile apps (Expo Go / React Native) typically omit the Origin header.
      // Browser-based requests MUST match the explicit allowlist.
      if (!origin || allowlist.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new ForbiddenError('CORS_ORIGIN_DENIED', 'Origin is not allowed'));
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'Idempotency-Key'],
    exposedHeaders: ['X-Request-Id'],
    credentials: false,
    maxAge: 600,
  });
}
