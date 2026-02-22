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

test.describe('Cost Claims Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/cost-claims');
  });

  test('displays cost claims heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /Cost/i })).toBeVisible();
  });

  test('shows summary stat cards', async ({ page }) => {
    await expect(page.getByText('Pending')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Approved')).toBeVisible();
    await expect(page.getByText('Rejected')).toBeVisible();
  });

  test('has submit claim button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Submit Claim/ })).toBeVisible();
  });

  test('shows claim cards or empty state', async ({ page }) => {
    await page.waitForTimeout(2000);
    const hasCards = await page.getByText(/Trip:/i).first().isVisible().catch(() => false);
    if (!hasCards) {
      await expect(page.getByText(/No cost claims/i)).toBeVisible();
    }
  });
});
