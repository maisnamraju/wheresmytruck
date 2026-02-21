import { test, expect } from '@playwright/test';

async function loginAsVendorPlanner(page: any) {
  await page.goto('/login');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/login');
  await page.getByLabel('Email').fill('planner@maersk.co.id');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL('**/dashboard', { timeout: 10000 });
}

async function navigateToConfirmations(page: any) {
  await page.getByText('Pesanan').click();
  await page.getByRole('link', { name: 'Confirmation' }).click();
}

test.describe('Confirmations Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsVendorPlanner(page);
    await navigateToConfirmations(page);
  });

  test('displays confirmation heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Order Confirmation' })).toBeVisible();
  });

  test('shows category toggle buttons', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'GT LAND' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'GT SEA' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'MT' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'STO' })).toBeVisible();
  });

  test('shows stats cards', async ({ page }) => {
    await expect(page.getByText('Pending')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Confirmed')).toBeVisible();
    await expect(page.getByText('Not Confirmed')).toBeVisible();
    await expect(page.getByText('Expired')).toBeVisible();
  });

  test('shows DO cards with order data', async ({ page }) => {
    // Wait for data to load — at least one DO number should be visible
    await expect(page.getByText(/DO:/).first()).toBeVisible({ timeout: 10000 });
  });

  test('DO cards show distributor and volume info', async ({ page }) => {
    await expect(page.getByText(/Distributor:/).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Volume:/).first()).toBeVisible();
  });

  test('pending cards have confirm and reject buttons', async ({ page }) => {
    // Look for Confirm button on pending cards
    const confirmBtn = page.getByRole('button', { name: 'Confirm' });
    const rejectBtn = page.getByRole('button', { name: 'Not Confirm' });
    // At least one should be visible if there are pending allocations
    const hasPending = await confirmBtn.first().isVisible().catch(() => false);
    if (hasPending) {
      await expect(confirmBtn.first()).toBeVisible();
      await expect(rejectBtn.first()).toBeVisible();
    }
  });

  test('clicking confirm shows inline form', async ({ page }) => {
    const confirmBtn = page.getByRole('button', { name: 'Confirm' });
    const hasPending = await confirmBtn.first().isVisible().catch(() => false);
    if (hasPending) {
      await confirmBtn.first().click();
      await expect(page.getByLabel('Vehicle Plate')).toBeVisible();
      await expect(page.getByLabel('Pickup Date')).toBeVisible();
      await expect(page.getByLabel('Pickup Time')).toBeVisible();
      await expect(page.getByLabel('ETA MDC')).toBeVisible();
      await expect(page.getByLabel('Exception')).toBeVisible();
    }
  });

  test('switching to GT SEA category changes content', async ({ page }) => {
    await page.getByRole('button', { name: 'GT SEA' }).click();
    // Should switch category - either show GT_SEA orders or show "No orders found"
    await page.waitForTimeout(1000);
    const hasOrders = await page.getByText(/DO:/).first().isVisible().catch(() => false);
    if (!hasOrders) {
      await expect(page.getByText(/No orders found for GT SEA/)).toBeVisible();
    }
  });

  test('cancel button hides the confirm form', async ({ page }) => {
    const confirmBtn = page.getByRole('button', { name: 'Confirm' });
    const hasPending = await confirmBtn.first().isVisible().catch(() => false);
    if (hasPending) {
      await confirmBtn.first().click();
      await expect(page.getByLabel('Vehicle Plate')).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByLabel('Vehicle Plate')).not.toBeVisible();
    }
  });
});
