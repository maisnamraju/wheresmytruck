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

test.describe('POD Page', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/pod');
  });

  test('displays POD heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Proof of Delivery' })).toBeVisible();
  });

  test('shows status tab buttons', async ({ page }) => {
    await expect(page.getByRole('button', { name: /All/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Submitted/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Verified/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Rejected/ })).toBeVisible();
  });

  test('has submit new POD button', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Submit New POD/ })).toBeVisible();
  });

  test('shows POD cards or empty state', async ({ page }) => {
    await page.waitForTimeout(2000);
    const hasCards = await page.getByText(/DO:/).first().isVisible().catch(() => false);
    if (!hasCards) {
      await expect(page.getByText(/No POD documents/i)).toBeVisible();
    }
  });
});
