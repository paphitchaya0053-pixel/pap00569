import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import type { UserRole } from '../utils/jwt.js';

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new UnauthorizedError('AUTH_TOKEN_INVALID', 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.auth.role)) {
      next(new ForbiddenError('FORBIDDEN', 'Insufficient permissions for this resource'));
      return;
    }

    next();
  };
}

/**
 * Object-level authorization check (anti-IDOR) for controllers/services.
 * Always prefer scoping SQL queries with `AND user_id = $2` in addition to this guard.
 */
export function assertResourceOwner(
  actor: { userId: string; role: UserRole },
  ownerUserId: string,
  allowAdmin = false
): void {
  if (allowAdmin && actor.role === 'admin') {
    return;
  }
  if (actor.userId !== ownerUserId) {
    throw new ForbiddenError('FORBIDDEN', 'You cannot access another user resource');
  }
}
