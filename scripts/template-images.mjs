// 產生模板的占位圖與縮圖：npm run images -- <slug> [--color #8fa59c] [--redraw]
// 已經存在的圖片不會被覆蓋；縮圖每次重新截取。需要電腦上有 Edge。
// --redraw：版面改了以後重畫占位圖，讓字回到看得到的地方。沒有指定 --color 就沿用原本的顏色。
// 占位圖存檔時帶有記號，換上的照片沒有，所以照片不會被重畫。
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { parse } from 'parse5';
import sharp from 'sharp';
import { COVER_FILE, COVER_MAX_BYTES, SITE_DIR } from './lib/constants.mjs';
import { markPlaceholder, placeholderColor } from './lib/placeholder.mjs';
import { largestRectangle, overlap } from './lib/visible-area.mjs';

const COVER_SIZE = { width: 1200, height: 750 };
const DEFAULT_COLOR = '#9aa7a0';
/** 占位圖的文字要在這些畫面都看得到。 */
const VIEWPORTS = [{ width: 1440, height: 900 }, COVER_SIZE, { width: 390, height: 844 }];
const GRID_CELLS = 24;
/** 占位圖的字在電腦畫面上約 15px，放不下就縮小；字放在角落，才不會和店名、標題搶注意力。 */
const LABEL_SIZE = 15;
const LABEL_SHRINK = [1, 0.85, 0.7];
/** 同一款模板的占位圖只有很小的深淺差別，整頁看起來才安靜。 */
const TINTS = ['', 'white 10%', 'black 5%'];

const flatten = (node) => [node, ...(node.childNodes ?? []).flatMap(flatten)];
const exists = (file) => access(file).then(() => true, () => false);

function findImages(html) {
  return flatten(parse(html))
    .filter((node) => node.tagName === 'img')
    .map((node) => Object.fromEntries(node.attrs.map(({ name, value }) => [name, value])))
    .filter(({ src }) => src?.endsWith('.jpg'))
    .map(({ src, alt, width, height }) => ({ src, alt, width: Number(width), height: Number(height) }));
}

const backgroundOf = (color, index) => {
  const tint = TINTS[index % TINTS.length];
  return tint ? `color-mix(in srgb, ${color}, ${tint})` : color;
};

/** 把圖片切成格子，回傳每一格在畫面上有沒有露出來（沒有被裁掉，也沒有被別的東西蓋住）。 */
const measureVisible = (page, src) => page.locator(`img[src="${src}"]`).first().evaluate((image, cells) => {
  const { left, top, width, height } = image.getBoundingClientRect();
  const { objectFit, objectPosition } = getComputedStyle(image);
  // 還沒捲到的圖片不會載入，所以用 HTML 寫的尺寸，不用 naturalWidth
  const [fullWidth, fullHeight] = ['width', 'height'].map((name) => Number(image.getAttribute(name)));
  const [shiftX, shiftY] = objectPosition.split(' ').map((value) => Number.parseFloat(value) / 100);
  const cover = Math.max(width / fullWidth, height / fullHeight);
  const drawn = objectFit === 'cover'
    ? { width: fullWidth * cover, height: fullHeight * cover }
    : { width, height };
  const pageTop = top + window.scrollY + (height - drawn.height) * shiftY;
  const pageLeft = left + (width - drawn.width) * shiftX;
  const visible = Array.from({ length: cells }, (_, row) => {
    const y = pageTop + (drawn.height * (row + 0.5)) / cells;
    window.scrollTo({ top: y - window.innerHeight / 2, behavior: 'instant' });
    return Array.from({ length: cells }, (__, column) =>
      document.elementFromPoint(pageLeft + (drawn.width * (column + 0.5)) / cells, y - window.scrollY) === image);
  });
  return { visible, scale: drawn.width / fullWidth };
}, GRID_CELLS);

/** 每張圖在電腦和手機上都看得到的範圍，單位是圖片的比例（0 到 1），以及字要畫多大。 */
async function findLabelAreas(page, indexFile, images) {
  const measured = [];
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto(pathToFileURL(indexFile).href);
    measured.push(await Promise.all(images.map(({ src }) => measureVisible(page, src))));
  }
  return images.map((_, index) => {
    const area = largestRectangle(overlap(measured.map((results) => results[index].visible)));
    if (!area) return null;
    const box = Object.fromEntries(Object.entries(area).map(([side, cells]) => [side, cells / GRID_CELLS]));
    return { ...box, fontSize: LABEL_SIZE / measured[0][index].scale };
  });
}

