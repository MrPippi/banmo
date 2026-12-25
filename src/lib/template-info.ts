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

/** 分類由資料產生，新增分類不必改程式。款數多的分類在前。 */
export function groupByCategory<T extends { data: { category: string } }>(entries: readonly T[]) {
  const categories = [...new Set(entries.map(({ data }) => data.category))];
  return categories
    .map((category) => ({ category, entries: entries.filter(({ data }) => data.category === category) }))
    .sort((a, b) => b.entries.length - a.entries.length);
}

export function formatDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return `${year} 年 ${month} 月 ${day} 日`;
}
