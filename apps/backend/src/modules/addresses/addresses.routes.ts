import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createAddressHandler,
  deleteAddressHandler,
  getAddressHandler,
  listAddressesHandler,
  updateAddressHandler,
} from './addresses.controller.js';
import {
  addressIdParamSchema,
  createAddressSchema,
  updateAddressSchema,
} from './addresses.schema.js';

export const addressesRouter = Router();

addressesRouter.use(authenticate);

addressesRouter.get('/', asyncHandler(listAddressesHandler));

addressesRouter.post(
  '/',
  validateRequest({ body: createAddressSchema }),
  asyncHandler(createAddressHandler)
);

addressesRouter.get(
  '/:addressId',
  validateRequest({ params: addressIdParamSchema }),
  asyncHandler(getAddressHandler)
);

addressesRouter.patch(
  '/:addressId',
  validateRequest({ params: addressIdParamSchema, body: updateAddressSchema }),
  asyncHandler(updateAddressHandler)
);

addressesRouter.delete(
  '/:addressId',
  validateRequest({ params: addressIdParamSchema }),
  asyncHandler(deleteAddressHandler)
);
