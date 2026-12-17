import { getEnv } from '../../config/env.js';
import { withTransaction } from '../../db/pool.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import type { UserRole } from '../../utils/jwt.js';
import { recordAuditLog } from '../audit/audit.service.js';
import * as reviewsRepo from './reviews.repository.js';
import type { CreateReviewInput, UpdateReviewInput } from './reviews.schema.js';

function buildImageUrl(imageKey: string | null): string | null {
  if (!imageKey) return null;
  return `${getEnv().STORAGE_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${imageKey}`;
}

function toDto(row: reviewsRepo.ReviewRow) {
  return {
    id: row.id,
    productId: row.product_id,
    userId: row.user_id,
    authorName: row.author_name || 'Verified Buyer',
    rating: row.rating,
    title: row.title,
    body: row.body,
    imageKey: row.image_key,
    imageUrl: buildImageUrl(row.image_key),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listProductReviews(productId: string, page: number, limit: number) {
  const { items, total } = await reviewsRepo.listPublishedByProduct(productId, page, limit);
  return {
    items: items.map(toDto),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function createReview(
  actor: { userId: string; role: UserRole },
  productId: string,
  input: CreateReviewInput,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
) {
  const created = await withTransaction(async (client) => {
    const orderItemId = await reviewsRepo.findDeliveredOrderItemForUserProduct(
      client,
      actor.userId,
      productId
    );

    if (!orderItemId) {
      throw new ForbiddenError(
        'REVIEW_NOT_ELIGIBLE',
        'Only customers who purchased and received this product can leave a review'
      );
    }

    const existingId = await reviewsRepo.findExistingReviewByUserProduct(
      client,
      actor.userId,
      productId
    );
    if (existingId) {
      throw new ConflictError('REVIEW_ALREADY_EXISTS', 'You have already reviewed this product');
    }

    const row = await reviewsRepo.insertReview(client, {
      productId,
      userId: actor.userId,
      orderItemId,
      data: input,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'REVIEW_CREATED',
        targetType: 'review',
        targetId: row.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { productId, rating: input.rating },
      },
      client
    );

    return row;
  });

  return toDto(created);
}

export async function updateReview(
  actor: { userId: string; role: UserRole },
  reviewId: string,
  input: UpdateReviewInput,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
) {
  const updated = await reviewsRepo.updateReviewByOwner(reviewId, actor.userId, input);
  if (!updated) {
    throw new NotFoundError('Review not found');
  }

  await recordAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: 'REVIEW_UPDATED',
    targetType: 'review',
    targetId: reviewId,
    status: 'success',
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
  });

  return toDto(updated);
}

export async function deleteReview(
  actor: { userId: string; role: UserRole },
  reviewId: string,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
) {
  const deleted = await reviewsRepo.deleteReviewByOwnerOrAdmin(
    reviewId,
    actor.userId,
    actor.role === 'admin'
  );
  if (!deleted) {
    throw new NotFoundError('Review not found');
  }

  await recordAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: 'REVIEW_DELETED',
    targetType: 'review',
    targetId: reviewId,
    status: 'success',
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
  });
}
