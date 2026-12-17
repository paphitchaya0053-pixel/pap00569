import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type {
  ForgotPasswordInput,
  LoginInput,
  RefreshInput,
  RegisterInput,
  ResendOtpInput,
  ResetPasswordInput,
  VerifyOtpInput,
} from './auth.schema.js';
import * as authService from './auth.service.js';

function extractContext(req: Request, res: Response): authService.RequestContext {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: (res.locals.requestId as string | undefined) ?? null,
  };
}

export async function registerHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.registerCustomer(
    req.body as RegisterInput,
    extractContext(req, res)
  );
  sendSuccess(res, result, 201);
}

export async function verifyOtpHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.verifyEmailOtp(
    req.body as VerifyOtpInput,
    extractContext(req, res)
  );
  sendSuccess(res, result);
}

export async function resendOtpHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.resendVerificationOtp(req.body as ResendOtpInput);
  sendSuccess(res, result);
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.login(req.body as LoginInput, extractContext(req, res));
  sendSuccess(res, result);
}

export async function refreshHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.refreshSession(
    req.body as RefreshInput,
    extractContext(req, res)
  );
  sendSuccess(res, result);
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  await authService.logoutCurrentSession(req.auth, extractContext(req, res));
  sendSuccess(res, { loggedOut: true });
}

export async function logoutAllHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  await authService.logoutAllSessions(req.auth, extractContext(req, res));
  sendSuccess(res, { loggedOutAll: true });
}

export async function forgotPasswordHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.requestPasswordReset(
    req.body as ForgotPasswordInput,
    extractContext(req, res)
  );
  sendSuccess(res, result);
}

export async function resetPasswordHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.resetPassword(
    req.body as ResetPasswordInput,
    extractContext(req, res)
  );
  sendSuccess(res, result);
}
