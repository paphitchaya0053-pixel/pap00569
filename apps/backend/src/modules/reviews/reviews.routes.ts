import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createReviewHandler,
  deleteReviewHandler,
  listReviewsHandler,
  updateReviewHandler,
} from './reviews.controller.js';
import {
  createReviewSchema,
  listReviewsQuerySchema,
  reviewIdParamsSchema,
  reviewProductParamsSchema,
  updateReviewSchema,
} from './reviews.schema.js';

export const productReviewsRouter = Router({ mergeParams: true });

productReviewsRouter.get(
  '/',
  validateRequest({ params: reviewProductParamsSchema, query: listReviewsQuerySchema }),
  asyncHandler(listReviewsHandler)
);

productReviewsRouter.post(
  '/',
  authenticate,
  validateRequest({ params: reviewProductParamsSchema, body: createReviewSchema }),
  asyncHandler(createReviewHandler)
);

export const reviewsRouter = Router();

reviewsRouter.use(authenticate);

reviewsRouter.patch(
  '/:reviewId',
  validateRequest({ params: reviewIdParamsSchema, body: updateReviewSchema }),
  asyncHandler(updateReviewHandler)
);

reviewsRouter.delete(
  '/:reviewId',
  validateRequest({ params: reviewIdParamsSchema }),
  asyncHandler(deleteReviewHandler)
);
