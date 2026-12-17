import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type {
  AdminUpdateRoleInput,
  ChangePasswordInput,
  DeleteAccountInput,
  UpdateProfileInput,
} from './users.schema.js';
import * as usersService from './users.service.js';

function extractContext(req: Request, res: Response) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: (res.locals.requestId as string | undefined) ?? null,
  };
}

export async function getMeHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const profile = await usersService.getOwnProfile(req.auth.userId);
  sendSuccess(res, { user: profile });
}

export async function patchMeHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const profile = await usersService.updateOwnProfile(
    req.auth.userId,
    req.body as UpdateProfileInput
  );
  sendSuccess(res, { user: profile });
}

export async function changePasswordHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  await usersService.changeOwnPassword(
    req.auth,
    req.body as ChangePasswordInput,
    extractContext(req, res)
  );
  sendSuccess(res, { passwordChanged: true });
}

export async function deleteMeHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  await usersService.deleteOwnAccount(
    req.auth,
    req.body as DeleteAccountInput,
    extractContext(req, res)
  );
  sendSuccess(res, { accountDeleted: true });
}

export async function adminUpdateRoleHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const userId = req.params.userId;
  if (!req.auth || typeof userId !== 'string') {
    throw new UnauthorizedError();
  }
  const result = await usersService.updateRoleAsAdmin(
    req.auth,
    userId,
    req.body as AdminUpdateRoleInput,
    extractContext(req, res)
  );
  sendSuccess(res, result);
}
