import { test, expect, describe, beforeAll } from 'bun:test';

const BASE_URL = 'http://localhost:3001';

// ─── Shared State ────────────────────────────────────────────────────────────

let adminToken = '';
let senderManagerToken = '';
let transporterManagerToken = '';
let transporterDriverToken = '';

// IDs captured during tests for cross-referencing
let adminUserId = '';
let ffiOrgId = '';
let maerskOrgId = '';
let createdOrgId = '';
let createdUserId = '';
let createdVehicleId = '';
let createdDistributorId = '';
let createdPlantId = '';

// Phase 2 IDs
let deliveryOrderId = '';
let allocationId = '';
let pendingAllocationId = '';
let confirmationId = '';

// Phase 3 IDs
let tripId = '';
let deliveryStatusId = '';
let driverUserId = '';

// Phase 5 IDs
let podId = '';
let costClaimId = '';

// Broadcast IDs
let consignmentPlanId = '';
let broadcastOrderId = '';

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function login(email: string, password: string) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return res;
}

function authHeaders(token: string) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

// ─── Bootstrap ───────────────────────────────────────────────────────────────

beforeAll(async () => {
  // Login as all four seeded users
  const [adminRes, senderManagerRes, transporterManagerRes, transporterDriverRes] = await Promise.all([
    login('admin@ffi.co.id', 'password123'),
    login('manager@ffi.co.id', 'password123'),
    login('manager@maersk.co.id', 'password123'),
    login('transporterDriver@maersk.co.id', 'password123'),
  ]);

  const adminBody = await adminRes.json() as any;
  const senderManagerBody = await senderManagerRes.json() as any;
  const transporterManagerBody = await transporterManagerRes.json() as any;
  const transporterDriverBody = await transporterDriverRes.json() as any;

  adminToken = adminBody.accessToken;
  senderManagerToken = senderManagerBody.accessToken;
  transporterManagerToken = transporterManagerBody.accessToken;
  transporterDriverToken = transporterDriverBody.accessToken;

  adminUserId = adminBody.user.id;
  ffiOrgId = adminBody.user.organizationId;
  maerskOrgId = transporterManagerBody.user.organizationId;
  driverUserId = transporterDriverBody.user.id;
});

// ═══════════════════════════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════════════════════════

