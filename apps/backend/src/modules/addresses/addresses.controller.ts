import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type { CreateAddressInput, UpdateAddressInput } from './addresses.schema.js';
import * as addressesService from './addresses.service.js';

export async function listAddressesHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const addresses = await addressesService.listAddresses(req.auth.userId);
  sendSuccess(res, { addresses });
}

export async function getAddressHandler(req: Request, res: Response): Promise<void> {
  const addressId = req.params.addressId;
  if (!req.auth || typeof addressId !== 'string') {
    throw new UnauthorizedError();
  }
  const address = await addressesService.getAddress(req.auth.userId, addressId);
  sendSuccess(res, { address });
}

export async function createAddressHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const address = await addressesService.createAddress(
    req.auth.userId,
    req.body as CreateAddressInput
  );
  sendSuccess(res, { address }, 201);
}

export async function updateAddressHandler(req: Request, res: Response): Promise<void> {
  const addressId = req.params.addressId;
  if (!req.auth || typeof addressId !== 'string') {
    throw new UnauthorizedError();
  }
  const address = await addressesService.updateAddress(
    req.auth.userId,
    addressId,
    req.body as UpdateAddressInput
  );
  sendSuccess(res, { address });
}

export async function deleteAddressHandler(req: Request, res: Response): Promise<void> {
  const addressId = req.params.addressId;
  if (!req.auth || typeof addressId !== 'string') {
    throw new UnauthorizedError();
  }
  await addressesService.deleteAddress(req.auth.userId, addressId);
  sendSuccess(res, { deleted: true });
}
