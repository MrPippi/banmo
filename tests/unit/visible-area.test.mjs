import assert from 'node:assert/strict';
import { test } from 'node:test';
import { largestRectangle, overlap } from '../../scripts/lib/visible-area.mjs';

const grid = (...rows) => rows.map((row) => [...row].map((cell) => cell === '#'));

test('全部看得到時，回傳整張圖', () => {
  assert.deepEqual(largestRectangle(grid('###', '###')), { left: 0, top: 0, width: 3, height: 2 });
});

test('左右被裁切時，回傳中間那一條', () => {
  assert.deepEqual(largestRectangle(grid('.##.', '.##.', '.##.')), { left: 1, top: 0, width: 2, height: 3 });
});

test('被貼紙蓋住一角時，避開貼紙', () => {
  assert.deepEqual(largestRectangle(grid('..##', '..##', '####', '####')), { left: 0, top: 2, width: 4, height: 2 });
});

test('完全被蓋住時，回傳 null', () => {
  assert.equal(largestRectangle(grid('...', '...')), null);
});

test('只留下每個畫面都看得到的格子', () => {
  assert.deepEqual(overlap([grid('##.', '###'), grid('.##', '###')]), grid('.#.', '###'));
});
