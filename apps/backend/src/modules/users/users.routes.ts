import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  adminUpdateRoleHandler,
  changePasswordHandler,
  deleteMeHandler,
  getMeHandler,
  patchMeHandler,
} from './users.controller.js';
import {
  adminUpdateRoleSchema,
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
  userIdParamSchema,
} from './users.schema.js';

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.get('/me', asyncHandler(getMeHandler));

usersRouter.patch(
  '/me',
  validateRequest({ body: updateProfileSchema }),
  asyncHandler(patchMeHandler)
);

usersRouter.post(
  '/me/change-password',
  validateRequest({ body: changePasswordSchema }),
  asyncHandler(changePasswordHandler)
);

usersRouter.delete(
  '/me',
  validateRequest({ body: deleteAccountSchema }),
  asyncHandler(deleteMeHandler)
);

export const adminUsersRouter = Router();

adminUsersRouter.use(authenticate, requireRole('admin'));

adminUsersRouter.patch(
  '/:userId/role',
  validateRequest({ params: userIdParamSchema, body: adminUpdateRoleSchema }),
  asyncHandler(adminUpdateRoleHandler)
);
