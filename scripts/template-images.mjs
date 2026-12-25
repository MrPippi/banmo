// 產生模板的占位圖與縮圖：npm run images -- <slug> [--color #8fa59c]
// 已經存在的圖片不會被覆蓋；縮圖每次重新截取。需要電腦上有 Edge。
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { parse } from 'parse5';
import sharp from 'sharp';
import { COVER_FILE, COVER_MAX_BYTES, SITE_DIR } from './lib/constants.mjs';

const COVER_SIZE = { width: 1200, height: 750 };
const DEFAULT_COLOR = '#9aa7a0';
/** 同一款模板的占位圖用深淺不同的同色系，方便分辨。 */
const TINTS = ['', 'white 18%', 'black 12%', 'white 32%', 'black 22%'];

const flatten = (node) => [node, ...(node.childNodes ?? []).flatMap(flatten)];
const exists = (file) => access(file).then(() => true, () => false);

function findImages(html) {
  return flatten(parse(html))
    .filter((node) => node.tagName === 'img')
    .map((node) => Object.fromEntries(node.attrs.map(({ name, value }) => [name, value])))
    .filter(({ src }) => src?.endsWith('.jpg'))
    .map(({ src, alt, width, height }) => ({ src, alt, width: Number(width), height: Number(height) }));
}

async function drawPlaceholder(page, { alt, width, height }, color, index) {
  const tint = TINTS[index % TINTS.length];
  const size = Math.round(Math.min(width, height) / 11);
  await page.setViewportSize({ width, height });
  await page.setContent(`<body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;
    background:${tint ? `color-mix(in srgb, ${color}, ${tint})` : color};color:#1b1b19;
    font:700 ${size}px/1.4 'Microsoft JhengHei','PingFang TC',sans-serif"><p id="alt" style="margin:0"></p>${width}×${height}`);
  await page.locator('#alt').evaluate((element, text) => { element.textContent = text; }, alt);
  return page.screenshot({ type: 'jpeg', quality: 85 });
}

async function captureCover(page, indexFile) {
  await page.setViewportSize(COVER_SIZE);
  await page.goto(pathToFileURL(indexFile).href);
  await page.waitForTimeout(300);
  const screenshot = await page.screenshot();
  for (const quality of [85, 70, 50]) {
    const cover = await sharp(screenshot).webp({ quality }).toBuffer();
    if (cover.length <= COVER_MAX_BYTES) return cover;
  }
  throw new Error('縮圖壓縮後仍然超過大小上限');
}

const { values, positionals } = parseArgs({
  options: { color: { type: 'string', default: DEFAULT_COLOR } },
  allowPositionals: true,
});
if (positionals.length === 0) throw new Error('請指定模板代號，例如：npm run images -- corner-diner');

const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage();
  for (const slug of positionals) {
    const dir = path.resolve(import.meta.dirname, '../templates', slug);
    const indexFile = path.join(dir, SITE_DIR, 'index.html');
    const images = findImages(await readFile(indexFile, 'utf8'));
    for (const [index, image] of images.entries()) {
      const file = path.join(dir, SITE_DIR, image.src);
      if (await exists(file)) continue;
      if (!image.width || !image.height) throw new Error(`${image.src} 的 <img> 要寫 width 和 height`);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, await drawPlaceholder(page, image, values.color, index));
      console.log(`✔ 占位圖 ${slug}/${image.src}`);
    }
    await writeFile(path.join(dir, COVER_FILE), await captureCover(page, indexFile));
    console.log(`✔ 縮圖 ${slug}`);
  }
} finally {
  await browser.close();
}
