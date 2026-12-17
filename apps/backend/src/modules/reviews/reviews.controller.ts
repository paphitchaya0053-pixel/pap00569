import type { Request, Response } from 'express';
import { NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type { CreateReviewInput, UpdateReviewInput } from './reviews.schema.js';
import * as reviewsService from './reviews.service.js';

function extractContext(req: Request, res: Response) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: (res.locals.requestId as string | undefined) ?? null,
  };
}

export async function listReviewsHandler(req: Request, res: Response): Promise<void> {
  const productId = req.params.productId;
  if (typeof productId !== 'string') {
    throw new NotFoundError('Product not found');
  }
  const query = req.query as unknown as { page: number; limit: number };
  const result = await reviewsService.listProductReviews(productId, query.page, query.limit);
  sendSuccess(res, result);
}

export async function createReviewHandler(req: Request, res: Response): Promise<void> {
  const productId = req.params.productId;
  if (!req.auth || typeof productId !== 'string') {
    throw new UnauthorizedError();
  }
  const review = await reviewsService.createReview(
    req.auth,
    productId,
    req.body as CreateReviewInput,
    extractContext(req, res)
  );
  sendSuccess(res, { review }, 201);
}

export async function updateReviewHandler(req: Request, res: Response): Promise<void> {
  const reviewId = req.params.reviewId;
  if (!req.auth || typeof reviewId !== 'string') {
    throw new UnauthorizedError();
  }
  const review = await reviewsService.updateReview(
    req.auth,
    reviewId,
    req.body as UpdateReviewInput,
    extractContext(req, res)
  );
  sendSuccess(res, { review });
}

export async function deleteReviewHandler(req: Request, res: Response): Promise<void> {
  const reviewId = req.params.reviewId;
  if (!req.auth || typeof reviewId !== 'string') {
    throw new UnauthorizedError();
  }
  await reviewsService.deleteReview(req.auth, reviewId, extractContext(req, res));
  sendSuccess(res, { deleted: true });
}