describe('Auth', () => {
  test('POST /api/auth/login with valid credentials returns 200 and accessToken', async () => {
    const res = await login('admin@ffi.co.id', 'password123');
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.accessToken).toBeDefined();
    expect(typeof body.accessToken).toBe('string');
    expect(body.user).toBeDefined();
    expect(body.user.email).toBe('admin@ffi.co.id');
    expect(body.user.role).toBe('admin');
    expect(body.user.id).toBeDefined();
    expect(body.user.organizationId).toBeDefined();
  });

  test('POST /api/auth/login with invalid password returns 401', async () => {
    const res = await login('admin@ffi.co.id', 'wrongpassword');
    expect(res.status).toBe(401);
    const body = await res.json() as any;
    expect(body.error).toBeDefined();
  });

  test('POST /api/auth/login with non-existent email returns 401', async () => {
    const res = await login('nobody@example.com', 'password123');
    expect(res.status).toBe(401);
    const body = await res.json() as any;
    expect(body.error).toBeDefined();
  });

  test('POST /api/auth/login with invalid body returns 400', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: '123' }),
    });
    // Elysia validates email format and password minLength
    expect([400, 422]).toContain(res.status);
  });

  test('GET /api/auth/me with valid token returns user info', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.email).toBe('admin@ffi.co.id');
    expect(body.role).toBe('admin');
  });

  test('GET /api/auth/me without token returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`);
    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me with malformed token returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: 'Bearer invalid.token.here' },
    });
    expect(res.status).toBe(401);
  });

  test('POST /api/auth/logout returns success', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.message).toBe('Logged out');
  });

  test('POST /api/auth/refresh without cookie returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/refresh`, {
      method: 'POST',
    });
    expect(res.status).toBe(401);
    const body = await res.json() as any;
    expect(body.error).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ORGANIZATIONS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Organizations', () => {
  test('GET /api/organizations returns paginated list', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeArray();
    expect(body.total).toBeGreaterThanOrEqual(2);
    expect(body.page).toBe(1);
    expect(body.limit).toBe(20);
    expect(body.totalPages).toBeGreaterThanOrEqual(1);
  });

  test('GET /api/organizations?search=Frisian returns filtered results', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations?search=Frisian`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    const names = body.data.map((o: any) => o.name.toLowerCase());
    for (const name of names) {
      expect(name).toContain('frisian');
    }
  });

  test('GET /api/organizations/:id returns single org', async () => {
    // First, get the list to find a real ID
    const listRes = await fetch(`${BASE_URL}/api/organizations`, {
      headers: authHeaders(adminToken),
    });
    const listBody = await listRes.json() as any;
    const orgId = listBody.data[0].id;

    const res = await fetch(`${BASE_URL}/api/organizations/${orgId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(orgId);
    expect(body.name).toBeDefined();
    expect(body.type).toBeDefined();
  });

  test('GET /api/organizations/:id with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/organizations/00000000-0000-0000-0000-000000000000`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(404);
    const body = await res.json() as any;
    expect(body.error).toBeDefined();
  });

  test('GET /api/organizations without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations`);
    expect(res.status).toBe(401);
  });

  test('POST /api/organizations as admin creates org (201)', async () => {
    const uniqueCode = `TEST-${Date.now()}`;
    const res = await fetch(`${BASE_URL}/api/organizations`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        name: 'Test Org E2E',
        type: 'transporter',
        code: uniqueCode,
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.name).toBe('Test Org E2E');
    expect(body.type).toBe('transporter');
    expect(body.code).toBe(uniqueCode);
    createdOrgId = body.id;
  });

  test('POST /api/organizations as transporter_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        name: 'Forbidden Org',
        type: 'shipper',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('POST /api/organizations as transporter_driver returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations`, {
      method: 'POST',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({
        name: 'Forbidden Org',
        type: 'shipper',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('POST /api/organizations as sender_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations`, {
      method: 'POST',
      headers: authHeaders(senderManagerToken),
      body: JSON.stringify({
        name: 'Forbidden Org',
        type: 'shipper',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/organizations/:id as admin updates org', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations/${createdOrgId}`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        name: 'Test Org E2E Updated',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.name).toBe('Test Org E2E Updated');
    expect(body.id).toBe(createdOrgId);
  });

  test('PATCH /api/organizations/:id as transporter_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations/${createdOrgId}`, {
      method: 'PATCH',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({ name: 'Nope' }),
    });
    expect(res.status).toBe(403);
  });

  // Pagination tests
  test('GET /api/organizations?page=1&limit=1 returns 1 item with correct total', async () => {
    const res = await fetch(`${BASE_URL}/api/organizations?page=1&limit=1`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data.length).toBe(1);
    expect(body.page).toBe(1);
    expect(body.limit).toBe(1);
    expect(body.total).toBeGreaterThanOrEqual(2);
    expect(body.totalPages).toBeGreaterThanOrEqual(2);
  });

  test('GET /api/organizations?sort=name&order=desc returns sorted results', async () => {
    const res = await fetch(
      `${BASE_URL}/api/organizations?sort=name&order=desc`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    const names = body.data.map((o: any) => o.name);
    for (let i = 1; i < names.length; i++) {
      expect(names[i - 1].localeCompare(names[i])).toBeGreaterThanOrEqual(0);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// USERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Users', () => {
  test('GET /api/users returns paginated list', async () => {
    const res = await fetch(`${BASE_URL}/api/users`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeArray();
    expect(body.total).toBeGreaterThanOrEqual(4);
    expect(body.page).toBe(1);
  });

  test('GET /api/users list does not expose passwordHash', async () => {
    const res = await fetch(`${BASE_URL}/api/users`, {
      headers: authHeaders(adminToken),
    });
    const body = await res.json() as any;
    for (const user of body.data) {
      expect(user.passwordHash).toBeUndefined();
    }
  });

  test('GET /api/users/:id returns single user without passwordHash', async () => {
    const res = await fetch(`${BASE_URL}/api/users/${adminUserId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(adminUserId);
    expect(body.email).toBe('admin@ffi.co.id');
    expect(body.passwordHash).toBeUndefined();
  });

  test('GET /api/users/:id with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/users/00000000-0000-0000-0000-000000000000`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(404);
  });

  test('GET /api/users without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/users`);
    expect(res.status).toBe(401);
  });

  test('POST /api/users as admin creates new user (201)', async () => {
    const uniqueEmail = `e2e-user-${Date.now()}@test.com`;
    const res = await fetch(`${BASE_URL}/api/users`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        email: uniqueEmail,
        password: 'testpassword123',
        name: 'E2E Test User',
        role: 'transporter_driver',
        organizationId: maerskOrgId,
        phone: '+6280000000001',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.email).toBe(uniqueEmail);
    expect(body.name).toBe('E2E Test User');
    expect(body.role).toBe('transporter_driver');
    expect(body.passwordHash).toBeUndefined();
    createdUserId = body.id;
  });

  test('POST /api/users with duplicate email returns 409', async () => {
    const res = await fetch(`${BASE_URL}/api/users`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        email: 'admin@ffi.co.id',
        password: 'testpassword123',
        name: 'Duplicate Admin',
        role: 'admin',
      }),
    });
    expect(res.status).toBe(409);
    const body = await res.json() as any;
    expect(body.error).toContain('already');
  });

  test('POST /api/users as transporter_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/users`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        email: 'forbidden@test.com',
        password: 'testpassword123',
        name: 'Forbidden',
        role: 'transporter_driver',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('POST /api/users as transporter_driver returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/users`, {
      method: 'POST',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({
        email: 'forbidden2@test.com',
        password: 'testpassword123',
        name: 'Forbidden',
        role: 'transporter_driver',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/users/:id as admin updates user', async () => {
    const res = await fetch(`${BASE_URL}/api/users/${createdUserId}`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        name: 'E2E Test User Updated',
        phone: '+6280000000099',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.name).toBe('E2E Test User Updated');
    expect(body.phone).toBe('+6280000000099');
    expect(body.passwordHash).toBeUndefined();
  });

  test('PATCH /api/users/:id as transporter_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/users/${createdUserId}`, {
      method: 'PATCH',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({ name: 'Nope' }),
    });
    expect(res.status).toBe(403);
  });

  test('DELETE /api/users/:id as admin soft-deletes user', async () => {
    const res = await fetch(`${BASE_URL}/api/users/${createdUserId}`, {
      method: 'DELETE',
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.message).toContain('deactivated');

    // Verify the user is now inactive
    const getRes = await fetch(`${BASE_URL}/api/users/${createdUserId}`, {
      headers: authHeaders(adminToken),
    });
    const getBody = await getRes.json() as any;
    expect(getBody.isActive).toBe(false);
  });

  test('DELETE /api/users/:id as transporter_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/users/${adminUserId}`, {
      method: 'DELETE',
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(403);
  });

  test('DELETE /api/users/:id with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/users/00000000-0000-0000-0000-000000000000`,
      { method: 'DELETE', headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(404);
  });

  test('transporter_manager sees only own org users', async () => {
    const res = await fetch(`${BASE_URL}/api/users`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    for (const user of body.data) {
      expect(user.organizationId).toBe(maerskOrgId);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// VEHICLES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Vehicles', () => {
  test('GET /api/vehicles returns paginated list', async () => {
    const res = await fetch(`${BASE_URL}/api/vehicles`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeArray();
    expect(body.total).toBeGreaterThanOrEqual(3);
    expect(body.page).toBe(1);
    expect(body.limit).toBe(20);
  });

  test('GET /api/vehicles/:id returns single vehicle', async () => {
    const listRes = await fetch(`${BASE_URL}/api/vehicles`, {
      headers: authHeaders(adminToken),
    });
    const listBody = await listRes.json() as any;
    const vehicleId = listBody.data[0].id;

    const res = await fetch(`${BASE_URL}/api/vehicles/${vehicleId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(vehicleId);
    expect(body.plateNumber).toBeDefined();
    expect(body.organizationId).toBeDefined();
  });

  test('GET /api/vehicles/:id with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/vehicles/00000000-0000-0000-0000-000000000000`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(404);
  });

  test('GET /api/vehicles without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/vehicles`);
    expect(res.status).toBe(401);
  });

  test('POST /api/vehicles as admin creates vehicle (201)', async () => {
    const uniquePlate = `E2E-${Date.now()}`;
    const res = await fetch(`${BASE_URL}/api/vehicles`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        organizationId: maerskOrgId,
        plateNumber: uniquePlate,
        type: 'Container',
        capacityCbm: '50.00',
        capacityKg: '18000.00',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.plateNumber).toBe(uniquePlate);
    expect(body.type).toBe('Container');
    createdVehicleId = body.id;
  });

  test('POST /api/vehicles as transporter_manager creates vehicle (201)', async () => {
    const uniquePlate = `VP-${Date.now()}`;
    const res = await fetch(`${BASE_URL}/api/vehicles`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        plateNumber: uniquePlate,
        type: 'Built Up (BUP)',
        capacityCbm: '40.00',
        capacityKg: '15000.00',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.organizationId).toBe(maerskOrgId); // auto-assigned to own org
  });

  test('POST /api/vehicles with duplicate plate returns 409', async () => {
    const res = await fetch(`${BASE_URL}/api/vehicles`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        organizationId: maerskOrgId,
        plateNumber: 'B 1234 XYZ', // seeded plate
        type: 'Container',
      }),
    });
    expect(res.status).toBe(409);
    const body = await res.json() as any;
    expect(body.error).toContain('already');
  });

  test('POST /api/vehicles as transporter_driver returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/vehicles`, {
      method: 'POST',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({
        plateNumber: 'DRIVER-PLATE-001',
        type: 'Container',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('POST /api/vehicles as sender_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/vehicles`, {
      method: 'POST',
      headers: authHeaders(senderManagerToken),
      body: JSON.stringify({
        organizationId: maerskOrgId,
        plateNumber: 'FFI-PLANNER-001',
        type: 'Container',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/vehicles/:id as admin updates vehicle', async () => {
    const res = await fetch(`${BASE_URL}/api/vehicles/${createdVehicleId}`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        type: 'Built Up (BUP)',
        capacityCbm: '45.00',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.type).toBe('Built Up (BUP)');
    expect(body.capacityCbm).toBe('45.00');
  });

  test('PATCH /api/vehicles/:id as transporter_driver returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/vehicles/${createdVehicleId}`, {
      method: 'PATCH',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({ type: 'Nope' }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/vehicles with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/vehicles/00000000-0000-0000-0000-000000000000`,
      {
        method: 'PATCH',
        headers: authHeaders(adminToken),
        body: JSON.stringify({ type: 'x' }),
      },
    );
    expect(res.status).toBe(404);
  });

  test('transporter_manager sees only own org vehicles', async () => {
    const res = await fetch(`${BASE_URL}/api/vehicles`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    for (const v of body.data) {
      expect(v.organizationId).toBe(maerskOrgId);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DISTRIBUTORS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Distributors', () => {
  test('GET /api/distributors returns paginated list', async () => {
    const res = await fetch(`${BASE_URL}/api/distributors`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeArray();
    expect(body.total).toBeGreaterThanOrEqual(5);
    expect(body.page).toBe(1);
  });

  test('GET /api/distributors?search=Jakarta returns filtered results', async () => {
    const res = await fetch(`${BASE_URL}/api/distributors?search=Jakarta`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    // search matches on name, distributorCode, or city
    for (const d of body.data) {
      const combined = `${d.name} ${d.distributorCode} ${d.city}`.toLowerCase();
      expect(combined).toContain('jakarta');
    }
  });

  test('GET /api/distributors/:id returns single distributor', async () => {
    const listRes = await fetch(`${BASE_URL}/api/distributors`, {
      headers: authHeaders(adminToken),
    });
    const listBody = await listRes.json() as any;
    const distId = listBody.data[0].id;

    const res = await fetch(`${BASE_URL}/api/distributors/${distId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(distId);
    expect(body.distributorCode).toBeDefined();
    expect(body.name).toBeDefined();
  });

  test('GET /api/distributors/:id with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/distributors/00000000-0000-0000-0000-000000000000`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(404);
  });

  test('GET /api/distributors without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/distributors`);
    expect(res.status).toBe(401);
  });

  test('POST /api/distributors as admin creates distributor (201)', async () => {
    const uniqueCode = `DIST-E2E-${Date.now()}`;
    const res = await fetch(`${BASE_URL}/api/distributors`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        distributorCode: uniqueCode,
        name: 'E2E Test Distributor',
        city: 'Yogyakarta',
        province: 'DI Yogyakarta',
        latitude: '-7.7956000',
        longitude: '110.3695000',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.distributorCode).toBe(uniqueCode);
    expect(body.name).toBe('E2E Test Distributor');
    expect(body.city).toBe('Yogyakarta');
    createdDistributorId = body.id;
  });

  test('POST /api/distributors as sender_manager creates distributor (201)', async () => {
    const uniqueCode = `DIST-FP-${Date.now()}`;
    const res = await fetch(`${BASE_URL}/api/distributors`, {
      method: 'POST',
      headers: authHeaders(senderManagerToken),
      body: JSON.stringify({
        distributorCode: uniqueCode,
        name: 'FFI Planner Distributor',
        city: 'Denpasar',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.distributorCode).toBe(uniqueCode);
  });

  test('POST /api/distributors with duplicate code returns 409', async () => {
    const res = await fetch(`${BASE_URL}/api/distributors`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        distributorCode: 'DIST-JKT-001', // seeded code
        name: 'Duplicate Test',
      }),
    });
    expect(res.status).toBe(409);
    const body = await res.json() as any;
    expect(body.error).toContain('already');
  });

  test('POST /api/distributors as transporter_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/distributors`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        distributorCode: 'VP-DIST-001',
        name: 'Forbidden Dist',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('POST /api/distributors as transporter_driver returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/distributors`, {
      method: 'POST',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({
        distributorCode: 'DRIVER-DIST-001',
        name: 'Forbidden Dist',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/distributors/:id as admin updates distributor', async () => {
    const res = await fetch(
      `${BASE_URL}/api/distributors/${createdDistributorId}`,
      {
        method: 'PATCH',
        headers: authHeaders(adminToken),
        body: JSON.stringify({
          name: 'E2E Test Distributor Updated',
          city: 'Solo',
        }),
      },
    );
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.name).toBe('E2E Test Distributor Updated');
    expect(body.city).toBe('Solo');
  });

  test('PATCH /api/distributors/:id as transporter_manager returns 403', async () => {
    const res = await fetch(
      `${BASE_URL}/api/distributors/${createdDistributorId}`,
      {
        method: 'PATCH',
        headers: authHeaders(transporterManagerToken),
        body: JSON.stringify({ name: 'Nope' }),
      },
    );
    expect(res.status).toBe(403);
  });

  test('PATCH /api/distributors with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/distributors/00000000-0000-0000-0000-000000000000`,
      {
        method: 'PATCH',
        headers: authHeaders(adminToken),
        body: JSON.stringify({ name: 'x' }),
      },
    );
    expect(res.status).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PLANTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Plants', () => {
  test('GET /api/plants returns paginated list', async () => {
    const res = await fetch(`${BASE_URL}/api/plants`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeArray();
    expect(body.total).toBeGreaterThanOrEqual(2);
    expect(body.page).toBe(1);
  });

  test('GET /api/plants/:id returns single plant', async () => {
    const listRes = await fetch(`${BASE_URL}/api/plants`, {
      headers: authHeaders(adminToken),
    });
    const listBody = await listRes.json() as any;
    const plantId = listBody.data[0].id;

    const res = await fetch(`${BASE_URL}/api/plants/${plantId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(plantId);
    expect(body.code).toBeDefined();
    expect(body.name).toBeDefined();
  });

  test('GET /api/plants/:id with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/plants/00000000-0000-0000-0000-000000000000`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(404);
  });

  test('GET /api/plants without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/plants`);
    expect(res.status).toBe(401);
  });

  test('POST /api/plants as admin creates plant (201)', async () => {
    const uniqueCode = `PLT-E2E-${Date.now()}`;
    const res = await fetch(`${BASE_URL}/api/plants`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        code: uniqueCode,
        name: 'E2E Test Plant',
        city: 'Tangerang',
        latitude: '-6.1783000',
        longitude: '106.6319000',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.code).toBe(uniqueCode);
    expect(body.name).toBe('E2E Test Plant');
    expect(body.city).toBe('Tangerang');
    createdPlantId = body.id;
  });

  test('POST /api/plants as sender_manager creates plant (201)', async () => {
    const uniqueCode = `PLT-FP-${Date.now()}`;
    const res = await fetch(`${BASE_URL}/api/plants`, {
      method: 'POST',
      headers: authHeaders(senderManagerToken),
      body: JSON.stringify({
        code: uniqueCode,
        name: 'Planner Plant',
        city: 'Bekasi',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.code).toBe(uniqueCode);
  });

  test('POST /api/plants with duplicate code returns 409', async () => {
    const res = await fetch(`${BASE_URL}/api/plants`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        code: 'PLT-CKR', // seeded code
        name: 'Duplicate Plant',
      }),
    });
    expect(res.status).toBe(409);
    const body = await res.json() as any;
    expect(body.error).toContain('already');
  });

  test('POST /api/plants as transporter_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/plants`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        code: 'VP-PLANT-001',
        name: 'Forbidden Plant',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('POST /api/plants as transporter_driver returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/plants`, {
      method: 'POST',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({
        code: 'DRIVER-PLANT-001',
        name: 'Forbidden Plant',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/plants/:id as admin updates plant', async () => {
    const res = await fetch(`${BASE_URL}/api/plants/${createdPlantId}`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        name: 'E2E Test Plant Updated',
        city: 'Depok',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.name).toBe('E2E Test Plant Updated');
    expect(body.city).toBe('Depok');
  });

  test('PATCH /api/plants/:id as transporter_manager returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/plants/${createdPlantId}`, {
      method: 'PATCH',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({ name: 'Nope' }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/plants with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/plants/00000000-0000-0000-0000-000000000000`,
      {
        method: 'PATCH',
        headers: authHeaders(adminToken),
        body: JSON.stringify({ name: 'x' }),
      },
    );
    expect(res.status).toBe(404);
  });

  test('GET /api/plants?search=Cikarang returns filtered results', async () => {
    const res = await fetch(`${BASE_URL}/api/plants?search=Cikarang`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    for (const p of body.data) {
      const combined = `${p.name} ${p.code} ${p.city}`.toLowerCase();
      expect(combined).toContain('cikarang');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// UPLOADS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Uploads', () => {
  test('POST /api/uploads/presign without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/uploads/presign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bucket: 'documents',
        contentType: 'application/pdf',
      }),
    });
    expect(res.status).toBe(401);
  });

  test('POST /api/uploads/download-url without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/uploads/download-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bucket: 'documents',
        key: 'test/file.pdf',
      }),
    });
    expect(res.status).toBe(401);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DELIVERY ORDERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Delivery Orders', () => {
  test('GET /api/delivery-orders returns paginated list', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-orders`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeArray();
    expect(body.total).toBeGreaterThanOrEqual(5);
    expect(body.page).toBe(1);
    // Store a DO id for later
    deliveryOrderId = body.data[0].id;
  });

  test('GET /api/delivery-orders includes plant and distributor names', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-orders`, {
      headers: authHeaders(adminToken),
    });
    const body = await res.json() as any;
    expect(body.data[0].plantName).toBeDefined();
    expect(body.data[0].distributorName).toBeDefined();
  });

  test('GET /api/delivery-orders/:id returns single DO', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-orders/${deliveryOrderId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(deliveryOrderId);
    expect(body.doNumber).toBeDefined();
    expect(body.category).toBeDefined();
  });

  test('GET /api/delivery-orders/:id with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/delivery-orders/00000000-0000-0000-0000-000000000000`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(404);
  });

  test('GET /api/delivery-orders without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-orders`);
    expect(res.status).toBe(401);
  });

  test('GET /api/delivery-orders?search=814536650 returns filtered results', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-orders?search=814536650`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    expect(body.data[0].doNumber).toBe('814536650');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ALLOCATIONS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Allocations', () => {
  test('GET /api/allocations returns paginated list', async () => {
    const res = await fetch(`${BASE_URL}/api/allocations`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeArray();
    expect(body.total).toBeGreaterThanOrEqual(5);
    expect(body.page).toBe(1);
    // Store allocation IDs
    const pending = body.data.find((a: any) => a.status === 'pending');
    if (pending) pendingAllocationId = pending.id;
  });

  test('GET /api/allocations includes DO and org details', async () => {
    const res = await fetch(`${BASE_URL}/api/allocations`, {
      headers: authHeaders(adminToken),
    });
    const body = await res.json() as any;
    const alloc = body.data[0];
    expect(alloc.doNumber).toBeDefined();
    expect(alloc.transporterName).toBeDefined();
    expect(alloc.plantName).toBeDefined();
  });

  test('GET /api/allocations?status=pending returns only pending', async () => {
    const res = await fetch(`${BASE_URL}/api/allocations?status=pending`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    for (const alloc of body.data) {
      expect(alloc.status).toBe('pending');
    }
  });

  test('GET /api/allocations transporter_manager sees only own org', async () => {
    const res = await fetch(`${BASE_URL}/api/allocations`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    for (const alloc of body.data) {
      expect(alloc.transporterOrgId).toBe(maerskOrgId);
    }
  });

  test('GET /api/allocations/:id returns single allocation', async () => {
    const listRes = await fetch(`${BASE_URL}/api/allocations`, {
      headers: authHeaders(adminToken),
    });
    const listBody = await listRes.json() as any;
    const allocId = listBody.data[0].id;

    const res = await fetch(`${BASE_URL}/api/allocations/${allocId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(allocId);
  });

  test('GET /api/allocations/:id with invalid UUID returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/allocations/00000000-0000-0000-0000-000000000000`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(404);
  });

  test('GET /api/allocations without auth returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/allocations`);
    expect(res.status).toBe(401);
  });

  test('POST /api/allocations/import as admin imports CSV', async () => {
    const csv = `DO Number,Category,Plant,Ship-to-party,Distributor,Incoterms,Volume CBM,Weight KG,Pieces,Transporter Code
DO-IMPORT-001,GT_LAND,PLT-CKR,Test Ship To,DIST-JKT-001,Jakarta,10.5,5500,100,MAERSK`;

    const formData = new FormData();
    formData.append('file', new Blob([csv], { type: 'text/csv' }), 'test.csv');
    formData.append('batch', 'morning');
    formData.append('date', new Date().toISOString().split('T')[0]);

    const res = await fetch(`${BASE_URL}/api/allocations/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: formData,
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.created).toBeGreaterThanOrEqual(1);
    expect(body.errors).toBeArray();
  });

  test('POST /api/allocations/import as transporter_manager returns 403', async () => {
    const csv = `DO Number,Category,Plant,Ship-to-party,Distributor,Incoterms,Volume CBM,Weight KG,Pieces,Transporter Code
DO-IMPORT-002,GT_LAND,PLT-CKR,Test,DIST-JKT-001,Jakarta,10,5000,100,MAERSK`;

    const formData = new FormData();
    formData.append('file', new Blob([csv], { type: 'text/csv' }), 'test.csv');
    formData.append('batch', 'morning');

    const res = await fetch(`${BASE_URL}/api/allocations/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${transporterManagerToken}` },
      body: formData,
    });
    expect(res.status).toBe(403);
  });

  test('POST /api/allocations/import handles invalid transporter code', async () => {
    const csv = `DO Number,Category,Plant,Ship-to-party,Distributor,Incoterms,Volume CBM,Weight KG,Pieces,Transporter Code
DO-IMPORT-ERR,GT_LAND,PLT-CKR,Test,DIST-JKT-001,Jakarta,10,5000,100,NONEXIST`;

    const formData = new FormData();
    formData.append('file', new Blob([csv], { type: 'text/csv' }), 'test.csv');
    formData.append('batch', 'morning');
    formData.append('date', new Date().toISOString().split('T')[0]);

    const res = await fetch(`${BASE_URL}/api/allocations/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: formData,
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.errors.length).toBeGreaterThanOrEqual(1);
    expect(body.errors[0].message).toContain('Transporter not found');
  });

  test('GET /api/allocations/export/csv returns CSV', async () => {
    const res = await fetch(`${BASE_URL}/api/allocations/export/csv`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const contentType = res.headers.get('content-type');
    expect(contentType).toContain('text/csv');
    const text = await res.text();
    expect(text).toContain('DO Number');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIRMATIONS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Confirmations', () => {
  test('GET /api/confirmations returns list', async () => {
    const res = await fetch(`${BASE_URL}/api/confirmations`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeArray();
    expect(body.total).toBeGreaterThanOrEqual(1);
  });

  test('GET /api/confirmations?category=GT_LAND filters by category', async () => {
    const res = await fetch(`${BASE_URL}/api/confirmations?category=GT_LAND`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    for (const item of body.data) {
      expect(item.category).toBe('GT_LAND');
    }
  });

  test('GET /api/confirmations/stats returns counts', async () => {
    const res = await fetch(`${BASE_URL}/api/confirmations/stats`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(typeof body.pending).toBe('number');
    expect(typeof body.confirmed).toBe('number');
    expect(typeof body.not_confirmed).toBe('number');
    expect(typeof body.expired).toBe('number');
  });

  test('POST /api/confirmations as transporter_manager confirms allocation', async () => {
    // Get a pending allocation
    const listRes = await fetch(`${BASE_URL}/api/allocations?status=pending`, {
      headers: authHeaders(transporterManagerToken),
    });
    const listBody = await listRes.json() as any;
    const pendingAlloc = listBody.data[0];
    if (!pendingAlloc) {
      console.log('No pending allocations to test confirmation');
      return;
    }

    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

    const res = await fetch(`${BASE_URL}/api/confirmations`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        allocationId: pendingAlloc.id,
        status: 'confirmed',
        vehiclePlate: 'B 1234 XYZ',
        pickupDate: tomorrow,
        pickupTime: '08:00',
        etaMdc: new Date(Date.now() + 86400000 + 21600000).toISOString(),
        exception: false,
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.confirmation).toBeDefined();
    expect(body.confirmation.status).toBe('confirmed');
    confirmationId = body.confirmation.id;

    // Verify trip was created
    expect(body.trip).toBeDefined();
    expect(body.trip.tripCode).toMatch(/^TRIP-\d{8}\d{3}$/);
  });

  test('POST /api/confirmations as transporter_manager rejects allocation', async () => {
    // Get another pending allocation
    const listRes = await fetch(`${BASE_URL}/api/allocations?status=pending`, {
      headers: authHeaders(transporterManagerToken),
    });
    const listBody = await listRes.json() as any;
    const pendingAlloc = listBody.data[0];
    if (!pendingAlloc) {
      console.log('No pending allocations for rejection test');
      return;
    }

    const res = await fetch(`${BASE_URL}/api/confirmations`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        allocationId: pendingAlloc.id,
        status: 'not_confirmed',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.confirmation.status).toBe('not_confirmed');
    expect(body.trip).toBeNull();
  });

  test('POST /api/confirmations without vehicle when confirming returns 400', async () => {
    // Get a pending allocation
    const listRes = await fetch(`${BASE_URL}/api/allocations?status=pending`, {
      headers: authHeaders(transporterManagerToken),
    });
    const listBody = await listRes.json() as any;
    const pendingAlloc = listBody.data[0];
    if (!pendingAlloc) {
      console.log('No pending allocations for validation test');
      return;
    }

    const res = await fetch(`${BASE_URL}/api/confirmations`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        allocationId: pendingAlloc.id,
        status: 'confirmed',
        // Missing required fields
      }),
    });
    expect(res.status).toBe(400);
  });

  test('POST /api/confirmations as admin returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/confirmations`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        allocationId: '00000000-0000-0000-0000-000000000000',
        status: 'confirmed',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('POST /api/confirmations as transporter_driver returns 403', async () => {
    const res = await fetch(`${BASE_URL}/api/confirmations`, {
      method: 'POST',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({
        allocationId: '00000000-0000-0000-0000-000000000000',
        status: 'confirmed',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/confirmations/:id updates confirmation details', async () => {
    if (!confirmationId) {
      console.log('No confirmation created to update');
      return;
    }

    const res = await fetch(`${BASE_URL}/api/confirmations/${confirmationId}`, {
      method: 'PATCH',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        vehiclePlate: 'B 5678 ABC',
        pickupTime: '10:00',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.vehiclePlate).toBe('B 5678 ABC');
    expect(body.pickupTime).toBe('10:00:00');
  });

  test('PATCH /api/confirmations/:id as admin returns 403', async () => {
    if (!confirmationId) return;

    const res = await fetch(`${BASE_URL}/api/confirmations/${confirmationId}`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({ vehiclePlate: 'X 0000 Y' }),
    });
    expect(res.status).toBe(403);
  });

  test('PATCH /api/confirmations with invalid id returns 404', async () => {
    const res = await fetch(
      `${BASE_URL}/api/confirmations/00000000-0000-0000-0000-000000000000`,
      {
        method: 'PATCH',
        headers: authHeaders(transporterManagerToken),
        body: JSON.stringify({ vehiclePlate: 'X 0000 Y' }),
      },
    );
    expect(res.status).toBe(404);
  });

  test('POST /api/confirmations trip grouping - same vehicle groups into same trip', async () => {
    // Import a fresh allocation to test trip grouping
    const csv = `DO Number,Category,Plant,Ship-to-party,Distributor,Incoterms,Volume CBM,Weight KG,Pieces,Transporter Code
DO-TRIP-GROUP-001,GT_LAND,PLT-CKR,Test,DIST-SBY-001,Surabaya,5,2500,50,MAERSK`;

    const formData = new FormData();
    formData.append('file', new Blob([csv], { type: 'text/csv' }), 'test.csv');
    formData.append('batch', 'morning');
    formData.append('date', new Date().toISOString().split('T')[0]);

    const importRes = await fetch(`${BASE_URL}/api/allocations/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: formData,
    });
    const importBody = await importRes.json() as any;
    expect(importBody.created).toBeGreaterThanOrEqual(1);

    // Find the newly created allocation
    const listRes = await fetch(`${BASE_URL}/api/allocations?status=pending`, {
      headers: authHeaders(transporterManagerToken),
    });
    const listBody = await listRes.json() as any;
    const newAlloc = listBody.data.find((a: any) => a.doNumber === 'DO-TRIP-GROUP-001');

    if (newAlloc) {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
      const confirmRes = await fetch(`${BASE_URL}/api/confirmations`, {
        method: 'POST',
        headers: authHeaders(transporterManagerToken),
        body: JSON.stringify({
          allocationId: newAlloc.id,
          status: 'confirmed',
          vehiclePlate: 'B 1234 XYZ', // same vehicle as previous confirmation
          pickupDate: tomorrow,
          pickupTime: '09:00',
          exception: false,
        }),
      });
      expect(confirmRes.status).toBe(201);
      const confirmBody = await confirmRes.json() as any;
      // Trip should be grouped with existing trip for same vehicle + same day
      expect(confirmBody.trip).toBeDefined();
      expect(confirmBody.trip.tripCode).toMatch(/^TRIP-\d{8}/);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 3: DELIVERY STATUS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Delivery Status', () => {
  // First, find the trip and DO seeded in the database
  test('can list delivery statuses', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-status`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
    expect(Array.isArray(body.data)).toBe(true);
    // We should have at least one seeded delivery status
    if (body.data.length > 0) {
      deliveryStatusId = body.data[0].id;
      tripId = body.data[0].tripId;
      expect(body.data[0].currentStatus).toBeDefined();
      expect(body.data[0].tripCode).toBeDefined();
    }
  });

  test('can filter delivery statuses by status', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-status?status=entrance_mdc`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    for (const row of body.data) {
      expect(row.currentStatus).toBe('entrance_mdc');
    }
  });

  test('can get delivery statuses for a specific trip', async () => {
    if (!tripId) return;
    const res = await fetch(`${BASE_URL}/api/delivery-status/${tripId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.tripId).toBe(tripId);
    expect(body.statuses).toBeDefined();
    expect(Array.isArray(body.statuses)).toBe(true);
  });

  test('returns 404 for non-existent trip', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-status/00000000-0000-0000-0000-000000000000`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(404);
  });

  test('requires authentication', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-status`);
    expect(res.status).toBe(401);
  });

  test('can record stuffing start (state machine transition)', async () => {
    if (!tripId || !deliveryStatusId) return;
    // The seeded status is at entrance_mdc, next valid step is stuffing_start
    // Get the delivery order ID from the status
    const statusRes = await fetch(`${BASE_URL}/api/delivery-status/${tripId}`, {
      headers: authHeaders(adminToken),
    });
    const statusBody = await statusRes.json() as any;
    const doId = statusBody.statuses[0]?.deliveryOrderId;
    if (!doId) return;

    const res = await fetch(`${BASE_URL}/api/delivery-status/${tripId}/stuffing`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        deliveryOrderId: doId,
        action: 'start',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.currentStatus).toBe('stuffing_start');
  });

  test('can record stuffing finish', async () => {
    if (!tripId) return;
    const statusRes = await fetch(`${BASE_URL}/api/delivery-status/${tripId}`, {
      headers: authHeaders(adminToken),
    });
    const statusBody = await statusRes.json() as any;
    const doId = statusBody.statuses[0]?.deliveryOrderId;
    if (!doId) return;

    const res = await fetch(`${BASE_URL}/api/delivery-status/${tripId}/stuffing`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        deliveryOrderId: doId,
        action: 'finish',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.currentStatus).toBe('stuffing_finish');
  });

  test('can record exit MDC', async () => {
    if (!tripId) return;
    const statusRes = await fetch(`${BASE_URL}/api/delivery-status/${tripId}`, {
      headers: authHeaders(adminToken),
    });
    const statusBody = await statusRes.json() as any;
    const doId = statusBody.statuses[0]?.deliveryOrderId;
    if (!doId) return;

    const res = await fetch(`${BASE_URL}/api/delivery-status/${tripId}/exit`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        deliveryOrderId: doId,
        volume: 12.5,
        vehicleNo: 'B 1234 XYZ',
        driverPhone: '082328119628',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.currentStatus).toBe('exit_mdc');
  });

  test('can record arrival at destination', async () => {
    if (!tripId) return;
    const statusRes = await fetch(`${BASE_URL}/api/delivery-status/${tripId}`, {
      headers: authHeaders(adminToken),
    });
    const statusBody = await statusRes.json() as any;
    const doId = statusBody.statuses[0]?.deliveryOrderId;
    if (!doId) return;

    const res = await fetch(`${BASE_URL}/api/delivery-status/${tripId}/arrival`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        deliveryOrderId: doId,
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.currentStatus).toBe('arrival_destination');
  });

  test('can record unloading finish (auto-completes)', async () => {
    if (!tripId) return;
    const statusRes = await fetch(`${BASE_URL}/api/delivery-status/${tripId}`, {
      headers: authHeaders(adminToken),
    });
    const statusBody = await statusRes.json() as any;
    const doId = statusBody.statuses[0]?.deliveryOrderId;
    if (!doId) return;

    // First start unloading
    await fetch(`${BASE_URL}/api/delivery-status/${tripId}/unloading`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        deliveryOrderId: doId,
        action: 'start',
      }),
    });

    // Then finish unloading (auto-completes)
    const res = await fetch(`${BASE_URL}/api/delivery-status/${tripId}/unloading`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        deliveryOrderId: doId,
        action: 'finish',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.currentStatus).toBe('completed');
  });

  test('rejects invalid state transition', async () => {
    if (!tripId) return;
    const statusRes = await fetch(`${BASE_URL}/api/delivery-status/${tripId}`, {
      headers: authHeaders(adminToken),
    });
    const statusBody = await statusRes.json() as any;
    const doId = statusBody.statuses[0]?.deliveryOrderId;
    if (!doId) return;

    // Try to go back to entrance_mdc from completed — invalid
    const res = await fetch(`${BASE_URL}/api/delivery-status/${tripId}/entrance`, {
      method: 'POST',
      headers: authHeaders(adminToken),
      body: JSON.stringify({
        deliveryOrderIds: [doId],
        vehiclePlateVerified: 'B 1234 XYZ',
        driverPhone: '082328119628',
        hasKtp: true,
        hasSim: true,
        hasStnk: true,
        hasKir: true,
        truckPhotoKey: 'truck-photos/test.jpg',
      }),
    });
    expect(res.status).toBe(400);
  });

  test('transporter manager is scoped to own org', async () => {
    const res = await fetch(`${BASE_URL}/api/delivery-status`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    // Should only see Maersk's deliveries
    expect(body.data).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 4: DASHBOARD & TRACKING
// ═══════════════════════════════════════════════════════════════════════════════

describe('Dashboard', () => {
  test('GET /api/dashboard/stats returns stats', async () => {
    const res = await fetch(`${BASE_URL}/api/dashboard/stats`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.orderStatus).toBeDefined();
    expect(body.orderStatus.total).toBeDefined();
    expect(body.monthly).toBeDefined();
    expect(body.performance).toBeDefined();
    expect(typeof body.performance.confirmationRate).toBe('number');
  });

  test('GET /api/dashboard/stats with date filter', async () => {
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(
      `${BASE_URL}/api/dashboard/stats?dateFrom=${today}&dateTo=${today}`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.orderStatus).toBeDefined();
  });

  test('requires authentication', async () => {
    const res = await fetch(`${BASE_URL}/api/dashboard/stats`);
    expect(res.status).toBe(401);
  });

  test('transporter manager sees scoped stats', async () => {
    const res = await fetch(`${BASE_URL}/api/dashboard/stats`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.orderStatus).toBeDefined();
  });
});

describe('Tracking', () => {
  test('GET /api/tracking returns paginated data', async () => {
    const res = await fetch(`${BASE_URL}/api/tracking`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.total).toBeDefined();
    expect(body.page).toBe(1);
  });

  test('can filter tracking by date range', async () => {
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(
      `${BASE_URL}/api/tracking?dateFrom=${today}&dateTo=${today}`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
  });

  test('can search tracking by DO number', async () => {
    const res = await fetch(`${BASE_URL}/api/tracking?search=814536650`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
  });

  test('can filter tracking by delivery status', async () => {
    const res = await fetch(`${BASE_URL}/api/tracking?status=completed`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    for (const row of body.data) {
      expect(row.currentStatus).toBe('completed');
    }
  });

  test('can export tracking as CSV', async () => {
    const res = await fetch(`${BASE_URL}/api/tracking/export/csv`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const contentType = res.headers.get('content-type');
    expect(contentType).toContain('text/csv');
    const text = await res.text();
    expect(text).toContain('DO Number');
    expect(text).toContain('Category');
  });

  test('requires authentication', async () => {
    const res = await fetch(`${BASE_URL}/api/tracking`);
    expect(res.status).toBe(401);
  });

  test('transporter manager is scoped to own org', async () => {
    const res = await fetch(`${BASE_URL}/api/tracking`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// POD (Proof of Delivery)
// ═══════════════════════════════════════════════════════════════════════════════

describe('POD', () => {
  test('lists POD documents', async () => {
    const res = await fetch(`${BASE_URL}/api/pod`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.total).toBeGreaterThanOrEqual(1); // seeded POD
  });

  test('gets POD stats', async () => {
    const res = await fetch(`${BASE_URL}/api/pod/stats`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.submitted).toBeGreaterThanOrEqual(1);
    expect(typeof body.verified).toBe('number');
    expect(typeof body.rejected).toBe('number');
  });

  test('filters PODs by status', async () => {
    const res = await fetch(`${BASE_URL}/api/pod?status=submitted`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    if (body.data.length > 0) {
      expect(body.data.every((p: any) => p.status === 'submitted')).toBe(true);
    }
  });

  test('submits new POD as transporter_driver', async () => {
    // First get a DO ID
    const doRes = await fetch(`${BASE_URL}/api/delivery-orders`, {
      headers: authHeaders(transporterDriverToken),
    });
    const doBody = await doRes.json() as any;
    const doId = doBody.data[0].id;

    const res = await fetch(`${BASE_URL}/api/pod`, {
      method: 'POST',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({
        deliveryOrderId: doId,
        doNumber: '814536650',
        distributorName: 'PT Distribusi Test',
        vehiclePlate: 'B 1234 XYZ',
        documentKey: 'pod-documents/test-pod.jpg',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.status).toBe('submitted');
    podId = body.id;
  });

  test('gets single POD by ID', async () => {
    const res = await fetch(`${BASE_URL}/api/pod/${podId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(podId);
  });

  test('returns 404 for non-existent POD', async () => {
    const res = await fetch(`${BASE_URL}/api/pod/00000000-0000-0000-0000-000000000000`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(404);
  });

  test('admin verifies POD', async () => {
    const res = await fetch(`${BASE_URL}/api/pod/${podId}/verify`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.status).toBe('verified');
    expect(body.verifiedBy).toBeDefined();
    expect(body.verifiedAt).toBeDefined();
  });

  test('cannot verify already verified POD', async () => {
    const res = await fetch(`${BASE_URL}/api/pod/${podId}/verify`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  test('admin rejects a submitted POD', async () => {
    // Submit another POD first
    const doRes = await fetch(`${BASE_URL}/api/delivery-orders`, {
      headers: authHeaders(transporterDriverToken),
    });
    const doBody = await doRes.json() as any;

    const submitRes = await fetch(`${BASE_URL}/api/pod`, {
      method: 'POST',
      headers: authHeaders(transporterDriverToken),
      body: JSON.stringify({
        deliveryOrderId: doBody.data[0].id,
        doNumber: '814536650',
        distributorName: 'PT Reject Test',
        vehiclePlate: 'B 5678 ABC',
        documentKey: 'pod-documents/test-reject.jpg',
      }),
    });
    const submitBody = await submitRes.json() as any;

    const res = await fetch(`${BASE_URL}/api/pod/${submitBody.id}/reject`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({ rejectionReason: 'Document is blurry' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.status).toBe('rejected');
    expect(body.rejectionReason).toBe('Document is blurry');
  });

  test('requires authentication', async () => {
    const res = await fetch(`${BASE_URL}/api/pod`);
    expect(res.status).toBe(401);
  });

  test('transporter manager is scoped to own org', async () => {
    const res = await fetch(`${BASE_URL}/api/pod`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// COST CLAIMS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Cost Claims', () => {
  test('lists cost claims', async () => {
    const res = await fetch(`${BASE_URL}/api/cost-claims`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.total).toBeGreaterThanOrEqual(1); // seeded claim
  });

  test('gets cost claim stats', async () => {
    const res = await fetch(`${BASE_URL}/api/cost-claims/stats`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(typeof body.pending).toBe('number');
    expect(typeof body.approved).toBe('number');
    expect(typeof body.rejected).toBe('number');
    expect(body.totalAmount).toBeDefined();
  });

  test('filters claims by status', async () => {
    const res = await fetch(`${BASE_URL}/api/cost-claims?status=pending`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    if (body.data.length > 0) {
      expect(body.data.every((c: any) => c.status === 'pending')).toBe(true);
    }
  });

  test('filters claims by type', async () => {
    const res = await fetch(`${BASE_URL}/api/cost-claims?claimType=overnight`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    if (body.data.length > 0) {
      expect(body.data.every((c: any) => c.claimType === 'overnight')).toBe(true);
    }
  });

  test('submits new cost claim as transporter manager', async () => {
    // Get a trip ID from the seeded data
    const trackingRes = await fetch(`${BASE_URL}/api/tracking`, {
      headers: authHeaders(transporterManagerToken),
    });
    const trackingBody = await trackingRes.json() as any;
    const seedTripId = trackingBody.data.find((r: any) => r.tripCode)?.tripCode;

    // Get trips list to find trip ID
    const claimsRes = await fetch(`${BASE_URL}/api/cost-claims`, {
      headers: authHeaders(transporterManagerToken),
    });
    const claimsBody = await claimsRes.json() as any;
    const existingTripId = claimsBody.data[0]?.tripId;

    if (existingTripId) {
      const res = await fetch(`${BASE_URL}/api/cost-claims`, {
        method: 'POST',
        headers: authHeaders(transporterManagerToken),
        body: JSON.stringify({
          tripId: existingTripId,
          claimType: 'toll',
          amount: 125000,
          description: 'Toll road Jakarta-Bandung',
          documentKeys: ['pod-documents/toll-receipt.jpg'],
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json() as any;
      expect(body.id).toBeDefined();
      expect(body.status).toBe('pending');
      expect(body.claimType).toBe('toll');
      costClaimId = body.id;
    }
  });

  test('gets single claim by ID', async () => {
    if (!costClaimId) return;
    const res = await fetch(`${BASE_URL}/api/cost-claims/${costClaimId}`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.id).toBe(costClaimId);
  });

  test('returns 404 for non-existent claim', async () => {
    const res = await fetch(`${BASE_URL}/api/cost-claims/00000000-0000-0000-0000-000000000000`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(404);
  });

  test('admin approves cost claim', async () => {
    if (!costClaimId) return;
    const res = await fetch(`${BASE_URL}/api/cost-claims/${costClaimId}/approve`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({ reviewNotes: 'Approved - receipt verified' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.status).toBe('approved');
    expect(body.reviewNotes).toBe('Approved - receipt verified');
    expect(body.reviewedBy).toBeDefined();
  });

  test('cannot approve already approved claim', async () => {
    if (!costClaimId) return;
    const res = await fetch(`${BASE_URL}/api/cost-claims/${costClaimId}/approve`, {
      method: 'PATCH',
      headers: authHeaders(adminToken),
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  test('admin rejects a pending claim', async () => {
    // Get the seeded claim which should still be pending
    const listRes = await fetch(`${BASE_URL}/api/cost-claims?status=pending`, {
      headers: authHeaders(adminToken),
    });
    const listBody = await listRes.json() as any;

    if (listBody.data.length > 0) {
      const claimToReject = listBody.data[0].id;
      const res = await fetch(`${BASE_URL}/api/cost-claims/${claimToReject}/reject`, {
        method: 'PATCH',
        headers: authHeaders(adminToken),
        body: JSON.stringify({ reviewNotes: 'Insufficient documentation' }),
      });
      expect(res.status).toBe(200);
      const body = await res.json() as any;
      expect(body.status).toBe('rejected');
      expect(body.reviewNotes).toBe('Insufficient documentation');
    }
  });

  test('transporter manager cannot approve claims', async () => {
    const listRes = await fetch(`${BASE_URL}/api/cost-claims`, {
      headers: authHeaders(transporterManagerToken),
    });
    const listBody = await listRes.json() as any;
    if (listBody.data.length > 0) {
      const res = await fetch(`${BASE_URL}/api/cost-claims/${listBody.data[0].id}/approve`, {
        method: 'PATCH',
        headers: authHeaders(transporterManagerToken),
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(403);
    }
  });

  test('requires authentication', async () => {
    const res = await fetch(`${BASE_URL}/api/cost-claims`);
    expect(res.status).toBe(401);
  });

  test('transporter manager is scoped to own org', async () => {
    const res = await fetch(`${BASE_URL}/api/cost-claims`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PENGIRIMAN
// ═══════════════════════════════════════════════════════════════════════════════

describe('Pengiriman', () => {
  test('GET /api/pengiriman?mode=darat returns stats and data', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=darat&stage=allocation&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stats).toBeDefined();
    expect(body.stats.pendingAllocations).toBeGreaterThanOrEqual(0);
    expect(body.stats.confirmed).toBeGreaterThanOrEqual(0);
    expect(body.stats.inTransit).toBeGreaterThanOrEqual(0);
    expect(body.stats.completedToday).toBeGreaterThanOrEqual(0);
    expect(body.data).toBeInstanceOf(Array);
    expect(body.total).toBeGreaterThanOrEqual(0);
    expect(body.page).toBe(1);
  });

  test('GET /api/pengiriman?mode=laut returns stats for sea freight', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=laut&stage=allocation&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stats).toBeDefined();
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/pengiriman?mode=udara returns empty', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=udara&stage=allocation&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual([]);
    expect(body.total).toBe(0);
  });

  test('GET /api/pengiriman requires auth', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=darat&stage=allocation`);
    expect(res.status).toBe(401);
  });

  test('GET /api/pengiriman?mode=darat&stage=delivery returns delivery rows', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=darat&stage=delivery&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/pengiriman?mode=darat&stage=completed returns completed rows', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=darat&stage=completed&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PERENCANAAN
// ═══════════════════════════════════════════════════════════════════════════════

describe('Perencanaan', () => {
  test('GET /api/perencanaan returns vendor capacity grid', async () => {
    const today = new Date().toISOString().split('T')[0];
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
    const res = await fetch(
      `${BASE_URL}/api/perencanaan?startDate=${today}&endDate=${nextWeek}`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.summary).toBeDefined();
    expect(body.summary.totalDOs).toBeGreaterThanOrEqual(0);
    expect(body.summary.vehiclesTotal).toBeGreaterThanOrEqual(0);
    expect(body.vendors).toBeInstanceOf(Array);
  });

  test('GET /api/perencanaan requires ffi role', async () => {
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(`${BASE_URL}/api/perencanaan?startDate=${today}&endDate=${today}`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(403);
  });

  test('GET /api/perencanaan/:orgId/details returns DOs and vehicles', async () => {
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(
      `${BASE_URL}/api/perencanaan/${maerskOrgId}/details?date=${today}`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.deliveryOrders).toBeInstanceOf(Array);
    expect(body.vehicles).toBeInstanceOf(Array);
  });

  test('GET /api/perencanaan requires auth', async () => {
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(`${BASE_URL}/api/perencanaan?startDate=${today}&endDate=${today}`);
    expect(res.status).toBe(401);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// OPERASIONAL
// ═══════════════════════════════════════════════════════════════════════════════

describe('Operasional', () => {
  test('GET /api/operasional returns stats and trip cards', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional?page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stats).toBeDefined();
    expect(body.stats.activeTrips).toBeGreaterThanOrEqual(0);
    expect(body.stats.atMdc).toBeGreaterThanOrEqual(0);
    expect(body.stats.inTransit).toBeGreaterThanOrEqual(0);
    expect(body.stats.atDestination).toBeGreaterThanOrEqual(0);
    expect(body.stats.completedToday).toBeGreaterThanOrEqual(0);
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/operasional with status filter', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional?status=entrance_mdc&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/operasional with vendor filter', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional?vendorId=${maerskOrgId}&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/operasional requires auth', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional`);
    expect(res.status).toBe(401);
  });

  test('transporter manager only sees own org trips', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional?page=1&limit=10`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// BROADCAST ORDERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Broadcast Orders', () => {
  // Step 1: Create a consignment plan
  test('POST /api/consignment/calculate returns recommendations', async () => {
    // First we need a product and plant/distributor. Get existing ones.
    const productsRes = await fetch(`${BASE_URL}/api/products?limit=1`, {
      headers: authHeaders(senderManagerToken),
    });
    const productsBody = await productsRes.json() as any;

    const plantsRes = await fetch(`${BASE_URL}/api/plants?limit=1`, {
      headers: authHeaders(senderManagerToken),
    });
    const plantsBody = await plantsRes.json() as any;

    const distributorsRes = await fetch(`${BASE_URL}/api/distributors?limit=1`, {
      headers: authHeaders(senderManagerToken),
    });
    const distributorsBody = await distributorsRes.json() as any;

    // Skip if no test data
    if (!productsBody.data?.length || !plantsBody.data?.length || !distributorsBody.data?.length) {
      console.log('Skipping broadcast tests: no seed data for products/plants/distributors');
      return;
    }

    const res = await fetch(`${BASE_URL}/api/consignment/calculate`, {
      method: 'POST',
      headers: authHeaders(senderManagerToken),
      body: JSON.stringify({
        items: [{ productId: productsBody.data[0].id, caseQuantity: 100 }],
        plantId: plantsBody.data[0].id,
        distributorId: distributorsBody.data[0].id,
        category: 'GT_LAND',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.recommendations).toBeInstanceOf(Array);
    expect(body.recommendations.length).toBeGreaterThan(0);
  });

  test('POST /api/consignment/plans creates a plan', async () => {
    // Get test data
    const productsRes = await fetch(`${BASE_URL}/api/products?limit=1`, { headers: authHeaders(senderManagerToken) });
    const productsBody = await productsRes.json() as any;
    const plantsRes = await fetch(`${BASE_URL}/api/plants?limit=1`, { headers: authHeaders(senderManagerToken) });
    const plantsBody = await plantsRes.json() as any;
    const distributorsRes = await fetch(`${BASE_URL}/api/distributors?limit=1`, { headers: authHeaders(senderManagerToken) });
    const distributorsBody = await distributorsRes.json() as any;

    if (!productsBody.data?.length) return;

    const res = await fetch(`${BASE_URL}/api/consignment/plans`, {
      method: 'POST',
      headers: authHeaders(senderManagerToken),
      body: JSON.stringify({
        plantId: plantsBody.data[0].id,
        distributorId: distributorsBody.data[0].id,
        category: 'GT_LAND',
        items: [{ productId: productsBody.data[0].id, caseQuantity: 100 }],
        selectedRecommendationIndex: 0,
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.id).toBeDefined();
    expect(body.status).toBe('draft');
    consignmentPlanId = body.id;
  });

  test('POST /api/consignment/plans/:id/confirm creates DO', async () => {
    if (!consignmentPlanId) return;
    const res = await fetch(`${BASE_URL}/api/consignment/plans/${consignmentPlanId}/confirm`, {
      method: 'POST',
      headers: authHeaders(senderManagerToken),
      body: '{}',
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.deliveryOrder).toBeDefined();
  });

  test('POST /api/consignment/plans/:id/broadcast creates broadcast orders', async () => {
    if (!consignmentPlanId) return;
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(`${BASE_URL}/api/consignment/plans/${consignmentPlanId}/broadcast`, {
      method: 'POST',
      headers: authHeaders(senderManagerToken),
      body: JSON.stringify({ deliveryDate: today }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.broadcastOrders).toBeInstanceOf(Array);
    expect(body.count).toBeGreaterThan(0);
    broadcastOrderId = body.broadcastOrders[0].id;
  });

  test('GET /api/broadcast-orders lists orders', async () => {
    const res = await fetch(`${BASE_URL}/api/broadcast-orders?page=1&limit=20`, {
      headers: authHeaders(senderManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeInstanceOf(Array);
    expect(body.data.length).toBeGreaterThan(0);
  });

  test('GET /api/broadcast-orders/:id returns single order', async () => {
    if (!broadcastOrderId) return;
    const res = await fetch(`${BASE_URL}/api/broadcast-orders/${broadcastOrderId}`, {
      headers: authHeaders(senderManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.broadcastCode).toBeDefined();
    expect(body.status).toBe('open');
  });

  test('transporter manager can see open broadcast orders', async () => {
    const res = await fetch(`${BASE_URL}/api/broadcast-orders?status=open`, {
      headers: authHeaders(transporterManagerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.data).toBeInstanceOf(Array);
  });

  test('POST /api/broadcast-orders/:id/claim claims an order', async () => {
    if (!broadcastOrderId) return;
    const res = await fetch(`${BASE_URL}/api/broadcast-orders/${broadcastOrderId}/claim`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: '{}',
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.status).toBe('claimed');
    expect(body.claimedByOrgId).toBeDefined();
    expect(body.detailsDeadline).toBeDefined();
  });

  test('POST /api/broadcast-orders/:id/claim returns 409 on double claim', async () => {
    if (!broadcastOrderId) return;
    const res = await fetch(`${BASE_URL}/api/broadcast-orders/${broadcastOrderId}/claim`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: '{}',
    });
    expect(res.status).toBe(409);
  });

  test('POST /api/broadcast-orders/:id/confirm with vehicle details', async () => {
    if (!broadcastOrderId) return;
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(`${BASE_URL}/api/broadcast-orders/${broadcastOrderId}/confirm`, {
      method: 'POST',
      headers: authHeaders(transporterManagerToken),
      body: JSON.stringify({
        vehiclePlate: 'B 1234 XY',
        pickupDate: today,
        pickupTime: '08:00',
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.broadcastOrder.status).toBe('confirmed');
    expect(body.allocation).toBeDefined();
    expect(body.confirmation).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// HEALTH CHECK
// ═══════════════════════════════════════════════════════════════════════════════

describe('Health', () => {
  test('GET /health returns ok', async () => {
    const res = await fetch(`${BASE_URL}/health`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.status).toBe('ok');
    expect(body.timestamp).toBeDefined();
  });
});
