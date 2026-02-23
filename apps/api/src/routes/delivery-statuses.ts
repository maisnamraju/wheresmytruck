import { Elysia, t } from 'elysia';
import { eq, and, count, inArray } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  deliveryStatuses,
  deliveryStatusLogs,
  trips,
  tripOrders,
  deliveryOrders,
  distributors,
  plants,
  distributorReceivers,
  deliveryReceipts,
} from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';
import { VALID_TRANSITIONS, UserRole, ORG_SCOPED_ROLES, TRANSPORTER_ROLES, RECEIVER_ROLES } from '@wmt/shared';
import {
  transitionStatus,
  createDeliveryStatusForTrip,
  validateTransition,
} from '../services/delivery-status';

export const deliveryStatusRoutes = new Elysia({ prefix: '/delivery-status' })
  .use(jwtPlugin)

  // ────────────────────────────────────────────
  // GET / — List trip-grouped delivery statuses (paginated)
  // ────────────────────────────────────────────
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);

      const STATUS_ORDER = [
        'planned',
        'entrance_mdc',
        'stuffing_start',
        'stuffing_finish',
        'exit_mdc',
        'arrival_destination',
        'unloading_start',
        'unloading_finish',
        'completed',
      ] as const;

      const conditions: any[] = [];

      // Transporter roles: scoped to their org's trips
      if (TRANSPORTER_ROLES.includes(user.role as UserRole) && user.organizationId) {
        conditions.push(eq(trips.transporterOrgId, user.organizationId));
      }

      // Receiver roles: scoped to their mapped distributors
      if (RECEIVER_ROLES.includes(user.role as UserRole) && user.organizationId) {
        const mappedDistributors = await db
          .select({ distributorId: distributorReceivers.distributorId })
          .from(distributorReceivers)
          .where(eq(distributorReceivers.receiverOrgId, user.organizationId));

        const distributorIds = mappedDistributors.map(d => d.distributorId);
        if (distributorIds.length > 0) {
          conditions.push(inArray(deliveryOrders.distributorId, distributorIds));
        } else {
          return { ...paginatedResponse([], 0, page, limit), stats: { entrance_mdc: 0, stuffing: 0, exit_mdc: 0 }, receiverStats: null };
        }
      }

      // Optional status filter on the delivery status row
      if (query.status) {
        conditions.push(eq(deliveryStatuses.currentStatus, query.status));
      }

      // Optional tripId filter
      if (query.tripId) {
        conditions.push(eq(deliveryStatuses.tripId, query.tripId));
      }

      // Optional category filter on the delivery order
      if (query.category) {
        conditions.push(eq(deliveryOrders.category, query.category));
      }

      const whereClause =
        conditions.length > 0 ? and(...conditions) : undefined;

      // Fetch all matching flat rows (no SQL pagination — we paginate grouped trips)
      const flatRows = await db
        .select({
          id: deliveryStatuses.id,
          tripId: deliveryStatuses.tripId,
          deliveryOrderId: deliveryStatuses.deliveryOrderId,
          currentStatus: deliveryStatuses.currentStatus,
          vehiclePlateVerified: deliveryStatuses.vehiclePlateVerified,
          driverPhone: deliveryStatuses.driverPhone,
          hasKtp: deliveryStatuses.hasKtp,
          hasSim: deliveryStatuses.hasSim,
          hasStnk: deliveryStatuses.hasStnk,
          hasKir: deliveryStatuses.hasKir,
          truckPhotoKey: deliveryStatuses.truckPhotoKey,
          exitVolume: deliveryStatuses.exitVolume,
          createdAt: deliveryStatuses.createdAt,
          // Trip info
          tripCode: trips.tripCode,
          // Delivery order info
          doNumber: deliveryOrders.doNumber,
          doId: deliveryOrders.id,
          category: deliveryOrders.category,
          volumeCbm: deliveryOrders.volumeCbm,
          weightKg: deliveryOrders.weightKg,
          pieceCount: deliveryOrders.pieceCount,
          // Distributor info
          distributorName: distributors.name,
          // Plant info
          plantName: plants.name,
          // Receipt info
          receiptId: deliveryReceipts.id,
          receiptStatus: deliveryReceipts.status,
        })
        .from(deliveryStatuses)
        .leftJoin(trips, eq(deliveryStatuses.tripId, trips.id))
        .leftJoin(
          deliveryOrders,
          eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id),
        )
        .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
        .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
        .leftJoin(deliveryReceipts, eq(deliveryStatuses.deliveryOrderId, deliveryReceipts.deliveryOrderId))
        .where(whereClause)
        .orderBy(getSortOrder(deliveryStatuses.createdAt, 'desc'));

      // Group flat rows by tripId
      const tripMap = new Map<string, typeof flatRows>();
      for (const row of flatRows) {
        if (!row.tripId) continue;
        const existing = tripMap.get(row.tripId);
        if (existing) {
          existing.push(row);
        } else {
          tripMap.set(row.tripId, [row]);
        }
      }

      // Build trip-grouped objects
      const allTrips = Array.from(tripMap.entries()).map(([tripId, rows]) => {
        const first = rows[0];

        // Determine the "earliest" (lowest-index) status among the trip's DOs
        const earliestStatus = rows.reduce((earliest, row) => {
          const rowIdx = STATUS_ORDER.indexOf(row.currentStatus as any);
          const earliestIdx = STATUS_ORDER.indexOf(earliest as any);
          if (rowIdx === -1) return earliest;
          if (earliestIdx === -1) return row.currentStatus;
          return rowIdx < earliestIdx ? row.currentStatus : earliest;
        }, rows[0].currentStatus);

        // Gather first non-null values from the group
        const vehiclePlate = rows.find((r) => r.vehiclePlateVerified != null)?.vehiclePlateVerified ?? null;
        const driverPhone = rows.find((r) => r.driverPhone != null)?.driverPhone ?? null;
        const distributorName = rows.find((r) => r.distributorName != null)?.distributorName ?? null;
        const truckPhotoKey = rows.find((r) => r.truckPhotoKey != null)?.truckPhotoKey ?? null;
        const exitVolume = rows.find((r) => r.exitVolume != null)?.exitVolume ?? null;

        // Documents from first row (null if all null)
        const hasAnyDoc =
          first.hasKtp != null ||
          first.hasSim != null ||
          first.hasStnk != null ||
          first.hasKir != null;
        const documents = hasAnyDoc
          ? {
              ktp: first.hasKtp ?? false,
              sim: first.hasSim ?? false,
              stnk: first.hasStnk ?? false,
              kir: first.hasKir ?? false,
            }
          : null;

        // Earliest createdAt in the group
        const createdAt = rows.reduce((earliest, row) => {
          if (!row.createdAt) return earliest;
          if (!earliest) return row.createdAt;
          return row.createdAt < earliest ? row.createdAt : earliest;
        }, first.createdAt);

        return {
          tripId,
          tripCode: first.tripCode,
          category: first.category,
          currentStatus: earliestStatus,
          vehiclePlate,
          driverPhone,
          distributorName,
          deliveryOrders: rows.map((r) => ({
            doId: r.doId,
            doNumber: r.doNumber,
            category: r.category,
            distributorName: r.distributorName,
            receiptId: r.receiptId || null,
            receiptStatus: r.receiptStatus || null,
            volumeCbm: r.volumeCbm ? Number(r.volumeCbm) : null,
            weightKg: r.weightKg ? Number(r.weightKg) : null,
            pieceCount: r.pieceCount || null,
            plantName: r.plantName || null,
          })),
          documents,
          truckPhotoKey,
          volume: exitVolume != null ? Number(exitVolume) : null,
          createdAt,
        };
      });

      // Compute stats by counting distinct tripIds in each status bucket
      const statsMap = { entrance_mdc: new Set<string>(), stuffing: new Set<string>(), exit_mdc: new Set<string>() };
      for (const [tripId, rows] of tripMap.entries()) {
        for (const row of rows) {
          if (row.currentStatus === 'entrance_mdc') {
            statsMap.entrance_mdc.add(tripId);
          }
          if (row.currentStatus === 'stuffing_start' || row.currentStatus === 'stuffing_finish') {
            statsMap.stuffing.add(tripId);
          }
          if (row.currentStatus === 'exit_mdc') {
            statsMap.exit_mdc.add(tripId);
          }
        }
      }
      const stats = {
        entrance_mdc: statsMap.entrance_mdc.size,
        stuffing: statsMap.stuffing.size,
        exit_mdc: statsMap.exit_mdc.size,
      };

      const isReceiver = RECEIVER_ROLES.includes(user.role as UserRole);
      const receiverStats = isReceiver ? {
        arriving_today: 0,
        pending_receipt: 0,
        completed_today: 0,
      } : null;

      if (isReceiver && receiverStats) {
        for (const [, rows] of tripMap.entries()) {
          for (const row of rows) {
            const status = row.currentStatus;
            if (status === 'exit_mdc' || status === 'arrival_destination') {
              receiverStats.arriving_today++;
            }
            if (status === 'arrival_destination' || status === 'unloading_start' || status === 'unloading_finish') {
              receiverStats.pending_receipt++;
            }
            if (status === 'completed') {
              receiverStats.completed_today++;
            }
          }
        }
      }

      // Paginate the grouped trips
      const total = allTrips.length;
      const startIdx = (page - 1) * limit;
      const paginatedTrips = allTrips.slice(startIdx, startIdx + limit);

      return {
        ...paginatedResponse(paginatedTrips, total, page, limit),
        stats,
        receiverStats,
      };
    },
    {
      auth: true,
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        status: t.Optional(t.String()),
        tripId: t.Optional(t.String()),
        category: t.Optional(t.String()),
      }),
    },
  )

  // ────────────────────────────────────────────
  // GET /:tripId — Get delivery statuses for a specific trip
  // ────────────────────────────────────────────
  .get(
    '/:tripId',
    async ({ params, user, set }) => {
      // Verify the trip exists
      const trip = await db.query.trips.findFirst({
        where: eq(trips.id, params.tripId),
      });

      if (!trip) {
        set.status = 404;
        return { error: 'Trip not found' };
      }

      // Transporter scoping
      if (
        TRANSPORTER_ROLES.includes(user.role as UserRole) &&
        user.organizationId &&
        trip.transporterOrgId !== user.organizationId
      ) {
        set.status = 403;
        return { error: 'You can only view delivery statuses for your organization\'s trips' };
      }

      const data = await db
        .select({
          id: deliveryStatuses.id,
          tripId: deliveryStatuses.tripId,
          deliveryOrderId: deliveryStatuses.deliveryOrderId,
          currentStatus: deliveryStatuses.currentStatus,
          entranceMdcAt: deliveryStatuses.entranceMdcAt,
          vehiclePlateVerified: deliveryStatuses.vehiclePlateVerified,
          driverPhone: deliveryStatuses.driverPhone,
          hasKtp: deliveryStatuses.hasKtp,
          hasSim: deliveryStatuses.hasSim,
          hasStnk: deliveryStatuses.hasStnk,
          hasKir: deliveryStatuses.hasKir,
          truckPhotoKey: deliveryStatuses.truckPhotoKey,
          stuffingStartAt: deliveryStatuses.stuffingStartAt,
          stuffingFinishAt: deliveryStatuses.stuffingFinishAt,
          exitMdcAt: deliveryStatuses.exitMdcAt,
          exitVolume: deliveryStatuses.exitVolume,
          exitVehicleNo: deliveryStatuses.exitVehicleNo,
          exitDriverPhone: deliveryStatuses.exitDriverPhone,
          arrivalAt: deliveryStatuses.arrivalAt,
          unloadingStartAt: deliveryStatuses.unloadingStartAt,
          unloadingFinishAt: deliveryStatuses.unloadingFinishAt,
          completedAt: deliveryStatuses.completedAt,
          createdAt: deliveryStatuses.createdAt,
          updatedAt: deliveryStatuses.updatedAt,
          // Delivery order info
          doNumber: deliveryOrders.doNumber,
          category: deliveryOrders.category,
          volumeCbm: deliveryOrders.volumeCbm,
          weightKg: deliveryOrders.weightKg,
          shipToParty: deliveryOrders.shipToParty,
          // Distributor info
          distributorName: distributors.name,
          distributorCode: distributors.distributorCode,
          distributorCity: distributors.city,
          // Plant info
          plantName: plants.name,
          plantCode: plants.code,
        })
        .from(deliveryStatuses)
        .leftJoin(
          deliveryOrders,
          eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id),
        )
        .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
        .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
        .where(eq(deliveryStatuses.tripId, params.tripId))
        .orderBy(getSortOrder(deliveryStatuses.createdAt, 'asc'));

      return { tripId: params.tripId, tripCode: trip.tripCode, statuses: data };
    },
    {
      auth: true,
      params: t.Object({ tripId: t.String() }),
    },
  )

  // ────────────────────────────────────────────
  // POST /:tripId/entrance — Record MDC entrance
  // ────────────────────────────────────────────
  .post(
    '/:tripId/entrance',
    async ({ params, body, user, set }) => {
      const tripId = params.tripId;

      // Verify the trip exists
      const trip = await db.query.trips.findFirst({
        where: eq(trips.id, tripId),
      });

      if (!trip) {
        set.status = 404;
        return { error: 'Trip not found' };
      }

      const results: any[] = [];
      const errors: any[] = [];

      for (const doId of body.deliveryOrderIds) {
        try {
          // Check if a delivery status record already exists
          let existing = await db.query.deliveryStatuses.findFirst({
            where: and(
              eq(deliveryStatuses.tripId, tripId),
              eq(deliveryStatuses.deliveryOrderId, doId),
            ),
          });

          // If not, create one with 'planned' status first
          if (!existing) {
            existing = await createDeliveryStatusForTrip(tripId, doId);
          }

          // Transition to entrance_mdc
          const updated = await transitionStatus({
            tripId,
            deliveryOrderId: doId,
            userId: user.id,
            toStatus: 'entrance_mdc',
            vehiclePlateVerified: body.vehiclePlateVerified,
            driverPhone: body.driverPhone,
            hasKtp: body.hasKtp,
            hasSim: body.hasSim,
            hasStnk: body.hasStnk,
            hasKir: body.hasKir,
            truckPhotoKey: body.truckPhotoKey,
          });

          results.push(updated);
        } catch (err: any) {
          errors.push({ deliveryOrderId: doId, error: err.message });
        }
      }

      if (errors.length > 0 && results.length === 0) {
        set.status = 400;
        return { error: 'All transitions failed', details: errors };
      }

      return { updated: results, errors };
    },
    {
      auth: true,
      params: t.Object({ tripId: t.String() }),
      body: t.Object({
        deliveryOrderIds: t.Array(t.String()),
        vehiclePlateVerified: t.String(),
        driverPhone: t.String(),
        hasKtp: t.Boolean(),
        hasSim: t.Boolean(),
        hasStnk: t.Boolean(),
        hasKir: t.Boolean(),
        truckPhotoKey: t.String(),
      }),
    },
  )

  // ────────────────────────────────────────────
  // POST /:tripId/stuffing — Record stuffing start/finish
  // ────────────────────────────────────────────
  .post(
    '/:tripId/stuffing',
    async ({ params, body, user, set }) => {
      const tripId = params.tripId;

      const trip = await db.query.trips.findFirst({
        where: eq(trips.id, tripId),
      });

      if (!trip) {
        set.status = 404;
        return { error: 'Trip not found' };
      }

      const toStatus =
        body.action === 'start' ? 'stuffing_start' : 'stuffing_finish';

      try {
        const updated = await transitionStatus({
          tripId,
          deliveryOrderId: body.deliveryOrderId,
          userId: user.id,
          toStatus: toStatus as 'stuffing_start' | 'stuffing_finish',
        });

        return updated;
      } catch (err: any) {
        set.status = 400;
        return { error: err.message };
      }
    },
    {
      auth: true,
      params: t.Object({ tripId: t.String() }),
      body: t.Object({
        deliveryOrderId: t.String(),
        action: t.Union([t.Literal('start'), t.Literal('finish')]),
      }),
    },
  )

  // ────────────────────────────────────────────
  // POST /:tripId/exit — Record MDC exit
  // ────────────────────────────────────────────
  .post(
    '/:tripId/exit',
    async ({ params, body, user, set }) => {
      const tripId = params.tripId;

      const trip = await db.query.trips.findFirst({
        where: eq(trips.id, tripId),
      });

      if (!trip) {
        set.status = 404;
        return { error: 'Trip not found' };
      }

      try {
        const updated = await transitionStatus({
          tripId,
          deliveryOrderId: body.deliveryOrderId,
          userId: user.id,
          toStatus: 'exit_mdc',
          exitVolume: String(body.volume),
          exitVehicleNo: body.vehicleNo,
          exitDriverPhone: body.driverPhone,
        });

        return updated;
      } catch (err: any) {
        set.status = 400;
        return { error: err.message };
      }
    },
    {
      auth: true,
      params: t.Object({ tripId: t.String() }),
      body: t.Object({
        deliveryOrderId: t.String(),
        volume: t.Number(),
        vehicleNo: t.String(),
        driverPhone: t.String(),
      }),
    },
  )

  // ────────────────────────────────────────────
  // POST /:tripId/arrival — Record arrival at destination
  // ────────────────────────────────────────────
  .post(
    '/:tripId/arrival',
    async ({ params, body, user, set }) => {
      const tripId = params.tripId;

      const trip = await db.query.trips.findFirst({
        where: eq(trips.id, tripId),
      });

      if (!trip) {
        set.status = 404;
        return { error: 'Trip not found' };
      }

      try {
        const updated = await transitionStatus({
          tripId,
          deliveryOrderId: body.deliveryOrderId,
          userId: user.id,
          toStatus: 'arrival_destination',
        });

        return updated;
      } catch (err: any) {
        set.status = 400;
        return { error: err.message };
      }
    },
    {
      auth: true,
      params: t.Object({ tripId: t.String() }),
      body: t.Object({
        deliveryOrderId: t.String(),
      }),
    },
  )

  // ────────────────────────────────────────────
  // POST /:tripId/unloading — Record unloading start/finish
  // ────────────────────────────────────────────
  .post(
    '/:tripId/unloading',
    async ({ params, body, user, set }) => {
      const tripId = params.tripId;

      const trip = await db.query.trips.findFirst({
        where: eq(trips.id, tripId),
      });

      if (!trip) {
        set.status = 404;
        return { error: 'Trip not found' };
      }

      try {
        if (body.action === 'start') {
          const updated = await transitionStatus({
            tripId,
            deliveryOrderId: body.deliveryOrderId,
            userId: user.id,
            toStatus: 'unloading_start',
          });

          return updated;
        } else {
          // action === 'finish'
          // First transition to unloading_finish
          const unloadingFinished = await transitionStatus({
            tripId,
            deliveryOrderId: body.deliveryOrderId,
            userId: user.id,
            toStatus: 'unloading_finish',
          });

          // Then auto-transition to completed
          const completed = await transitionStatus({
            tripId,
            deliveryOrderId: body.deliveryOrderId,
            userId: user.id,
            toStatus: 'completed',
          });

          return completed;
        }
      } catch (err: any) {
        set.status = 400;
        return { error: err.message };
      }
    },
    {
      auth: true,
      params: t.Object({ tripId: t.String() }),
      body: t.Object({
        deliveryOrderId: t.String(),
        action: t.Union([t.Literal('start'), t.Literal('finish')]),
      }),
    },
  )

  // ────────────────────────────────────────────
  // POST /:tripId/receive — Record receiving condition
  // ────────────────────────────────────────────
  .post(
    '/:tripId/receive',
    async ({ params, body, user, set }) => {
      // Verify user is receiver role
      if (!RECEIVER_ROLES.includes(user.role as UserRole)) {
        set.status = 403;
        return { error: 'Only receiver roles can record receiving' };
      }

      const doId = body.deliveryOrderId;

      // Verify the DO exists
      const doRecord = await db
        .select({
          id: deliveryOrders.id,
          distributorId: deliveryOrders.distributorId,
        })
        .from(deliveryOrders)
        .where(eq(deliveryOrders.id, doId))
        .limit(1);

      if (doRecord.length === 0) {
        set.status = 404;
        return { error: 'Delivery order not found' };
      }

      // Check distributor is mapped to receiver org
      const mapping = await db
        .select({ id: distributorReceivers.id })
        .from(distributorReceivers)
        .where(and(
          eq(distributorReceivers.distributorId, doRecord[0].distributorId),
          eq(distributorReceivers.receiverOrgId, user.organizationId!),
        ))
        .limit(1);

      if (mapping.length === 0) {
        set.status = 403;
        return { error: 'This delivery order is not assigned to your organization' };
      }

      // Check if receipt already exists
      const existingReceipt = await db
        .select({ id: deliveryReceipts.id })
        .from(deliveryReceipts)
        .where(and(
          eq(deliveryReceipts.deliveryOrderId, doId),
          eq(deliveryReceipts.tripId, params.tripId),
        ))
        .limit(1);

      if (existingReceipt.length > 0) {
        set.status = 409;
        return { error: 'Receipt already recorded for this delivery order' };
      }

      // Create receipt
      const [receipt] = await db
        .insert(deliveryReceipts)
        .values({
          deliveryOrderId: doId,
          tripId: params.tripId,
          receivedBy: user.id,
          status: body.status,
          receivedQuantity: body.receivedQuantity || null,
          damagedQuantity: body.damagedQuantity || null,
          missingQuantity: body.missingQuantity || null,
          reason: body.reason || null,
          photoKeys: body.photoKeys || null,
        })
        .returning();

      // Auto-complete the delivery status if not already completed
      const deliveryStatus = await db
        .select()
        .from(deliveryStatuses)
        .where(and(
          eq(deliveryStatuses.tripId, params.tripId),
          eq(deliveryStatuses.deliveryOrderId, doId),
        ))
        .limit(1);

      if (deliveryStatus.length > 0 && deliveryStatus[0].currentStatus !== 'completed') {
        const ds = deliveryStatus[0];
        const now = new Date();
        try {
          await db
            .update(deliveryStatuses)
            .set({
              currentStatus: 'completed',
              completedAt: now,
              updatedAt: now,
              ...(ds.arrivalAt ? {} : { arrivalAt: now, arrivalBy: user.id }),
              ...(ds.unloadingStartAt ? {} : { unloadingStartAt: now, unloadingBy: user.id }),
              ...(ds.unloadingFinishAt ? {} : { unloadingFinishAt: now }),
            })
            .where(eq(deliveryStatuses.id, ds.id));

          await db.insert(deliveryStatusLogs).values({
            deliveryStatusId: ds.id,
            fromStatus: ds.currentStatus,
            toStatus: 'completed',
            changedBy: user.id,
            metadata: { source: 'receiver_receipt', receiptId: receipt.id, receiptStatus: body.status },
          });
        } catch {
          // Non-fatal: receipt recorded even if status transition fails
        }
      }

      set.status = 201;
      return receipt;
    },
    {
      auth: true,
      params: t.Object({ tripId: t.String() }),
      body: t.Object({
        deliveryOrderId: t.String(),
        status: t.Union([t.Literal('accepted'), t.Literal('partial'), t.Literal('rejected')]),
        receivedQuantity: t.Optional(t.String()),
        damagedQuantity: t.Optional(t.String()),
        missingQuantity: t.Optional(t.String()),
        reason: t.Optional(t.String()),
        photoKeys: t.Optional(t.Array(t.String())),
      }),
    },
  );
