import { packageName } from '../../scripts/lib/constants.mjs';

interface Entry {
  id: string;
  data: { publishedAt: string };
}

/** 代號（資料夾名稱）決定所有網址，所以模板資料不必另外填寫。 */
export const templateLinks = (slug: string, repoUrl: string) => ({
  detail: `/templates/${slug}/`,
  // 開發伺服器不認 /preview/<slug>/，所以寫出 index.html
  preview: `/preview/${slug}/index.html`,
  zip: `/downloads/${packageName(slug)}.zip`,
  cover: `/covers/${slug}.webp`,
  source: `${repoUrl}/tree/main/templates/${slug}`,
});

export const sortByNewest = <T extends Entry>(entries: readonly T[]): T[] =>
  [...entries].sort(
    (a, b) => b.data.publishedAt.localeCompare(a.data.publishedAt) || a.id.localeCompare(b.id),
  );

export function formatDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return `${year} 年 ${month} 月 ${day} 日`;
}
