import { and, eq, sql, like } from 'drizzle-orm';
import { db } from '@wmt/db';
import { trips, tripOrders, vehicles } from '@wmt/db';

interface CreateTripParams {
  transporterOrgId: string;
  vehiclePlate: string;
  deliveryOrderId: string;
}

/**
 * Create or group a trip: if a trip already exists with the same vehicle + org + today's date,
 * add the DO to that trip. Otherwise create a new trip.
 */
export async function createOrGroupTrip(params: CreateTripParams) {
  const { transporterOrgId, vehiclePlate, deliveryOrderId } = params;

  // Look up vehicle by plate
  const vehicle = await db.query.vehicles.findFirst({
    where: eq(vehicles.plateNumber, vehiclePlate),
  });

  if (!vehicle) {
    throw new Error(`Vehicle not found: ${vehiclePlate}`);
  }

  // Check for existing trip with same vehicle + org + today's date prefix
  const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
  const tripCodePrefix = `TRIP-${today}`;

  const existingTrip = await db.query.trips.findFirst({
    where: and(
      eq(trips.transporterOrgId, transporterOrgId),
      eq(trips.vehicleId, vehicle.id),
      like(trips.tripCode, `${tripCodePrefix}%`),
      eq(trips.status, 'planned'),
    ),
  });

  if (existingTrip) {
    // Group into existing trip
    await db.insert(tripOrders).values({
      tripId: existingTrip.id,
      deliveryOrderId,
    });
    return existingTrip;
  }

  // Create new trip with generated code
  const tripCode = await generateTripCode(today);

  const [newTrip] = await db
    .insert(trips)
    .values({
      tripCode,
      transporterOrgId,
      vehicleId: vehicle.id,
      status: 'planned',
    })
    .returning();

  await db.insert(tripOrders).values({
    tripId: newTrip.id,
    deliveryOrderId,
  });

  return newTrip;
}

async function generateTripCode(dateStr: string): Promise<string> {
  const prefix = `TRIP-${dateStr}`;

  // Count existing trips with this date prefix
  const [result] = await db
    .select({ count: sql<number>`count(*)` })
    .from(trips)
    .where(like(trips.tripCode, `${prefix}%`));

  const seq = (Number(result.count) + 1).toString().padStart(3, '0');
  return `${prefix}${seq}`;
}
