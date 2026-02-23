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
  products,
  vehicleTypes,
  consignmentPlans,
  consignmentPlanItems,
  broadcastOrders,
  broadcastQueues,
  distributorReceivers,
  deliveryReceipts,
} from './schema';

async function seed() {
  console.log('Seeding database...');

  // Clean existing data (order matters for FK constraints)
  await db.delete(deliveryReceipts);
  await db.delete(distributorReceivers);
  await db.delete(broadcastQueues);
  await db.delete(broadcastOrders);
  await db.delete(consignmentPlanItems);
  await db.delete(consignmentPlans);
  await db.delete(products);
  await db.delete(vehicleTypes);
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
  const [ffi, maersk, distJktOrg, jclOrg, abiOrg] = await db
    .insert(organizations)
    .values([
      {
        name: 'Frisian Flag Indonesia',
        type: 'sender',
        code: 'FFI',
        isActive: true,
      },
      {
        name: 'PT Maersk Indonesia',
        type: 'transporter',
        code: 'MAERSK',
        isActive: true,
      },
      {
        name: 'PT Distribusi Jakarta Utama',
        type: 'receiver',
        code: 'DIST-JKT',
        isActive: true,
      },
      {
        name: 'PT Jalur Cepat Logistik',
        type: 'transporter',
        code: 'JCL',
        isActive: true,
      },
      {
        name: 'PT Angkutan Baru Indonesia',
        type: 'transporter',
        code: 'ABI',
        isActive: true,
      },
    ])
    .returning();

  console.log('Organizations seeded');

  // --- Users ---
  const passwordHash = await Bun.password.hash('password123');

  const [adminUser, , , transporterManager, transporterDriver, , ] = await db
    .insert(users)
    .values([
      {
        email: 'admin@ffi.co.id',
        passwordHash,
        name: 'Admin FFI',
        role: 'admin',
        organizationId: ffi.id,
        phone: '+6281234567890',
      },
      {
        email: 'manager@ffi.co.id',
        passwordHash,
        name: 'Manager FFI',
        role: 'sender_manager',
        organizationId: ffi.id,
        phone: '+6281234567891',
      },
      {
        email: 'assistant@ffi.co.id',
        passwordHash,
        name: 'Assistant FFI',
        role: 'sender_assistant',
        organizationId: ffi.id,
        phone: '+6281234567896',
      },
      {
        email: 'manager@maersk.co.id',
        passwordHash,
        name: 'Manager Maersk',
        role: 'transporter_manager',
        organizationId: maersk.id,
        phone: '+6281234567892',
      },
      {
        email: 'transporterDriver@maersk.co.id',
        passwordHash,
        name: 'Budi Santoso',
        role: 'transporter_driver',
        organizationId: maersk.id,
        phone: '+6281234567893',
      },
      {
        email: 'warehouse@distjkt.co.id',
        passwordHash,
        name: 'Warehouse Manager Dist JKT',
        role: 'receiver_manager',
        organizationId: distJktOrg.id,
        phone: '+6281234567894',
      },
      {
        email: 'assistant@distjkt.co.id',
        passwordHash,
        name: 'Assistant Dist JKT',
        role: 'receiver_assistant',
        organizationId: distJktOrg.id,
        phone: '+6281234567895',
      },
    ])
    .returning();

  console.log('Users seeded');

  // Users for additional transporters
  const [jclManager] = await db
    .insert(users)
    .values([
      {
        email: 'manager@jcl.co.id',
        passwordHash,
        name: 'Manager JCL',
        role: 'transporter_manager',
        organizationId: jclOrg.id,
        phone: '+6281234567897',
      },
      {
        email: 'manager@abi.co.id',
        passwordHash,
        name: 'Manager ABI',
        role: 'transporter_manager',
        organizationId: abiOrg.id,
        phone: '+6281234567898',
      },
    ])
    .returning();

  console.log('Additional transporter users seeded');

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

  // --- Distributor-Receiver Mappings ---
  await db.insert(distributorReceivers).values([
    { distributorId: distJkt.id, receiverOrgId: distJktOrg.id },
    { distributorId: distSby.id, receiverOrgId: distJktOrg.id },
  ]);
  console.log('Distributor-receiver mappings seeded');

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

  // --- Products (Milk Box SKUs) ---
  console.log('Seeding products...');
  const seededProducts = await db
    .insert(products)
    .values([
      { sku: 'UHT-OMG-115-36', name: 'Frisian Flag Omega 115ml', category: 'uht_milk', unitSize: '115ml', unitsPerCase: 36, caseLengthCm: '38', caseWidthCm: '25', caseHeightCm: '16', caseWeightKg: '5.0', caseVolumeCbm: '0.015200' },
      { sku: 'UHT-OMG-180-36', name: 'Frisian Flag Omega 180ml', category: 'uht_milk', unitSize: '180ml', unitsPerCase: 36, caseLengthCm: '40', caseWidthCm: '27', caseHeightCm: '20', caseWeightKg: '7.5', caseVolumeCbm: '0.021600' },
      { sku: 'UHT-PF-225-36', name: 'Frisian Flag Purefarm 225ml', category: 'uht_milk', unitSize: '225ml', unitsPerCase: 36, caseLengthCm: '42', caseWidthCm: '28', caseHeightCm: '22', caseWeightKg: '9.5', caseVolumeCbm: '0.025872' },
      { sku: 'UHT-PF-946-12', name: 'Frisian Flag Purefarm 946ml', category: 'uht_milk', unitSize: '946ml', unitsPerCase: 12, caseLengthCm: '40', caseWidthCm: '30', caseHeightCm: '22', caseWeightKg: '12.5', caseVolumeCbm: '0.026400' },
      { sku: 'UHT-EN-900-12', name: 'Frisian Flag Energo 900ml', category: 'uht_milk', unitSize: '900ml', unitsPerCase: 12, caseLengthCm: '40', caseWidthCm: '30', caseHeightCm: '22', caseWeightKg: '12.0', caseVolumeCbm: '0.026400' },
      { sku: 'SCM-CAN-370-48', name: 'Bendera SCM Can 370g', category: 'condensed_milk', unitSize: '370g', unitsPerCase: 48, caseLengthCm: '52', caseWidthCm: '39', caseHeightCm: '18', caseWeightKg: '20.0', caseVolumeCbm: '0.036504' },
      { sku: 'SCM-CAN-490-48', name: 'Bendera SCM Can 490g', category: 'condensed_milk', unitSize: '490g', unitsPerCase: 48, caseLengthCm: '52', caseWidthCm: '39', caseHeightCm: '22', caseWeightKg: '26.0', caseVolumeCbm: '0.044616' },
      { sku: 'SCM-PCH-545-24', name: 'Bendera SCM Pouch 545g', category: 'condensed_milk', unitSize: '545g', unitsPerCase: 24, caseLengthCm: '42', caseWidthCm: '32', caseHeightCm: '20', caseWeightKg: '14.5', caseVolumeCbm: '0.026880' },
      { sku: 'SCM-SAC-38-120', name: 'Bendera SCM Sachet 38g', category: 'condensed_milk', unitSize: '38g', unitsPerCase: 120, caseLengthCm: '45', caseWidthCm: '30', caseHeightCm: '22', caseWeightKg: '6.0', caseVolumeCbm: '0.029700' },
      { sku: 'PWD-FC-400-24', name: 'FF Full Cream Powder 400g', category: 'powdered_milk', unitSize: '400g', unitsPerCase: 24, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '28', caseWeightKg: '11.0', caseVolumeCbm: '0.048384' },
      { sku: 'PWD-FC-800-18', name: 'FF Full Cream Powder 800g', category: 'powdered_milk', unitSize: '800g', unitsPerCase: 18, caseLengthCm: '52', caseWidthCm: '36', caseHeightCm: '30', caseWeightKg: '16.0', caseVolumeCbm: '0.056160' },
      { sku: 'PWD-KMP-30-120', name: 'FF Kompleta Sachet 30g', category: 'powdered_milk', unitSize: '30g', unitsPerCase: 120, caseLengthCm: '40', caseWidthCm: '28', caseHeightCm: '20', caseWeightKg: '5.0', caseVolumeCbm: '0.022400' },
      { sku: 'GUM-PG-200-24', name: 'Primagro 200g', category: 'growing_up_milk', unitSize: '200g', unitsPerCase: 24, caseLengthCm: '44', caseWidthCm: '32', caseHeightCm: '24', caseWeightKg: '6.0', caseVolumeCbm: '0.033792' },
      { sku: 'GUM-PG-400-24', name: 'Primagro 400g', category: 'growing_up_milk', unitSize: '400g', unitsPerCase: 24, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '28', caseWeightKg: '11.5', caseVolumeCbm: '0.048384' },
      { sku: 'GUM-PG-800-12', name: 'Primagro 800g', category: 'growing_up_milk', unitSize: '800g', unitsPerCase: 12, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '24', caseWeightKg: '11.0', caseVolumeCbm: '0.041472' },
      { sku: 'GUM-PG-1200-8', name: 'Primagro 1200g', category: 'growing_up_milk', unitSize: '1200g', unitsPerCase: 8, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '26', caseWeightKg: '11.0', caseVolumeCbm: '0.044928' },
      { sku: 'GUM-FF123-400-24', name: 'FF 123 400g', category: 'growing_up_milk', unitSize: '400g', unitsPerCase: 24, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '28', caseWeightKg: '11.5', caseVolumeCbm: '0.048384' },
      { sku: 'MAT-PM-200-24', name: 'Primamum 200g', category: 'maternal_milk', unitSize: '200g', unitsPerCase: 24, caseLengthCm: '44', caseWidthCm: '32', caseHeightCm: '24', caseWeightKg: '6.0', caseVolumeCbm: '0.033792' },
      { sku: 'MAT-PM-400-24', name: 'Primamum 400g', category: 'maternal_milk', unitSize: '400g', unitsPerCase: 24, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '28', caseWeightKg: '11.5', caseVolumeCbm: '0.048384' },
      { sku: 'MAT-PM-800-12', name: 'Primamum 800g', category: 'maternal_milk', unitSize: '800g', unitsPerCase: 12, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '24', caseWeightKg: '11.0', caseVolumeCbm: '0.041472' },
    ])
    .returning();
  console.log(`  Seeded ${seededProducts.length} products`);

  // --- Vehicle Types ---
  console.log('Seeding vehicle types...');
  const seededVehicleTypes = await db
    .insert(vehicleTypes)
    .values([
      { code: 'PICKUP', name: 'Pickup (Carry/L300)', capacityKg: 1500, capacityCbm: '2.00', lengthM: '2.50', widthM: '1.50', heightM: '1.30', costPerTripIdr: 500000, axles: 2, wheels: 4, suitableFor: ['GT_LAND'] },
      { code: 'BLIND_VAN', name: 'Blind Van (Gran Max)', capacityKg: 750, capacityCbm: '3.00', lengthM: '2.40', widthM: '1.40', heightM: '1.20', costPerTripIdr: 400000, axles: 2, wheels: 4, suitableFor: ['GT_LAND'] },
      { code: 'CDE', name: 'Colt Diesel Engkel (CDE)', capacityKg: 2000, capacityCbm: '6.00', lengthM: '3.30', widthM: '1.80', heightM: '1.80', costPerTripIdr: 1200000, axles: 2, wheels: 4, suitableFor: ['GT_LAND', 'MT'] },
      { code: 'CDD', name: 'Colt Diesel Double (CDD)', capacityKg: 4000, capacityCbm: '14.00', lengthM: '4.00', widthM: '2.00', heightM: '2.00', costPerTripIdr: 2000000, axles: 2, wheels: 6, suitableFor: ['GT_LAND', 'MT'] },
      { code: 'CDD_LONG', name: 'CDD Long/Jumbo', capacityKg: 6000, capacityCbm: '22.00', lengthM: '6.00', widthM: '2.20', heightM: '2.20', costPerTripIdr: 2800000, axles: 2, wheels: 6, suitableFor: ['GT_LAND', 'MT', 'STO'] },
      { code: 'FUSO', name: 'Fuso Box', capacityKg: 10000, capacityCbm: '28.00', lengthM: '5.50', widthM: '2.20', heightM: '2.40', costPerTripIdr: 4500000, axles: 2, wheels: 6, suitableFor: ['GT_LAND', 'MT', 'STO'] },
      { code: 'TRONTON', name: 'Tronton 3-Axle', capacityKg: 20000, capacityCbm: '45.00', lengthM: '8.00', widthM: '2.40', heightM: '2.40', costPerTripIdr: 7500000, axles: 3, wheels: 10, suitableFor: ['GT_LAND', 'MT', 'STO'] },
      { code: 'TRONTON_WB', name: 'Tronton Wingbox', capacityKg: 20000, capacityCbm: '58.00', lengthM: '9.40', widthM: '2.40', heightM: '2.90', costPerTripIdr: 8500000, axles: 3, wheels: 10, suitableFor: ['GT_LAND', 'MT', 'STO'] },
      { code: 'CONTAINER_20', name: 'Container 20ft', capacityKg: 25000, capacityCbm: '28.00', lengthM: '5.90', widthM: '2.35', heightM: '2.39', costPerTripIdr: 12000000, axles: 3, wheels: 10, suitableFor: ['GT_SEA'] },
      { code: 'CONTAINER_40', name: 'Container 40ft', capacityKg: 26500, capacityCbm: '58.00', lengthM: '12.00', widthM: '2.35', heightM: '2.39', costPerTripIdr: 18000000, axles: 3, wheels: 10, suitableFor: ['GT_SEA'] },
    ])
    .returning();
  console.log(`  Seeded ${seededVehicleTypes.length} vehicle types`);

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
      confirmedBy: transporterManager.id,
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
      confirmedBy: transporterManager.id,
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
        driverId: transporterDriver.id,
        driverPhone: transporterDriver.phone,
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
        entranceMdcBy: transporterDriver.id,
        vehiclePlateVerified: 'B 1234 XYZ',
        driverPhone: transporterDriver.phone,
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
      changedBy: transporterDriver.id,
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
      submittedBy: transporterDriver.id,
    },
  ]);

  console.log('POD Documents seeded');

  // --- Historical trips for vendor avg delivery time calculation ---
  console.log('Seeding historical trip data for vendor delivery times...');

  async function seedCompletedTrip(
    orgId: string,
    driverId: string,
    doId: string,
    entranceTime: Date,
    completedTime: Date,
    index: number,
  ) {
    const code = `TRIP-HIST${String(index).padStart(4, '0')}`;
    const [trip] = await db
      .insert(trips)
      .values({
        tripCode: code,
        transporterOrgId: orgId,
        driverId,
        status: 'completed',
      })
      .returning();

    await db.insert(tripOrders).values({ tripId: trip.id, deliveryOrderId: doId });

    await db.insert(deliveryStatuses).values({
      tripId: trip.id,
      deliveryOrderId: doId,
      currentStatus: 'completed',
      entranceMdcAt: entranceTime,
      entranceMdcBy: driverId,
      completedAt: completedTime,
    });

    return trip;
  }

  // Maersk: 10 completed trips, avg ~20 hours
  for (let i = 0; i < 10; i++) {
    const entrance = new Date(Date.now() - (30 - i) * 86400000);
    const completed = new Date(entrance.getTime() + (18 + Math.random() * 4) * 3600000);
    await seedCompletedTrip(maersk.id, transporterDriver.id, do1.id, entrance, completed, i + 1);
  }

  // JCL: 15 completed trips, avg ~16 hours (fast)
  for (let i = 0; i < 15; i++) {
    const entrance = new Date(Date.now() - (30 - i) * 86400000);
    const completed = new Date(entrance.getTime() + (14 + Math.random() * 4) * 3600000);
    await seedCompletedTrip(jclOrg.id, jclManager.id, do2.id, entrance, completed, 100 + i);
  }

  // ABI: 0 completed trips (new vendor, no data)
  console.log('  Historical trips seeded (Maersk: 10, JCL: 15, ABI: 0)');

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
      submittedBy: transporterManager.id,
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
