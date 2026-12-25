// 每款模板都要通過的檢查。新增模板資料夾後會自動納入。
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '../../templates');
const SIZES = [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]] as const;
/** 範例聯絡資料不能是真的，避免有人按了預覽裡的電話打擾到別人。 */
const FAKE_PHONE = /^tel:\+?\d*0{6}\d*$/;
const FAKE_EMAIL = /^mailto:[^@]+@example\.com/;
const ALLOWED_HOSTS = ['www.google.com', 'maps.google.com', 'line.me', 'www.instagram.com', 'www.facebook.com', 'www.youtube.com'];
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
/** 手指按得準的最小尺寸 */
const TAP_SIZE = 44;
/** 手機整頁最多約 7 個畫面高，再長就找不到東西 */
const PHONE_PAGE_LIMIT = 6000;
/** 自動播放超過 5 秒的動畫要能暫停（WCAG 2.2.2）；模板沒有 JavaScript，所以一律在 5 秒內停下 */
const ANIMATION_LIMIT = 5000;

/** 把自動播放的動畫逐格走完，再從頭捲到尾，回傳頁面最多比畫面寬多少。在瀏覽器裡執行。 */
async function widestOverflow(duration: number) {
  const root = document.documentElement;
  const extra = () => root.scrollWidth - root.clientWidth;
  // 已經播完的動畫不會列在 getAnimations()，先隱藏再顯示，讓全部重新開始
  root.style.display = 'none';
  root.getBoundingClientRect();
  root.style.display = '';
  const autoplaying = document.getAnimations().filter(({ timeline }) => timeline instanceof DocumentTimeline);
  const widths = Array.from({ length: duration / 100 }, (_, step) => {
    autoplaying.forEach((animation) => { animation.pause(); animation.currentTime = step * 100; });
    return extra();
  });
  autoplaying.forEach((animation) => animation.finish());
  root.style.scrollBehavior = 'auto';
  for (let top = 0; top < root.scrollHeight; top += 150) {
    window.scrollTo(0, top);
    // 跟著捲動走的動畫要等下一格畫面才會更新
    await new Promise(requestAnimationFrame);
    widths.push(extra());
  }
  return Math.max(...widths);
}

