import { defineConfig, devices } from '@playwright/test';

// 直接打開 templates/ 裡的檔案，和使用者解壓縮後的情況相同，所以不需要伺服器
export default defineConfig({
  testDir: 'tests/templates',
  outputDir: 'test-results/templates',
  fullyParallel: true,
  workers: 3,
  // 電腦忙碌時開瀏覽器會變慢，逾時放寬才不會誤判
  timeout: 60_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: { offline: true },
  projects: [
    { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    // 原因見 playwright.config.ts
    { name: 'webkit', use: devices['Desktop Safari'], workers: 1, retries: 2 },
  ],
});
