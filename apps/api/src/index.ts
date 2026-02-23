import { Elysia } from 'elysia';
import { cors } from '@elysiajs/cors';
import { logger } from './lib/logger';
import { requestLogger } from './middleware/request-logger';
import { authRoutes } from './routes/auth';
import { organizationRoutes } from './routes/organizations';
import { userRoutes } from './routes/users';
import { vehicleRoutes } from './routes/vehicles';
import { distributorRoutes } from './routes/distributors';
import { plantRoutes } from './routes/plants';
import { uploadRoutes } from './routes/uploads';
import { deliveryOrderRoutes } from './routes/delivery-orders';
import { allocationRoutes } from './routes/allocations';
import { confirmationRoutes } from './routes/confirmations';
import { deliveryStatusRoutes } from './routes/delivery-statuses';
import { dashboardRoutes } from './routes/dashboard';
import { trackingRoutes } from './routes/tracking';
import { podRoutes } from './routes/pod';
import { costClaimRoutes } from './routes/cost-claims';
import { pengirimanRoutes } from './routes/pengiriman';
import { perencanaanRoutes } from './routes/perencanaan';
import { operasionalRoutes } from './routes/operasional';
import { productRoutes } from './routes/products';
import { vehicleTypeRoutes } from './routes/vehicle-types';
import { consignmentRoutes } from './routes/consignment';
import { gpsRoutes } from './routes/gps';
import { broadcastOrderRoutes } from './routes/broadcast-orders';
import { teamRoutes } from './routes/team';
import { startAllocationExpiryCron } from './cron/allocation-expiry';
import { startBroadcastOrderExpiryCron } from './cron/broadcast-order-expiry';
import { startBroadcastQueueEscalationCron } from './cron/broadcast-queue-escalation';

const app = new Elysia()
  .use(cors({
    origin: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:5174').split(','),
    credentials: true,
  }))
  .use(requestLogger)
  .get('/health', () => ({ status: 'ok', timestamp: new Date().toISOString() }))
  .group('/api', (app) =>
    app
      .use(authRoutes)
      .use(organizationRoutes)
      .use(userRoutes)
      .use(vehicleRoutes)
      .use(distributorRoutes)
      .use(plantRoutes)
      .use(uploadRoutes)
      .use(deliveryOrderRoutes)
      .use(allocationRoutes)
      .use(confirmationRoutes)
      .use(deliveryStatusRoutes)
      .use(dashboardRoutes)
      .use(trackingRoutes)
      .use(podRoutes)
      .use(costClaimRoutes)
      .use(pengirimanRoutes)
      .use(perencanaanRoutes)
      .use(operasionalRoutes)
      .use(productRoutes)
      .use(vehicleTypeRoutes)
      .use(consignmentRoutes)
      .use(gpsRoutes)
      .use(broadcastOrderRoutes)
      .use(teamRoutes)
  )
  .onError(({ code, error, set }) => {
    if (code === 'VALIDATION') {
      set.status = 400;
      return { error: 'Validation error', details: error.message };
    }
    if (code === 'NOT_FOUND') {
      set.status = 404;
      return { error: 'Not found' };
    }
    logger.error('Unhandled error', { code, error: error.message });
    set.status = 500;
    return { error: 'Internal server error' };
  })
  .listen(Number(process.env.API_PORT) || 3001);

logger.info(`Server running on port ${app.server?.port}`);

// Start background cron jobs
startAllocationExpiryCron();
startBroadcastOrderExpiryCron();
startBroadcastQueueEscalationCron();

export type App = typeof app;