for (const slug of readdirSync(ROOT)) {
  const url = pathToFileURL(path.join(ROOT, slug, 'site/index.html')).href;

  test(`${slug} 手機到桌面都不破版，圖片都載得到`, async ({ page }) => {
    const failures: string[] = [];
    page.on('requestfailed', (request) => failures.push(request.url()));
    await page.goto(url);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const problems = await page.evaluate(() => {
        const screenWidth = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth <= screenWidth) return [];
        return [...document.body.querySelectorAll('*')]
          .filter((element) => element.getBoundingClientRect().right > screenWidth + 1)
          .slice(0, 5)
          .map((element) => `<${element.tagName.toLowerCase()} class="${element.className}"> ${element.textContent?.trim().slice(0, 12)}`);
      });
      expect(problems, `${width}px 超出畫面`).toEqual([]);
    }
    const broken = await page.evaluate(async () => {
      const images = [...document.images];
      images.forEach((image) => { image.loading = 'eager'; });
      const results = await Promise.all(images.map((image) => image.decode().then(() => null, () => image.src)));
      return results.filter(Boolean);
    });
    expect(broken).toEqual([]);
    expect(failures).toEqual([]);
  });

  test(`${slug} 標題斷行與第一個畫面`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '內容相同，只需檢查一次');
    await page.goto(url);
    const problems: string[] = [];
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const found = await page.evaluate(() => {
        /** 逐字取得位置，組回畫面上的每一行；直排文字不檢查 */
        const linesOf = (element: Element) => {
          const lines: { top: number; text: string }[] = [];
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode as Text;
            [...node.data].forEach((char, index) => {
              if (!char.trim()) return;
              const range = document.createRange();
              range.setStart(node, index);
              range.setEnd(node, index + 1);
              const { bottom, height: size } = range.getBoundingClientRect();
              if (size === 0) return;
              const last = lines.at(-1);
              if (last && Math.abs(last.top - bottom) < size / 2) last.text += char;
              else lines.push({ top: bottom, text: char });
            });
          }
          return lines.map(({ text }) => text);
        };
        return [...document.querySelectorAll('h1, h2, h3')]
          .filter((heading) => getComputedStyle(heading).writingMode === 'horizontal-tb')
          .flatMap((heading) => {
            const lines = linesOf(heading);
            const badStart = lines.some((line) => /^[，。、；：？！）」』]/.test(line));
            const tooLong = heading.tagName !== 'H1' && lines.length > 2;
            return badStart || tooLong ? [lines.join('／')] : [];
          });
      });
      problems.push(...found.map((text) => `${width}px 標題斷行不好：${text}`));
    }
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const contact = await page.locator('a[href^="tel:"], a[href*="line.me"], a[href*="google.com/maps"]').evaluateAll(
        (links, limit) => links.some((link) => {
          const { top, bottom, width: size } = link.getBoundingClientRect();
          return size > 0 && top >= 0 && bottom <= limit;
        }),
        height,
      );
      if (!contact) problems.push(`${width}×${height} 第一個畫面沒有完整的電話、LINE 或地圖按鈕`);
    }
    expect(problems).toEqual([]);
  });

  test(`${slug} 無障礙與範例資料`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '內容相同，只需檢查一次');
    await page.goto(url);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toBeVisible();

    const hrefs = await page.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    const suspicious = hrefs.filter((href) => {
      if (href.startsWith('tel:')) return !FAKE_PHONE.test(href);
      if (href.startsWith('mailto:')) return !FAKE_EMAIL.test(href);
      if (/^https?:/.test(href)) return !ALLOWED_HOSTS.includes(new URL(href).hostname);
      return false;
    });
    expect(suspicious, '範例連結不能指向真實的電話、信箱或不相關的網站').toEqual([]);
    const linked = hrefs.filter((href) => href.startsWith('tel:')).map((href) => href.replace(/\D/g, ''));
    const shown = (await page.locator('body').innerText()).match(/0\d{1,3}-\d{3,4}-\d{3,4}/g) ?? [];
    expect(shown.filter((phone) => !linked.includes(phone.replace(/\D/g, ''))), '畫面上的電話和 tel: 連結不一致').toEqual([]);

    const missing = await page.evaluate(
      (ids) => ids.filter((id) => !document.getElementById(id)),
      hrefs.filter((href) => /^#./.test(href)).map((href) => decodeURIComponent(href.slice(1))),
    );
    expect(missing, '頁內連結找不到目標').toEqual([]);

    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      const { violations } = await new AxeBuilder({ page }).analyze();
      const summary = violations.map(({ id, nodes }) => `${id}：${nodes.slice(0, 3).map(({ html }) => html.slice(0, 90)).join(' ｜ ')}`);
      expect(summary, `${width}px 無障礙問題`).toEqual([]);
    }
  });

  test(`${slug} 手機好按，聯絡列只在手機出現`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '內容相同，只需檢查一次');
    await page.setViewportSize(PHONE);
    await page.goto(url);
    const small = await page.locator('a').evaluateAll((links, minimum) => links.flatMap((link) => {
      const { width, height } = link.getBoundingClientRect();
      const text = link.textContent?.trim() ?? '';
      const insideSentence = getComputedStyle(link).display === 'inline' && link.parentElement?.textContent?.trim() !== text;
      if (width === 0 || insideSentence || (width >= minimum && height >= minimum)) return [];
      return [`${text.slice(0, 14)} ${Math.round(width)}×${Math.round(height)}`];
    }), TAP_SIZE);
    expect(small, `連結要至少 ${TAP_SIZE}×${TAP_SIZE}`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollHeight), '手機頁面太長').toBeLessThanOrEqual(PHONE_PAGE_LIMIT);

    const quick = page.locator('main .quick');
    await expect(quick.locator('a[href^="tel:"], a[href*="line.me"]').first()).toBeAttached();
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, document.documentElement.scrollHeight / 2);
    });
    const { bottom } = await quick.evaluate((element) => element.getBoundingClientRect());
    expect(Math.round(bottom), '捲到中間時，聯絡列要貼在畫面底部').toBe(PHONE.height);
    await page.setViewportSize(DESKTOP);
    await expect(quick).toBeHidden();
  });

  test(`${slug} 動畫會停，也尊重減少動態效果`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '內容相同，只需檢查一次');
    /** 跟著捲動走的動畫由使用者控制，不算自動播放 */
    const autoplaying = () => page.evaluate(() => document.getAnimations()
      .filter((animation) => animation instanceof CSSAnimation && animation.timeline instanceof DocumentTimeline)
      .map((animation) => ({ name: (animation as CSSAnimation).animationName, end: Number(animation.effect?.getComputedTiming().endTime) })));
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto(url);
      const endless = (await autoplaying()).filter(({ end }) => end > ANIMATION_LIMIT);
      expect(endless, `動畫要在 ${ANIMATION_LIMIT / 1000} 秒內停下`).toEqual([]);
      expect(await page.evaluate(widestOverflow, ANIMATION_LIMIT), '動畫途中頁面不能左右滑').toBeLessThanOrEqual(0);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await autoplaying(), '減少動態效果時不能有動畫').toEqual([]);
    }
  });

  test(`${slug} 分頁圖示與操作回饋`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', '內容相同，只需檢查一次');
    await page.goto(url);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', 'images/icon.svg');
    await page.goto(new URL('images/icon.svg', url).href);
    await expect(page.locator('svg')).toHaveAttribute('viewBox', '0 0 64 64');
    const css = readFileSync(path.join(ROOT, slug, 'site/css/style.css'), 'utf8');
    const missing = [':hover', ':active', ':focus-visible', 'transition'].filter((word) => !css.includes(word));
    expect(missing, '按鈕和連結要有滑過、按下、鍵盤選取的樣子').toEqual([]);
  });

  test(`${slug} 修改標示的次數寫對`, ({ browserName }) => {
    test.skip(browserName !== 'chromium', '內容相同，只需檢查一次');
    const html = readFileSync(path.join(ROOT, slug, 'site/index.html'), 'utf8');
    const marks = [...html.matchAll(/([\p{Script=Han}A-Za-z ]+)（共 (\d+) 處，(?:這是)?第 ([\d、]+) 處/gu)];
    const labels = [...new Set(marks.map(([, label]) => label.trim()))];
    const problems = labels.flatMap((label) => {
      const same = marks.filter(([, name]) => name.trim() === label);
      const positions = same.flatMap(([, , , numbers]) => numbers.split('、').map(Number)).sort((a, b) => a - b);
      const total = Number(same[0][2]);
      const expected = Array.from({ length: total }, (_, index) => index + 1);
      return JSON.stringify(positions) === JSON.stringify(expected) ? [] : [`${label}：寫共 ${total} 處，實際標了第 ${positions.join('、')} 處`];
    });
    expect(problems).toEqual([]);
  });
}
