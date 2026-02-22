import { db } from './index';
import {
  organizations,
  users,
  vehicles,
  distributors,
  plants,
  deliveryOrders,
  allocations,
  confirmations,
  trips,
  tripOrders,
  deliveryStatuses,
  deliveryStatusLogs,
  podDocuments,
  costClaims,
} from './schema';

async function seed() {
  console.log('Seeding database...');

  // Clean existing data (order matters for FK constraints)
  await db.delete(costClaims);
  await db.delete(podDocuments);
  await db.delete(deliveryStatusLogs);
  await db.delete(deliveryStatuses);
  await db.delete(tripOrders);
  await db.delete(trips);
  await db.delete(confirmations);
  await db.delete(allocations);
  await db.delete(deliveryOrders);
  await db.delete(vehicles);
  await db.delete(users);
  await db.delete(distributors);
  await db.delete(plants);
  await db.delete(organizations);
  console.log('Existing data cleared');

  // --- Organizations ---
  const [ffi, maersk] = await db
    .insert(organizations)
    .values([
      {
        name: 'Frisian Flag Indonesia',
        type: 'shipper',
        code: 'FFI',
        isActive: true,
      },
      {
        name: 'PT Maersk Indonesia',
        type: 'transporter',
        code: 'MAERSK',
        isActive: true,
      },
    ])
    .returning();

  console.log('Organizations seeded');

  // --- Users ---
  const passwordHash = await Bun.password.hash('password123');

  const [adminUser, , vendorPlanner, driver1] = await db
    .insert(users)
    .values([
      {
        email: 'admin@ffi.co.id',
        passwordHash,
        name: 'Admin FFI',
        role: 'ffi_admin',
        organizationId: ffi.id,
        phone: '+6281234567890',
      },
      {
        email: 'planner@ffi.co.id',
        passwordHash,
        name: 'Planner FFI',
        role: 'ffi_planner',
        organizationId: ffi.id,
        phone: '+6281234567891',
      },
      {
        email: 'planner@maersk.co.id',
        passwordHash,
        name: 'Vendor Planner Maersk',
        role: 'vendor_planner',
        organizationId: maersk.id,
        phone: '+6281234567892',
      },
      {
        email: 'driver1@maersk.co.id',
        passwordHash,
        name: 'Budi Santoso',
        role: 'driver',
        organizationId: maersk.id,
        phone: '+6281234567893',
      },
    ])
    .returning();

  console.log('Users seeded');

  // --- Vehicles ---
  const [vehicle1, vehicle2] = await db
    .insert(vehicles)
    .values([
      {
        organizationId: maersk.id,
        plateNumber: 'B 1234 XYZ',
        type: 'Built Up (BUP)',
        capacityCbm: '40.00',
        capacityKg: '15000.00',
      },
      {
        organizationId: maersk.id,
        plateNumber: 'B 5678 ABC',
        type: 'Container',
        capacityCbm: '60.00',
        capacityKg: '20000.00',
      },
      {
        organizationId: maersk.id,
        plateNumber: 'B 9012 DEF',
        type: 'Built Up (BUP)',
        capacityCbm: '40.00',
        capacityKg: '15000.00',
      },
    ])
    .returning();

  console.log('Vehicles seeded');

  // --- Distributors ---
  const [distJkt, distSby, distBdg, distSmg, distMdn] = await db
    .insert(distributors)
    .values([
      {
        distributorCode: 'DIST-JKT-001',
        name: 'PT Distribusi Jakarta Utama',
        city: 'Jakarta',
        province: 'DKI Jakarta',
        latitude: '-6.2088000',
        longitude: '106.8456000',
      },
      {
        distributorCode: 'DIST-SBY-001',
        name: 'PT Distribusi Surabaya Jaya',
        city: 'Surabaya',
        province: 'Jawa Timur',
        latitude: '-7.2575000',
        longitude: '112.7521000',
      },
      {
        distributorCode: 'DIST-BDG-001',
        name: 'PT Distribusi Bandung Makmur',
        city: 'Bandung',
        province: 'Jawa Barat',
        latitude: '-6.9175000',
        longitude: '107.6191000',
      },
      {
        distributorCode: 'DIST-SMG-001',
        name: 'PT Distribusi Semarang Sentosa',
        city: 'Semarang',
        province: 'Jawa Tengah',
        latitude: '-6.9666000',
        longitude: '110.4196000',
      },
      {
        distributorCode: 'DIST-MDN-001',
        name: 'PT Distribusi Medan Perkasa',
        city: 'Medan',
        province: 'Sumatera Utara',
        latitude: '3.5952000',
        longitude: '98.6722000',
      },
    ])
    .returning();

  console.log('Distributors seeded');

  // --- Plants ---
  const [plantCkr, plantJkt] = await db
    .insert(plants)
    .values([
      {
        code: 'PLT-CKR',
        name: 'FFI Cikarang MDC',
        city: 'Cikarang',
        latitude: '-6.3200000',
        longitude: '107.1700000',
      },
      {
        code: 'PLT-JKT',
        name: 'FFI Jakarta',
        city: 'Jakarta',
        latitude: '-6.2088000',
        longitude: '106.8456000',
      },
    ])
    .returning();

  console.log('Plants seeded');

  // --- Delivery Orders ---
  const today = new Date().toISOString().split('T')[0];

  const [do1, do2, do3, do4, do5] = await db
    .insert(deliveryOrders)
    .values([
      {
        doNumber: '814536650',
        category: 'GT_LAND',
        plantId: plantCkr.id,
        distributorId: distJkt.id,
        incoterms: 'Jakarta',
        volumeCbm: '9.9100',
        weightKg: '5200.0000',
        pieceCount: 120,
        shipToParty: 'PT Distribusi Jakarta Utama',
      },
      {
        doNumber: '814536651',
        category: 'MT',
        plantId: plantCkr.id,
        distributorId: distBdg.id,
        incoterms: 'Bandung',
        volumeCbm: '4.5600',
        weightKg: '2800.0000',
        pieceCount: 60,
        shipToParty: 'PT Distribusi Bandung Makmur',
      },
      {
        doNumber: '814536652',
        category: 'GT_SEA',
        plantId: plantCkr.id,
        distributorId: distMdn.id,
        incoterms: 'Medan',
        volumeCbm: '15.3200',
        weightKg: '8500.0000',
        pieceCount: 200,
        shipToParty: 'PT Distribusi Medan Perkasa',
      },
      {
        doNumber: '814536653',
        category: 'GT_LAND',
        plantId: plantJkt.id,
        distributorId: distSby.id,
        incoterms: 'Surabaya',
        volumeCbm: '12.0000',
        weightKg: '6300.0000',
        pieceCount: 150,
        shipToParty: 'PT Distribusi Surabaya Jaya',
      },
      {
        doNumber: '814536654',
        category: 'STO',
        plantId: plantCkr.id,
        distributorId: distSmg.id,
        incoterms: 'Semarang',
        volumeCbm: '7.8000',
        weightKg: '4100.0000',
        pieceCount: 90,
        shipToParty: 'PT Distribusi Semarang Sentosa',
      },
    ])
    .returning();

  console.log('Delivery Orders seeded');

  // --- Allocations ---
  const [alloc1, alloc2, alloc3, alloc4, alloc5] = await db
    .insert(allocations)
    .values([
      {
        deliveryOrderId: do1.id,
        transporterOrgId: maersk.id,
        allocationDate: today,
        allocationBatch: 'morning',
        status: 'pending',
      },
      {
        deliveryOrderId: do2.id,
        transporterOrgId: maersk.id,
        allocationDate: today,
        allocationBatch: 'morning',
        status: 'pending',
      },
      {
        deliveryOrderId: do3.id,
        transporterOrgId: maersk.id,
        allocationDate: today,
        allocationBatch: 'morning',
        status: 'pending',
      },
      {
        deliveryOrderId: do4.id,
        transporterOrgId: maersk.id,
        allocationDate: today,
        allocationBatch: 'evening',
        status: 'confirmed',
      },
      {
        deliveryOrderId: do5.id,
        transporterOrgId: maersk.id,
        allocationDate: today,
        allocationBatch: 'evening',
        status: 'not_confirmed',
      },
    ])
    .returning();

  console.log('Allocations seeded');

  // --- Confirmations (for the confirmed/not_confirmed allocations) ---
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  await db.insert(confirmations).values([
    {
      allocationId: alloc4.id,
      confirmedBy: vendorPlanner.id,
      status: 'confirmed',
      vehicleId: vehicle1.id,
      vehiclePlate: 'B 1234 XYZ',
      pickupDate: tomorrow,
      pickupTime: '08:00',
      etaMdc: new Date(Date.now() + 86400000 + 3600000 * 6), // tomorrow + 6h
      exception: false,
    },
    {
      allocationId: alloc5.id,
      confirmedBy: vendorPlanner.id,
      status: 'not_confirmed',
    },
  ]);

  console.log('Confirmations seeded');

  // --- Trips (for confirmed allocation) ---
  const dateStr = tomorrow.replace(/-/g, '');
  const [trip1] = await db
    .insert(trips)
    .values([
      {
        tripCode: `TRIP-${dateStr}001`,
        transporterOrgId: maersk.id,
        vehicleId: vehicle1.id,
        driverId: driver1.id,
        driverPhone: driver1.phone,
        status: 'planned',
      },
    ])
    .returning();

  await db.insert(tripOrders).values([
    {
      tripId: trip1.id,
      deliveryOrderId: do4.id,
    },
  ]);

  console.log('Trips seeded');

  // --- Delivery Statuses (for the trip's DO) ---
  const [ds1] = await db
    .insert(deliveryStatuses)
    .values([
      {
        tripId: trip1.id,
        deliveryOrderId: do4.id,
        currentStatus: 'entrance_mdc',
        entranceMdcAt: new Date(),
        entranceMdcBy: driver1.id,
        vehiclePlateVerified: 'B 1234 XYZ',
        driverPhone: driver1.phone,
        hasKtp: true,
        hasSim: true,
        hasStnk: true,
        hasKir: false,
        truckPhotoKey: 'truck-photos/sample-truck.jpg',
      },
    ])
    .returning();

  await db.insert(deliveryStatusLogs).values([
    {
      deliveryStatusId: ds1.id,
      fromStatus: 'planned',
      toStatus: 'entrance_mdc',
      changedBy: driver1.id,
      metadata: { vehiclePlate: 'B 1234 XYZ' },
    },
  ]);

  console.log('Delivery Statuses seeded');

  // --- POD Documents ---
  await db.insert(podDocuments).values([
    {
      deliveryOrderId: do4.id,
      tripId: trip1.id,
      vendorOrgId: maersk.id,
      distributorId: distSby.id,
      distributorName: 'PT Distribusi Surabaya Jaya',
      vehiclePlate: 'B 1234 XYZ',
      documentKey: 'pod-documents/sample-pod.jpg',
      status: 'submitted',
      submittedBy: driver1.id,
    },
  ]);

  console.log('POD Documents seeded');

  // --- Cost Claims ---
  await db.insert(costClaims).values([
    {
      tripId: trip1.id,
      deliveryOrderId: do4.id,
      vendorOrgId: maersk.id,
      claimType: 'overnight',
      amount: '350000',
      currency: 'IDR',
      description: 'Driver waited overnight at Surabaya distribution center due to late unloading schedule',
      documentKeys: ['pod-documents/receipt-overnight.jpg'],
      status: 'pending',
      submittedBy: vendorPlanner.id,
    },
  ]);

  console.log('Cost Claims seeded');
  console.log('Seeding complete!');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
