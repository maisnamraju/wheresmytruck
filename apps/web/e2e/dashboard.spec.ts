import { test, expect } from '@playwright/test';

test.describe('Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // Login as admin
    await page.goto('/login');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login');
    await page.getByLabel('Email').fill('admin@ffi.co.id');
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.waitForURL('**/dashboard', { timeout: 10000 });
  });

  test('displays dashboard heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  });

  test('shows 4 stat cards', async ({ page }) => {
    await expect(page.getByText('Total Vehicles')).toBeVisible();
    await expect(page.getByText('Active Deliveries')).toBeVisible();
    await expect(page.getByText('Destinations')).toBeVisible();
    await expect(page.getByText('Alerts')).toBeVisible();
  });

  test('shows placeholder message', async ({ page }) => {
    await expect(page.getByText('Dashboard - Coming in Phase 4')).toBeVisible();
  });

  test('shows sidebar navigation', async ({ page }) => {
    await expect(page.getByText("Where's My Truck")).toBeVisible();
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Master Data')).toBeVisible();
  });

  test('shows breadcrumbs', async ({ page }) => {
    await expect(page.getByText('Home')).toBeVisible();
  });
});
