import { eq, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { deliveryStatuses, deliveryStatusLogs } from '@wmt/db';
import { VALID_TRANSITIONS, DeliveryStatus } from '@wmt/shared';

/**
 * Check whether a status transition is valid per the VALID_TRANSITIONS map.
 */
export function validateTransition(current: string, next: string): boolean {
  const allowed = VALID_TRANSITIONS[current as DeliveryStatus];
  if (!allowed) return false;
  return (allowed as readonly string[]).includes(next);
}

// ---- Transition parameter types per status ----

interface BaseTransitionParams {
  tripId: string;
  deliveryOrderId: string;
  userId: string;
}

interface EntranceMdcParams extends BaseTransitionParams {
  toStatus: 'entrance_mdc';
  vehiclePlateVerified: string;
  driverPhone: string;
  hasKtp: boolean;
  hasSim: boolean;
  hasStnk: boolean;
  hasKir: boolean;
  truckPhotoKey: string;
}

interface StuffingStartParams extends BaseTransitionParams {
  toStatus: 'stuffing_start';
}

interface StuffingFinishParams extends BaseTransitionParams {
  toStatus: 'stuffing_finish';
}

interface ExitMdcParams extends BaseTransitionParams {
  toStatus: 'exit_mdc';
  exitVolume: string;
  exitVehicleNo: string;
  exitDriverPhone: string;
}

interface ArrivalDestinationParams extends BaseTransitionParams {
  toStatus: 'arrival_destination';
}

interface UnloadingStartParams extends BaseTransitionParams {
  toStatus: 'unloading_start';
}

interface UnloadingFinishParams extends BaseTransitionParams {
  toStatus: 'unloading_finish';
}

interface CompletedParams extends BaseTransitionParams {
  toStatus: 'completed';
}

type TransitionParams =
  | EntranceMdcParams
  | StuffingStartParams
  | StuffingFinishParams
  | ExitMdcParams
  | ArrivalDestinationParams
  | UnloadingStartParams
  | UnloadingFinishParams
  | CompletedParams;

/**
 * Transition a delivery status record from its current state to the next state.
 *
 * 1. Looks up the record by tripId + deliveryOrderId
 * 2. Validates the transition
 * 3. Updates status-specific fields
 * 4. Creates an audit log entry
 * 5. Returns the updated record
 */
export async function transitionStatus(params: TransitionParams) {
  const { tripId, deliveryOrderId, userId, toStatus } = params;

  // Look up existing delivery status record
  const existing = await db.query.deliveryStatuses.findFirst({
    where: and(
      eq(deliveryStatuses.tripId, tripId),
      eq(deliveryStatuses.deliveryOrderId, deliveryOrderId),
    ),
  });

  if (!existing) {
    throw new Error('Delivery status record not found');
  }

  const currentStatus = existing.currentStatus;

  // Validate that the transition is allowed
  if (!validateTransition(currentStatus, toStatus)) {
    throw new Error(
      `Invalid transition from '${currentStatus}' to '${toStatus}'`,
    );
  }

  const now = new Date();

  // Build update payload based on target status
  let updateData: Record<string, unknown> = {
    currentStatus: toStatus,
    updatedAt: now,
  };

  switch (toStatus) {
    case 'entrance_mdc': {
      const p = params as EntranceMdcParams;
      updateData = {
        ...updateData,
        entranceMdcAt: now,
        entranceMdcBy: userId,
        vehiclePlateVerified: p.vehiclePlateVerified,
        driverPhone: p.driverPhone,
        hasKtp: p.hasKtp,
        hasSim: p.hasSim,
        hasStnk: p.hasStnk,
        hasKir: p.hasKir,
        truckPhotoKey: p.truckPhotoKey,
      };
      break;
    }
    case 'stuffing_start': {
      updateData = {
        ...updateData,
        stuffingStartAt: now,
        stuffingStartBy: userId,
      };
      break;
    }
    case 'stuffing_finish': {
      updateData = {
        ...updateData,
        stuffingFinishAt: now,
        stuffingFinishBy: userId,
      };
      break;
    }
    case 'exit_mdc': {
      const p = params as ExitMdcParams;
      updateData = {
        ...updateData,
        exitMdcAt: now,
        exitMdcBy: userId,
        exitVolume: p.exitVolume,
        exitVehicleNo: p.exitVehicleNo,
        exitDriverPhone: p.exitDriverPhone,
      };
      break;
    }
    case 'arrival_destination': {
      updateData = {
        ...updateData,
        arrivalAt: now,
        arrivalBy: userId,
      };
      break;
    }
    case 'unloading_start': {
      updateData = {
        ...updateData,
        unloadingStartAt: now,
        unloadingBy: userId,
      };
      break;
    }
    case 'unloading_finish': {
      updateData = {
        ...updateData,
        unloadingFinishAt: now,
        // unloadingBy is already set during unloading_start
      };
      break;
    }
    case 'completed': {
      updateData = {
        ...updateData,
        completedAt: now,
      };
      break;
    }
  }

  // Update the delivery status record
  const [updated] = await db
    .update(deliveryStatuses)
    .set(updateData)
    .where(eq(deliveryStatuses.id, existing.id))
    .returning();

  // Create audit log entry
  await db.insert(deliveryStatusLogs).values({
    deliveryStatusId: existing.id,
    fromStatus: currentStatus,
    toStatus,
    changedBy: userId,
    metadata: params,
  });

  return updated;
}

/**
 * Create a new delivery status record with status 'planned'.
 * Called when a trip is created (during the confirmation flow) or
 * when entrance is recorded for a DO that doesn't have a status record yet.
 */
export async function createDeliveryStatusForTrip(
  tripId: string,
  deliveryOrderId: string,
) {
  const [record] = await db
    .insert(deliveryStatuses)
    .values({
      tripId,
      deliveryOrderId,
      currentStatus: 'planned',
    })
    .returning();

  return record;
}
