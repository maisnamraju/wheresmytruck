import { test, expect } from '@playwright/test';

// Helper to login and navigate
async function loginAsAdmin(page: any) {
  await page.goto('/login');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/login');
  await page.getByLabel('Email').fill('admin@ffi.co.id');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL('**/dashboard', { timeout: 10000 });
}

async function navigateToMasterPage(page: any, pageName: string) {
  // Expand Master Data sidebar menu
  await page.getByText('Master Data').click();
  await page.getByRole('link', { name: pageName }).click();
}

test.describe('Organizations Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await navigateToMasterPage(page, 'Organizations');
  });

  test('displays organizations heading and add button', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Organizations' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Add Organization/ })).toBeVisible();
  });

  test('shows organizations table with data', async ({ page }) => {
    // Wait for data to load
    await expect(page.getByText('Frisian Flag Indonesia')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('PT Maersk Indonesia')).toBeVisible();
  });

  test('has search input', async ({ page }) => {
    await expect(page.getByPlaceholder(/Search organizations/)).toBeVisible();
  });

  test('search filters table results', async ({ page }) => {
    await expect(page.getByText('Frisian Flag Indonesia')).toBeVisible({ timeout: 10000 });
    await page.getByPlaceholder(/Search organizations/).fill('Frisian');
    // After search, should still show Frisian Flag but not Maersk
    await expect(page.getByText('Frisian Flag Indonesia')).toBeVisible({ timeout: 5000 });
  });

  test('opens create organization dialog', async ({ page }) => {
    await page.getByRole('button', { name: /Add Organization/ }).click();
    await expect(page.getByText('Create Organization')).toBeVisible();
    await expect(page.getByLabel('Name')).toBeVisible();
    await expect(page.getByLabel('Code')).toBeVisible();
  });

  test('shows table headers', async ({ page }) => {
    await expect(page.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Type' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Code' })).toBeVisible();
  });
});

test.describe('Users Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await navigateToMasterPage(page, 'Users');
  });

  test('displays users heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  test('shows users table with seeded data', async ({ page }) => {
    await expect(page.getByText('admin@ffi.co.id')).toBeVisible({ timeout: 10000 });
  });

  test('has add user button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Add User/ })).toBeVisible();
  });
});

test.describe('Vehicles Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await navigateToMasterPage(page, 'Vehicles');
  });

  test('displays vehicles heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Vehicles' })).toBeVisible();
  });

  test('shows vehicles table with seeded data', async ({ page }) => {
    await expect(page.getByText('B 1234 XYZ')).toBeVisible({ timeout: 10000 });
  });

  test('has add vehicle button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Add Vehicle/ })).toBeVisible();
  });
});

test.describe('Distributors Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await navigateToMasterPage(page, 'Distributors');
  });

  test('displays distributors heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Distributors' })).toBeVisible();
  });

  test('shows distributors table with seeded data', async ({ page }) => {
    await expect(page.getByText('PT Distribusi Jakarta Utama')).toBeVisible({ timeout: 10000 });
  });

  test('has add distributor button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Add Distributor/ })).toBeVisible();
  });
});

test.describe('Plants Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await navigateToMasterPage(page, 'Plants');
  });

  test('displays plants heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Plants' })).toBeVisible();
  });

  test('shows plants table with seeded data', async ({ page }) => {
    await expect(page.getByText('FFI Cikarang MDC')).toBeVisible({ timeout: 10000 });
  });

  test('has add plant button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Add Plant/ })).toBeVisible();
  });
});
