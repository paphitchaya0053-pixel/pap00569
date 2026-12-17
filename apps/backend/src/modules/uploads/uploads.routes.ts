import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import {
  ForbiddenError,
  PayloadTooLargeError,
  UnauthorizedError,
  ValidationError,
} from '../../utils/errors.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/response.js';
import { recordAuditLog } from '../audit/audit.service.js';

export type ImagePurpose = 'avatar' | 'review' | 'product';

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface VerifiedImageFile {
  mimeType: AllowedImageMime;
  extension: 'jpg' | 'png' | 'webp';
  sizeBytes: number;
}

const uploadPurposeSchema = z.object({
  purpose: z.enum(['avatar', 'review', 'product']),
}).strict();

const ALLOWED_MIME_SET = new Set<string>(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Inspects file magic bytes instead of trusting file extensions or client MIME headers.
 */
export function inspectImageMagicBytes(buffer: Buffer): VerifiedImageFile | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg', sizeBytes: buffer.length };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png', sizeBytes: buffer.length };
  }

  // WEBP: "RIFF" + 4 bytes + "WEBP"
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return { mimeType: 'image/webp', extension: 'webp', sizeBytes: buffer.length };
  }

  return null;
}

/**
 * Generates a collision-free, path-traversal-proof Object Storage key.
 * Never incorporates any user-supplied filename.
 */
export function buildSafeObjectKey(
  purpose: ImagePurpose,
  userId: string,
  extension: 'jpg' | 'png' | 'webp'
): string {
  const safeUserId = userId.replace(/[^0-9a-f-]/gi, '');
  if (safeUserId !== userId) {
    throw new ValidationError('Invalid actor identifier for upload key');
  }
  const objectId = crypto.randomUUID();
  return `${purpose}/${safeUserId}/${objectId}.${extension}`;
}

export interface ObjectStorageAdapter {
  putObject(params: {
    bucket: string;
    key: string;
    contentType: AllowedImageMime;
    body: Buffer;
  }): Promise<{ key: string; url: string }>;
}

const sandboxStorageAdapter: ObjectStorageAdapter = {
  async putObject(params) {
    const baseUrl = getEnv().STORAGE_PUBLIC_BASE_URL.replace(/\/+$/, '');
    // In production, replace with @aws-sdk/client-s3 PutObjectCommand using IAM role credentials.
    return {
      key: params.key,
      url: `${baseUrl}/${params.key}`,
    };
  },
};

function createUploadMiddleware() {
  let cachedHandler: ReturnType<ReturnType<typeof multer>['single']> | null = null;

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!cachedHandler) {
      const maxBytes = getEnv().STORAGE_MAX_FILE_BYTES;
      const upload = multer({
        storage: multer.memoryStorage(),
        limits: {
          fileSize: maxBytes,
          files: 1,
          fields: 5,
        },
        fileFilter: (_req, file, cb) => {
          if (!ALLOWED_MIME_SET.has(file.mimetype)) {
            cb(new ValidationError('Only JPEG, PNG, and WEBP image MIME types are allowed'));
            return;
          }
          cb(null, true);
        },
      });
      cachedHandler = upload.single('file');
    }

    cachedHandler(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(new PayloadTooLargeError('Image file exceeds maximum allowed size'));
          return;
        }
        next(new ValidationError('Invalid multipart upload payload'));
        return;
      }
      if (err) {
        next(err);
        return;
      }
      next();
    });
  };
}

export const uploadsRouter = Router();

uploadsRouter.post(
  '/images',
  authenticate,
  createUploadMiddleware(),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new UnauthorizedError();
    }

    const parsedBody = uploadPurposeSchema.safeParse(req.body);
    if (!parsedBody.success) {
      throw new ValidationError('Invalid upload purpose');
    }

    const { purpose } = parsedBody.data;
    if (purpose === 'product' && req.auth.role !== 'admin') {
      throw new ForbiddenError('FORBIDDEN', 'Only administrators may upload product images');
    }

    if (!req.file || !req.file.buffer) {
      throw new ValidationError('Image file is required');
    }

    const detected = inspectImageMagicBytes(req.file.buffer);
    if (!detected || detected.mimeType !== req.file.mimetype) {
      await recordAuditLog({
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        action: 'FILE_UPLOAD_REJECTED',
        targetType: 'upload',
        status: 'failure',
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent') ?? null,
        requestId: (res.locals.requestId as string | undefined) ?? null,
        metadata: {
          declaredMime: req.file.mimetype,
          detectedMime: detected?.mimeType ?? 'unknown',
          sizeBytes: req.file.size,
        },
      });
      throw new ValidationError(
        'File content does not match an allowed image format (JPEG, PNG, WEBP)'
      );
    }

    const key = buildSafeObjectKey(purpose, req.auth.userId, detected.extension);
    const stored = await sandboxStorageAdapter.putObject({
      bucket: getEnv().STORAGE_BUCKET,
      key,
      contentType: detected.mimeType,
      body: req.file.buffer,
    });

    await recordAuditLog({
      actorUserId: req.auth.userId,
      actorRole: req.auth.role,
      action: 'FILE_UPLOADED',
      targetType: 'upload',
      status: 'success',
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      requestId: (res.locals.requestId as string | undefined) ?? null,
      metadata: {
        purpose,
        key: stored.key,
        mimeType: detected.mimeType,
        sizeBytes: detected.sizeBytes,
      },
    });

    sendSuccess(
      res,
      {
        imageKey: stored.key,
        imageUrl: stored.url,
        mimeType: detected.mimeType,
        sizeBytes: detected.sizeBytes,
      },
      201
    );
  })
);
