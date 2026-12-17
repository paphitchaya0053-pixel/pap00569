import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type { UpdateConsentInput } from './consents.schema.js';
import * as consentsService from './consents.service.js';

export async function getConsentsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const consents = await consentsService.listUserConsents(req.auth.userId);
  sendSuccess(res, { consents });
}

export async function putConsentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const consent = await consentsService.updateUserConsent(
    req.auth,
    req.body as UpdateConsentInput,
    {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: (res.locals.requestId as string | undefined) ?? null,
    }
  );
  sendSuccess(res, { consent });
}
