import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const validData = Object.freeze({
  name: '測試小館',
  summary: '測試用的一頁式模板。',
  category: '餐飲小吃',
  industry: '餐廳／小店家',
  sections: ['主圖', '菜單'],
  publishedAt: '2027-01-15',
  assets: [
    { files: ['images/hero.jpg'], type: 'image', author: '版模', source: 'self', license: 'CC0-1.0' },
  ],
});

export const html = ({ lang = 'zh-Hant-TW', head = '<meta charset="utf-8">', body = '' } = {}) =>
  `<!doctype html>
<html lang="${lang}">
<head>${head}<title>測試</title><link rel="stylesheet" href="css/style.css"></head>
<body>
<!-- 【修改】店名 -->
<h1>測試小館</h1>
<img src="images/hero.jpg" alt="店內">
${body}
</body>
</html>
`;

export const validFiles = Object.freeze({
  'template.json': JSON.stringify(validData),
  'cover.webp': 'cover',
  'site/index.html': html(),
  'site/css/style.css': 'body { background: url("../images/hero.jpg"); }',
  'site/images/hero.jpg': 'jpg-bytes',
});

/** 以合格模板為底，覆寫或移除檔案；值為 null 代表移除。 */
export const template = (overrides = {}) =>
  Object.fromEntries(Object.entries({ ...validFiles, ...overrides }).filter(([, value]) => value !== null));

export const withData = (changes) => ({ 'template.json': JSON.stringify({ ...validData, ...changes }) });

/** 建立暫存專案，測試結束後自動刪除。 */
export async function createProject(t, templates) {
  const rootDir = await mkdtemp(path.join(tmpdir(), 'banmo-test-'));
  t.after(() => rm(rootDir, { recursive: true, force: true }));
  const files = {
    LICENSE: 'MIT License',
    'scripts/zip-extras/README.txt': '使用說明',
    ...Object.fromEntries(
      Object.entries(templates).flatMap(([slug, entries]) =>
        Object.entries(entries).map(([file, content]) => [`templates/${slug}/${file}`, content]),
      ),
    ),
  };
  await Promise.all(
    Object.entries(files).map(async ([file, content]) => {
      const target = path.join(rootDir, file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content);
    }),
  );
  return rootDir;
}
