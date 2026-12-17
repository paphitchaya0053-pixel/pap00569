import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import {
  forgotPasswordRateLimiter,
  loginRateLimiter,
  otpRateLimiter,
  registerRateLimiter,
} from '../../middleware/rateLimit.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  forgotPasswordHandler,
  loginHandler,
  logoutAllHandler,
  logoutHandler,
  refreshHandler,
  registerHandler,
  resendOtpHandler,
  resetPasswordHandler,
  verifyOtpHandler,
} from './auth.controller.js';
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resendOtpSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from './auth.schema.js';

export const authRouter = Router();

authRouter.post(
  '/register',
  registerRateLimiter,
  validateRequest({ body: registerSchema }),
  asyncHandler(registerHandler)
);

authRouter.post(
  '/verify-otp',
  otpRateLimiter,
  validateRequest({ body: verifyOtpSchema }),
  asyncHandler(verifyOtpHandler)
);

authRouter.post(
  '/resend-otp',
  otpRateLimiter,
  validateRequest({ body: resendOtpSchema }),
  asyncHandler(resendOtpHandler)
);

authRouter.post(
  '/login',
  loginRateLimiter,
  validateRequest({ body: loginSchema }),
  asyncHandler(loginHandler)
);

authRouter.post(
  '/refresh',
  validateRequest({ body: refreshSchema }),
  asyncHandler(refreshHandler)
);

authRouter.post('/logout', authenticate, asyncHandler(logoutHandler));
authRouter.post('/logout-all', authenticate, asyncHandler(logoutAllHandler));

authRouter.post(
  '/forgot-password',
  forgotPasswordRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  asyncHandler(forgotPasswordHandler)
);

authRouter.post(
  '/reset-password',
  otpRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  asyncHandler(resetPasswordHandler)
);
