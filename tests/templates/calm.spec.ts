// 版面要清爽：字級、底色、第一個畫面的資訊量都有上限。新增模板資料夾後會自動納入。
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '../../templates');
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
/** 整頁最多幾種字級：店名、標題、小標、內文、註記 */
const MAX_FONT_SIZES = 5;
/** 第一個畫面最多幾段文字，包含選單和按鈕 */
const MAX_FIRST_SCREEN_TEXTS = 10;
/** 大面積的底色：網頁底色、主色，加上一個淡色或深色 */
const MAX_LARGE_SURFACES = 3;
/** 第一個畫面以下的底色，包含按鈕 */
const MAX_LOWER_SURFACES = 4;
/** 佔第一個畫面 8% 以上就算大面積 */
const LARGE_SURFACE = DESKTOP.width * DESKTOP.height * 0.08;

/** 收集看得到的文字與底色。在瀏覽器裡執行。 */
function inspect() {
  const elements = [...document.body.querySelectorAll<HTMLElement>('*:not(svg *)')].flatMap((element) => {
    const { top, bottom, left, width, height } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    // 店名可以排成大小不同的幾行（例如視力表），整個 h1 算一種字級
    const { fontSize } = getComputedStyle(element.closest('h1') ?? element);
    if (width <= 1 || height <= 1 || style.visibility === 'hidden') return [];
    const text = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent?.trim()).join('');
    return [{
      tag: element.tagName, text, top, bottom, left: Math.round(left), area: width * height,
      size: Math.round(Number.parseFloat(fontSize)), surface: style.backgroundColor,
      vertical: style.writingMode !== 'horizontal-tb', href: element.getAttribute('href') ?? '',
    }];
  });
  return { elements, page: getComputedStyle(document.body).backgroundColor };
}

const unique = <T>(values: T[]) => [...new Set(values)];
const isOpaque = (color: string) => !/^rgba\(.*, 0\)$/.test(color);
const isContact = (href: string) => /^tel:|line\.me|google\.com\/maps/.test(href);

for (const slug of readdirSync(ROOT)) {
  const url = pathToFileURL(path.join(ROOT, slug, 'site/index.html')).href;

  test(`${slug} 版面清爽`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '內容相同，只需檢查一次');
    const problems: string[] = [];
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await page.goto(url);
      const { elements, page: ground } = await page.evaluate(inspect);
      const texts = elements.filter(({ text }) => text);
      const sizes = unique(texts.map(({ size: fontSize }) => fontSize)).sort((a, b) => b - a);
      if (sizes.length > MAX_FONT_SIZES) problems.push(`${size.width}px 有 ${sizes.length} 種字級：${sizes.join('、')}`);

      const first = texts.filter(({ top, bottom }) => top < size.height && bottom > 0);
      if (first.length > MAX_FIRST_SCREEN_TEXTS) problems.push(`${size.width}px 第一個畫面有 ${first.length} 段文字`);
      const contacts = elements.filter(({ href, top }) => isContact(href) && top < size.height);
      if (contacts.length > 1) problems.push(`${size.width}px 第一個畫面有 ${contacts.length} 個聯絡按鈕，只留最主要的一個`);
      if (size !== DESKTOP) continue;

      const surfaces = elements.filter(({ surface, tag }) => isOpaque(surface) && tag !== 'IMG');
      const large = unique([ground, ...surfaces.filter(({ area }) => area >= LARGE_SURFACE).map(({ surface }) => surface)]);
      if (large.length > MAX_LARGE_SURFACES) problems.push(`大面積底色有 ${large.length} 種：${large.join('、')}`);
      const lower = unique([ground, ...surfaces.filter(({ top }) => top >= size.height).map(({ surface }) => surface)]);
      if (lower.length > MAX_LOWER_SURFACES) problems.push(`第一個畫面以下有 ${lower.length} 種底色：${lower.join('、')}`);

      const titles = elements.filter(({ tag, vertical }) => tag === 'H2' && !vertical);
      const titleSizes = unique(titles.map(({ size: fontSize }) => fontSize));
      if (titleSizes.length > 1) problems.push(`段落標題大小不一致：${titleSizes.join('、')}`);
      const edges = unique(titles.map(({ left }) => left));
      if (edges.length > 2) problems.push(`段落標題沒有對齊，左邊有 ${edges.length} 條線：${edges.join('、')}`);
    }
    expect(problems).toEqual([]);
  });
}
