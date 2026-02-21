import { defineConfig } from '@playwright/test';

const WEB_PORT = process.env.WEB_PORT || '5173';
const API_PORT = process.env.API_PORT || '3001';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
  webServer: [
    {
      command: 'cd ../.. && source .env && export API_PORT JWT_SECRET JWT_EXPIRES_IN JWT_REFRESH_EXPIRES_IN DATABASE_URL CORS_ORIGIN && bun run apps/api/src/index.ts',
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: true,
      timeout: 15000,
    },
    {
      command: `WEB_PORT=${WEB_PORT} bun run dev`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: true,
      timeout: 15000,
    },
  ],
});
