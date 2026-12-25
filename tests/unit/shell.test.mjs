import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitPreview, defaultMode } from '../../src/lib/preview-fit.ts';
import {
  formatDate,
  groupByCategory,
  sameCategory,
  sortByNewest,
  templateLinks,
  titleSpans,
} from '../../src/lib/template-info.ts';

test('templateLinks 由代號推得所有網址', () => {
  assert.deepEqual(templateLinks('corner-diner', 'https://github.com/MrPippi/banmo'), {
    detail: '/templates/corner-diner/',
    preview: '/preview/corner-diner/index.html',
    zip: '/downloads/banmo-corner-diner.zip',
    cover: '/covers/corner-diner.webp',
    source: 'https://github.com/MrPippi/banmo/tree/main/templates/corner-diner',
  });
});

test('sortByNewest 新的在前，同一天依代號排序，而且不改動原陣列', () => {
  const entry = (id, publishedAt) => ({ id, data: { publishedAt } });
  const entries = [entry('b', '2026-01-01'), entry('c', '2026-02-01'), entry('a', '2026-01-01')];
  assert.deepEqual(sortByNewest(entries).map(({ id }) => id), ['c', 'a', 'b']);
  assert.deepEqual(entries.map(({ id }) => id), ['b', 'c', 'a']);
});

test('groupByCategory 款數多的分類在前，款數相同時維持原本順序', () => {
  const entry = (id, category) => ({ id, data: { category } });
  const groups = groupByCategory([entry('a', '旅遊'), entry('b', '餐飲'), entry('c', '美容'), entry('d', '餐飲')]);
  assert.deepEqual(
    groups.map(({ category, entries }) => [category, entries.map(({ id }) => id)]),
    [['餐飲', ['b', 'd']], ['旅遊', ['a']], ['美容', ['c']]],
  );
});

test('titleSpans 讓分類看板和卡片剛好排滿每一列', () => {
  assert.deepEqual(titleSpans(8), { two: 2, three: 1, four: 4 });
  assert.deepEqual(titleSpans(5), { two: 1, three: 1, four: 3 });
  for (let count = 1; count <= 30; count += 1) {
    const { two, three, four } = titleSpans(count);
    assert.equal((count + two) % 2, 0, `${count} 款、2 欄`);
    assert.equal((count + three) % 3, 0, `${count} 款、3 欄`);
    assert.equal((count + four) % 4, 0, `${count} 款、4 欄`);
  }
});

test('sameCategory 從目前這款的下一款開始列，每款都有機會出現', () => {
  const entry = (id, category) => ({ id, data: { category } });
  const entries = [entry('a', '餐飲'), entry('b', '餐飲'), entry('c', '美容'), entry('d', '餐飲'), entry('e', '餐飲')];
  assert.deepEqual(sameCategory(entries, entries[1], 2).map(({ id }) => id), ['d', 'e']);
  assert.deepEqual(sameCategory(entries, entries[3], 9).map(({ id }) => id), ['e', 'a', 'b']);
  assert.deepEqual(sameCategory(entries, entries[2], 3), []);
});

test('formatDate 轉成中文日期，不受時區影響', () => {
  assert.equal(formatDate('2026-12-05'), '2026 年 12 月 5 日');
});

test('fitPreview 手機模式空間足夠時維持原尺寸', () => {
  assert.deepEqual(fitPreview('mobile', 1000), { width: 390, height: 844, scale: 1 });
});

test('fitPreview 桌面模式依容器寬度等比例縮小，不會放大', () => {
  assert.deepEqual(fitPreview('desktop', 640), { width: 1280, height: 800, scale: 0.5 });
  assert.equal(fitPreview('desktop', 2000).scale, 1);
});

test('fitPreview 手機模式空間不足時也會縮小', () => {
  assert.equal(fitPreview('mobile', 195).scale, 0.5);
});

test('小螢幕預設手機模式，其他預設桌面模式', () => {
  assert.equal(defaultMode(699), 'mobile');
  assert.equal(defaultMode(700), 'desktop');
});
