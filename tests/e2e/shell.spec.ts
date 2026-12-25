import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';

const SLUG = 'corner-diner';
const NAME = '街角小館';
const DETAIL = `/templates/${SLUG}/`;
const WIDTHS = [320, 390, 768, 1024, 1440, 1920];

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function unzipTo(dir: string, zipFile: string) {
  const files = Object.entries(unzipSync(await readFile(zipFile)));
  await Promise.all(
    files.map(async ([name, content]) => {
      const file = path.join(dir, name);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, content);
    }),
  );
}

test('首頁 → 詳情 → 切換寬度 → 下載 → 解壓縮 → 離線打開', async ({ page, browser }, testInfo) => {
  await page.goto('/');
  await page.getByRole('link', { name: new RegExp(NAME) }).first().click();
  await expect(page).toHaveURL(DETAIL);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();

  const frame = page.frameLocator('iframe');
  const innerWidth = () => page.locator('iframe').evaluate((element: HTMLIFrameElement) => element.contentWindow?.innerWidth);
  await expect(frame.getByRole('heading', { level: 1 })).toHaveText(NAME);
  await expect.poll(innerWidth).toBe(1280);
  await page.getByRole('button', { name: '手機' }).click();
  await expect(page.getByRole('button', { name: '手機' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '桌面' })).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(innerWidth).toBe(390);

  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: '下載 ZIP' }).first().click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(`banmo-${SLUG}.zip`);

  const dir = testInfo.outputPath('unzipped');
  await unzipTo(dir, await download.path());
  const offline = await browser.newContext({ offline: true });
  const local = await offline.newPage();
  await local.goto(pathToFileURL(path.join(dir, `banmo-${SLUG}`, 'index.html')).href);
  await expect(local.getByRole('heading', { level: 1 })).toHaveText(NAME);
  await expect(local.locator('.hero-photo')).toHaveJSProperty('naturalWidth', 1600);
  await expect(local.locator('.sign')).toHaveCSS('writing-mode', 'vertical-rl');
  await offline.close();
});

test('小螢幕預設手機預覽，並能開新分頁看完整預覽', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(DETAIL);
  await expect(page.getByRole('button', { name: '手機' })).toHaveAttribute('aria-pressed', 'true');

  const opening = context.waitForEvent('page');
  await page.getByRole('link', { name: '開新分頁看完整預覽' }).click();
  const preview = await opening;
  await expect(preview).toHaveURL(new RegExp(`/preview/${SLUG}/`));
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText(NAME);
});

test('預覽不能執行腳本', async ({ page }) => {
  await page.goto(DETAIL);
  const sandbox = await page.locator('iframe').getAttribute('sandbox');
  expect(sandbox?.split(' ').sort()).toEqual([
    'allow-popups',
    'allow-popups-to-escape-sandbox',
    'allow-same-origin',
  ]);
});

test('關閉 JavaScript 時仍能預覽和下載', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto(DETAIL);
  await expect(page.locator('iframe')).toBeVisible();
  await expect(page.getByRole('button', { name: '手機' })).toBeHidden();
  await expect(page.getByRole('link', { name: '下載 ZIP' }).first()).toBeVisible();
  await context.close();
});

test('詳情頁列出素材來源與授權', async ({ page }) => {
  await page.goto(DETAIL);
  const table = page.getByRole('table');
  await expect(table).toContainText('hero.jpg');
  await expect(table).toContainText('自製');
  await expect(table.getByRole('link', { name: 'CC0-1.0' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/publicdomain/zero/1.0/',
  );
  await expect(table.getByRole('link', { name: 'MIT' })).toBeVisible();
});

test('首頁的分類列跟著捲動，並標出目前的分類', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: '模板分類' });
  await nav.getByRole('link', { name: /住宿與旅遊/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: /住宿與旅遊/ })).toBeInViewport();
  await expect(nav).toBeInViewport();
  await expect(nav.locator('[aria-current]')).toHaveText(/住宿與旅遊/);
});

test('首頁每個分類在各種寬度都排滿，不留空格', async ({ page }) => {
  await page.goto('/');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    const gaps = await page.locator('[data-wall]').evaluateAll((walls) =>
      walls.map((wall) => {
        const last = wall.lastElementChild!.getBoundingClientRect();
        return Math.abs(wall.getBoundingClientRect().right - last.right);
      }),
    );
    expect(gaps.length).toBeGreaterThan(0);
    expect(Math.max(...gaps), `${width}px`).toBeLessThan(2);
  }
});

test('詳情頁可以回到分類，也能看同類模板', async ({ page }) => {
  await page.goto(DETAIL);
  const related = page.getByRole('region', { name: '同類模板' });
  await expect(related.getByRole('link', { name: NAME })).toHaveCount(0);
  await related.getByRole('heading', { level: 3 }).first().getByRole('link').click();
  await expect(page).not.toHaveURL(DETAIL);

  await page.goto(DETAIL);
  await page.getByRole('link', { name: /回到餐飲小吃/ }).first().click();
  await expect(page.getByRole('heading', { level: 3, name: /餐飲小吃/ })).toBeInViewport();
});

test('減少動態效果時，標語和卡片不做動畫', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const running = await page.evaluate(() => document.getAnimations().length);
  expect(running).toBe(0);
});

for (const url of ['/', DETAIL, '/no-such-page']) {
  test(`${url} 沒有無障礙問題`, async ({ page }) => {
    await page.goto(url);
    await page.waitForFunction(() => document.getAnimations().every(({ playState, timeline }) => playState === 'finished' || !(timeline instanceof DocumentTimeline)));
    const { violations } = await new AxeBuilder({ page }).exclude('iframe').analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`)).toEqual([]);
  });
}

for (const url of ['/', DETAIL, '/no-such-page']) {
  test(`${url} 在各種寬度都不會左右捲動`, async ({ page }) => {
    await page.goto(url);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => overflow(page), { message: `${width}px` }).toBe(0);
    }
  });
}