/** 畫一張純色占位圖；有 area 時把用途和尺寸寫在 area 的左下角，放不下就縮小或改成直排。淺色底用黑字，深色底用白字。 */
async function drawPlaceholder(page, { alt, width, height }, background, area) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<body style="margin:0;background:${background};color:oklch(from ${background} calc((0.55 - l) * 1000) 0 0);font:400 16px/1.4 'Microsoft JhengHei','PingFang TC',sans-serif">
    <div style="position:absolute;display:grid;place-content:end start"><p style="margin:0;opacity:0.75"><span></span><br>${width}×${height}</p></div>`);
  if (area) {
    await page.locator('div').evaluate((box, { text, place, sizes }) => {
      Object.assign(box.style, place);
      box.querySelector('span').textContent = text;
      const label = box.firstElementChild;
      const margin = sizes[0];
      box.style.padding = `${margin}px`;
      box.style.boxSizing = 'border-box';
      const room = { width: box.clientWidth - margin * 2, height: box.clientHeight - margin * 2 };
      const fits = (size, mode) => {
        Object.assign(label.style, { fontSize: `${size}px`, writingMode: mode, maxWidth: `${room.width}px`, maxHeight: `${room.height}px` });
        return label.scrollWidth <= room.width && label.scrollHeight <= room.height && size * 5 <= (mode === 'vertical-rl' ? room.height : room.width);
      };
      const found = ['horizontal-tb', 'vertical-rl'].some((mode) => sizes.some((size) => fits(size, mode)));
      if (!found) label.remove();
    }, {
      text: alt,
      place: { left: `${area.left * 100}%`, top: `${area.top * 100}%`, width: `${area.width * 100}%`, height: `${area.height * 100}%` },
      sizes: LABEL_SHRINK.map((ratio) => Math.round(area.fontSize * ratio)),
    });
  }
  return markPlaceholder(await page.screenshot());
}

/** 決定這張圖要不要畫、用什麼顏色；null 代表保留原本的圖。 */
async function backgroundFor(file, { color, redraw }, index) {
  if (!(await exists(file))) return backgroundOf(color ?? DEFAULT_COLOR, index);
  if (!redraw) return null;
  const current = await placeholderColor(await readFile(file));
  return current && color ? backgroundOf(color, index) : current;
}

/** 先放純色圖讓版面成形，量出每張圖露出來的範圍，再把文字畫進去。 */
async function createPlaceholders(page, siteDir, indexFile, options) {
  const all = await Promise.all(findImages(await readFile(indexFile, 'utf8')).map(async (image, index) => ({
    ...image,
    background: await backgroundFor(path.join(siteDir, image.src), options, index),
  })));
  const missing = all.filter(({ background }) => background !== null);
  if (missing.length === 0) return [];
  for (const image of missing) {
    if (!image.width || !image.height) throw new Error(`${image.src} 的 <img> 要寫 width 和 height`);
    await mkdir(path.dirname(path.join(siteDir, image.src)), { recursive: true });
    await writeFile(path.join(siteDir, image.src), await drawPlaceholder(page, image, image.background, null));
  }
  const areas = await findLabelAreas(page, indexFile, missing);
  for (const [index, image] of missing.entries()) {
    await writeFile(path.join(siteDir, image.src), await drawPlaceholder(page, image, image.background, areas[index]));
  }
  return missing.map(({ src }) => src);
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
  options: { color: { type: 'string' }, redraw: { type: 'boolean', default: false } },
  allowPositionals: true,
});
if (positionals.length === 0) throw new Error('請指定模板代號，例如：npm run images -- corner-diner');

const browser = await chromium.launch({ channel: 'msedge' });
try {
  // 縮圖要截到動畫結束後的樣子
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  for (const slug of positionals) {
    const dir = path.resolve(import.meta.dirname, '../templates', slug);
    const indexFile = path.join(dir, SITE_DIR, 'index.html');
    const created = await createPlaceholders(page, path.join(dir, SITE_DIR), indexFile, values);
    created.forEach((src) => console.log(`✔ 占位圖 ${slug}/${src}`));
    await writeFile(path.join(dir, COVER_FILE), await captureCover(page, indexFile));
    console.log(`✔ 縮圖 ${slug}`);
  }
} finally {
  await browser.close();
}
