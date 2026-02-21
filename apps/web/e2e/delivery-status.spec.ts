import { test, expect } from '@playwright/test';

async function loginAsDriver(page: any) {
  await page.goto('/login');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/login');
  await page.getByLabel('Email').fill('driver1@maersk.co.id');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL('**/dashboard', { timeout: 10000 });
}

async function navigateToDeliveryStatus(page: any) {
  await page.getByText('Pesanan').click();
  await page.getByRole('link', { name: 'Delivery Status' }).click();
}

test.describe('Delivery Status Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsDriver(page);
    await navigateToDeliveryStatus(page);
  });

  test('displays delivery status heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Delivery Status' })).toBeVisible();
  });

  test('shows category toggle buttons', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'GT LAND' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'GT SEA' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'MT' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'STO' })).toBeVisible();
  });

  test('shows trip cards or no data message', async ({ page }) => {
    // Wait for data to load
    await page.waitForTimeout(2000);
    const hasTripCards = await page.getByText(/TRIP-/).first().isVisible().catch(() => false);
    if (!hasTripCards) {
      await expect(page.getByText(/No delivery status/i)).toBeVisible();
    }
  });

  test('shows progress indicator on trip cards', async ({ page }) => {
    await page.waitForTimeout(2000);
    const hasTripCards = await page.getByText(/TRIP-/).first().isVisible().catch(() => false);
    if (hasTripCards) {
      // Progress steps should be visible
      await expect(page.getByText('Entrance MDC').first()).toBeVisible();
    }
  });
});
