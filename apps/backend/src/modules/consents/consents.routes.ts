import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getConsentsHandler, putConsentHandler } from './consents.controller.js';
import { updateConsentSchema } from './consents.schema.js';

export const consentsRouter = Router();

consentsRouter.use(authenticate);

consentsRouter.get('/', asyncHandler(getConsentsHandler));
consentsRouter.put(
  '/',
  validateRequest({ body: updateConsentSchema }),
  asyncHandler(putConsentHandler)
);
