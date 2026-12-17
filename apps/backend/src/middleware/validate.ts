import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { ValidationError } from '../utils/errors.js';

interface ValidationSchemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

export function validateRequest(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        const parsed = schemas.params.safeParse(req.params);
        if (!parsed.success) {
          throw new ValidationError(
            'Invalid path parameters',
            parsed.error.issues.map((i) => ({
              field: i.path.join('.') || 'params',
              message: i.message,
            }))
          );
        }
        req.params = parsed.data as Request['params'];
      }

      if (schemas.query) {
        const parsed = schemas.query.safeParse(req.query);
        if (!parsed.success) {
          throw new ValidationError(
            'Invalid query parameters',
            parsed.error.issues.map((i) => ({
              field: i.path.join('.') || 'query',
              message: i.message,
            }))
          );
        }
        req.query = parsed.data as Request['query'];
      }

      if (schemas.body) {
        const parsed = schemas.body.safeParse(req.body);
        if (!parsed.success) {
          throw new ValidationError(
            'Invalid request body',
            parsed.error.issues.map((i) => ({
              field: i.path.join('.') || 'body',
              message: i.message,
            }))
          );
        }
        req.body = parsed.data;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
