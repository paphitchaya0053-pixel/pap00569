import { Router, type Request, type Response } from 'express';
import { checkDatabaseHealth } from '../../db/pool.js';
import { sendSuccess } from '../../utils/response.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req: Request, res: Response) => {
  sendSuccess(res, {
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

healthRouter.get('/ready', async (_req: Request, res: Response) => {
  const dbReady = await checkDatabaseHealth();
  if (!dbReady) {
    res.status(503).json({
      success: false,
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Service dependencies are not ready',
        details: [],
      },
      requestId: res.locals.requestId ?? 'unknown',
    });
    return;
  }

  sendSuccess(res, {
    status: 'ready',
    database: 'connected',
  });
});
