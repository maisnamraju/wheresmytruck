import { test, expect } from '@playwright/test';

async function loginAsAdmin(page: any) {
  await page.goto('/login');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/login');
  await page.getByLabel('Email').fill('admin@ffi.co.id');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL('**/dashboard', { timeout: 10000 });
}

async function navigateToAllocations(page: any) {
  await page.getByText('Pesanan').click();
  await page.getByRole('link', { name: 'Allocation' }).click();
}

test.describe('Allocations Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await navigateToAllocations(page);
  });

  test('displays allocation heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Allocation' })).toBeVisible();
  });

  test('shows allocation table with data', async ({ page }) => {
    await expect(page.getByText('814536650')).toBeVisible({ timeout: 10000 });
  });

  test('shows table headers', async ({ page }) => {
    await expect(page.getByRole('columnheader', { name: 'DO Number' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Plant' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Status' })).toBeVisible();
  });

  test('has date filter inputs', async ({ page }) => {
    await expect(page.getByText('Date:')).toBeVisible();
    const dateInputs = page.locator('input[type="date"]');
    await expect(dateInputs.first()).toBeVisible();
  });

  test('has status filter', async ({ page }) => {
    await expect(page.getByText('Status:')).toBeVisible();
  });

  test('has Import CSV button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Import CSV/ })).toBeVisible();
  });

  test('opens import CSV dialog', async ({ page }) => {
    await page.getByRole('button', { name: /Import CSV/ }).click();
    await expect(page.getByText('Import Allocations')).toBeVisible();
    await expect(page.getByText('CSV File')).toBeVisible();
    await expect(page.getByText('Batch')).toBeVisible();
    await expect(page.getByText('Allocation Date')).toBeVisible();
  });

  test('has CSV export button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /CSV OS/ })).toBeVisible();
  });

  test('shows status badges', async ({ page }) => {
    await expect(page.getByText('814536650')).toBeVisible({ timeout: 10000 });
    // At least one status badge should be visible
    const badges = page.locator('.bg-yellow-100, .bg-green-100, .bg-red-100, .bg-gray-100');
    await expect(badges.first()).toBeVisible();
  });
});
