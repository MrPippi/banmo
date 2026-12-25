import { defineConfig, devices } from '@playwright/test';

const PORT = 4399;
const baseURL = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    // Windows 上的 Playwright WebKit 連空白頁都會偶爾卡住，同時開越多越常發生，所以一次只開一個並允許重試
    { name: 'webkit', use: devices['Desktop Safari'], workers: 1, retries: 2, timeout: 10_000 },
  ],
  // 測試正式站的路由行為，所以使用 wrangler dev，不用 Astro 的開發伺服器
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npx wrangler dev --ip 127.0.0.1 --port ${PORT}`,
        url: baseURL,
        env: { CI: '1', WRANGLER_SEND_METRICS: 'false' },
      },
});
