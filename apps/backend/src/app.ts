import express, { type Express } from 'express';
import { pinoHttp } from 'pino-http';
import { getEnv } from './config/env.js';
import { globalErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { globalApiLimiter } from './middleware/rateLimit.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { buildCorsMiddleware, buildHelmetMiddleware } from './middleware/security.js';
import { addressesRouter } from './modules/addresses/addresses.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import { catalogRouter } from './modules/catalog/catalog.routes.js';
import { consentsRouter } from './modules/consents/consents.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { paymentsRouter, webhooksRouter } from './modules/payments/payments.routes.js';
import { productReviewsRouter, reviewsRouter } from './modules/reviews/reviews.routes.js';
import { uploadsRouter } from './modules/uploads/uploads.routes.js';
import { adminUsersRouter, usersRouter } from './modules/users/users.routes.js';
import { getLogger } from './utils/logger.js';

export function createApp(): Express {
  const env = getEnv();
  const logger = getLogger();
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      customProps: (_req, res) => ({
        requestId: res.locals.requestId,
      }),
      autoLogging: {
        ignore: (req) => req.url === '/health' || req.url === '/ready',
      },
    })
  );

  app.use(buildHelmetMiddleware());
  app.use(buildCorsMiddleware());

  // Raw-body webhook endpoint MUST be mounted BEFORE express.json()
  app.use('/api/v1/webhooks', webhooksRouter);

  app.use(express.json({ limit: '100kb' }));
  app.use(globalApiLimiter);

  // Health & readiness probes (unversioned)
  app.use('/', healthRouter);

  // Phase 1 Versioned API Routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/admin/users', adminUsersRouter);
  app.use('/api/v1/addresses', addressesRouter);
  app.use('/api/v1/consents', consentsRouter);

  // Phase 2 Versioned API Routes (Catalog, Reviews, Uploads, Cart, Orders, Payments, Admin)
  app.use('/api/v1', catalogRouter);
  app.use('/api/v1/products/:productId/reviews', productReviewsRouter);
  app.use('/api/v1/reviews', reviewsRouter);
  app.use('/api/v1/uploads', uploadsRouter);
  app.use('/api/v1/cart', cartRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/payments', paymentsRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
