import type { NextFunction, Request, Response } from 'express';
import { query } from '../db/pool.js';
import { UnauthorizedError } from '../utils/errors.js';
import { verifyAccessToken, type UserRole } from '../utils/jwt.js';

export interface AuthenticatedUser {
  userId: string;
  sessionId: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('AUTH_TOKEN_INVALID', 'Missing or malformed Bearer token');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedError('AUTH_TOKEN_INVALID', 'Empty Bearer token');
    }

    const claims = verifyAccessToken(token);

    // Ensure session has not been revoked and user account is still active/not deleted
    const sessionCheck = await query<{ active: boolean }>(
      `SELECT EXISTS(
         SELECT 1
         FROM user_sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.id = $1
           AND s.user_id = $2
           AND s.revoked_at IS NULL
           AND s.expires_at > NOW()
           AND u.deleted_at IS NULL
           AND u.is_active = TRUE
       ) AS active`,
      [claims.sid, claims.sub]
    );

    if (!sessionCheck.rows[0]?.active) {
      throw new UnauthorizedError('AUTH_TOKEN_INVALID', 'Session is no longer active');
    }

    req.auth = {
      userId: claims.sub,
      sessionId: claims.sid,
      role: claims.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}
