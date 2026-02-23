import { Elysia } from 'elysia';
import { logger } from '../lib/logger';

const SKIP_PATHS = new Set(['/health']);

export const requestLogger = new Elysia({ name: 'request-logger' })
  .derive(({ request }) => {
    return { requestStartTime: Date.now(), requestUrl: new URL(request.url) };
  })
  .onAfterResponse(({ request, requestStartTime, requestUrl, set }) => {
    const path = requestUrl.pathname;
    if (SKIP_PATHS.has(path)) return;

    const duration = Date.now() - requestStartTime;
    const method = request.method;
    const status = typeof set.status === 'number' ? set.status : 200;

    logger.info(`${method} ${path} ${status} ${duration}ms`, {
      method,
      path,
      status,
      duration,
    });
  });
