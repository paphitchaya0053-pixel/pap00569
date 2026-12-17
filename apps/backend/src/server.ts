import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { closePool } from './db/pool.js';
import { getLogger } from './utils/logger.js';

function bootstrap(): void {
  // Fail-fast environment validation before binding network ports
  const env = getEnv();
  const logger = getLogger();
  const app = createApp();

  const server = app.listen(env.PORT, () => {
    logger.info(
      {
        port: env.PORT,
        nodeEnv: env.NODE_ENV,
      },
      'Secure E-Commerce Backend API listening'
    );
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Received shutdown signal, closing HTTP server');
    server.close(async () => {
      try {
        await closePool();
        logger.info('PostgreSQL pool closed cleanly');
        process.exit(0);
      } catch (err) {
        logger.error({ err }, 'Error while closing PostgreSQL pool');
        process.exit(1);
      }
    });

    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
