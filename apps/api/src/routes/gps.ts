import { Elysia, t } from 'elysia';
import { eq, desc } from 'drizzle-orm';
import { db } from '@wmt/db';
import { locationLogs } from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';

export const gpsRoutes = new Elysia({ prefix: '/gps' })
  .use(jwtPlugin)
  .post(
    '/location',
    async ({ body, user }) => {
      const log = await db
        .insert(locationLogs)
        .values({
          tripId: body.tripId,
          driverId: user.id,
          latitude: body.latitude.toString(),
          longitude: body.longitude.toString(),
          accuracy: body.accuracy?.toString(),
          speed: body.speed?.toString(),
          heading: body.heading?.toString(),
          timestamp: new Date(body.timestamp),
        })
        .returning({ id: locationLogs.id });

      return { success: true, id: log[0].id };
    },
    {
      auth: true,
      body: t.Object({
        tripId: t.String(),
        latitude: t.Number(),
        longitude: t.Number(),
        accuracy: t.Optional(t.Number()),
        speed: t.Optional(t.Number()),
        heading: t.Optional(t.Number()),
        timestamp: t.String(),
      }),
    },
  )
  .get(
    '/latest/:tripId',
    async ({ params }) => {
      const latest = await db
        .select()
        .from(locationLogs)
        .where(eq(locationLogs.tripId, params.tripId))
        .orderBy(desc(locationLogs.timestamp))
        .limit(1);

      return latest[0] || null;
    },
    {
      auth: true,
      params: t.Object({
        tripId: t.String(),
      }),
    },
  );
