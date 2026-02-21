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

test.describe('Dashboard Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test('displays dashboard heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });

  test('shows KPI cards', async ({ page }) => {
    await expect(page.getByText('Total Pesanan')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Batal')).toBeVisible();
    await expect(page.getByText('Belum Konfirmasi')).toBeVisible();
    await expect(page.getByText('Sudah Konfirmasi')).toBeVisible();
  });

  test('shows performance section', async ({ page }) => {
    await expect(page.getByText('Performa')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Total Konfirmasi')).toBeVisible();
  });

  test('shows tracking table', async ({ page }) => {
    await expect(page.getByText('Realtime Tracking Order')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('DO Number')).toBeVisible();
  });

  test('has date filter inputs', async ({ page }) => {
    const dateInputs = page.locator('input[type="date"]');
    await expect(dateInputs.first()).toBeVisible();
  });

  test('has search input', async ({ page }) => {
    await expect(page.getByPlaceholder('Search DO, plate, trip...')).toBeVisible();
  });

  test('has CSV export button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /CSV/ })).toBeVisible();
  });

  test('has status filter dropdown', async ({ page }) => {
    await expect(page.locator('select')).toBeVisible();
  });
});
