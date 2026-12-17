import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { RateLimitError } from '../utils/errors.js';

function buildLimiter(options: {
  windowMs: number;
  limit: number;
  message: string;
}): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new RateLimitError(options.message));
    },
  });
}

export const globalApiLimiter = buildLimiter({
  windowMs: 60 * 1000,
  limit: 120,
  message: 'Too many requests from this IP, please slow down',
});

export const loginRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many login attempts, please try again later',
});

export const registerRateLimiter = buildLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: 'Too many registration attempts from this IP',
});

export const otpRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  message: 'Too many OTP verification requests, please wait before retrying',
});

export const forgotPasswordRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many password reset requests, please wait before retrying',
});
