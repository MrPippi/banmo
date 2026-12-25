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

/** 模板牆在 2、3、4 欄時，分類看板要佔幾欄才能讓最後一列剛好排滿。 */
export const titleSpans = (count: number) => ({
  two: 2 - (count % 2),
  three: 3 - (count % 3),
  four: 4 - (count % 4),
});

/** 從目前這款的下一款開始繞一圈，讓每款都有機會被推薦。 */
export function sameCategory<T extends { id: string; data: { category: string } }>(
  entries: readonly T[],
  current: T,
  limit: number,
): T[] {
  const group = entries.filter(({ data }) => data.category === current.data.category);
  const index = group.findIndex(({ id }) => id === current.id);
  return [...group.slice(index + 1), ...group.slice(0, index)].slice(0, limit);
}

export function formatDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return `${year} 年 ${month} 月 ${day} 日`;
}
