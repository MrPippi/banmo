/** 只留下每一張格子圖都是 true 的位置。 */
export const overlap = (grids) =>
  grids[0].map((row, y) => row.map((_, x) => grids.every((grid) => grid[y][x])));

/** 每一格往上連續有幾格是 true，用來計算長方形的高。 */
const columnHeights = (grid) =>
  grid.map((row, y) => row.map((_, x) => {
    const blocked = grid.slice(0, y + 1).findLastIndex((above) => !above[x]);
    return y - blocked;
  }));

/** 找出格子圖裡全部是 true 的最大長方形；沒有時回傳 null。 */
export function largestRectangle(grid) {
  const candidates = columnHeights(grid).flatMap((heights, y) =>
    heights.flatMap((_, left) => heights.slice(left).map((__, offset) => {
      const width = offset + 1;
      const height = Math.min(...heights.slice(left, left + width));
      return { left, top: y - height + 1, width, height };
    })),
  );
  const area = ({ width, height }) => width * height;
  const best = candidates.reduce((winner, candidate) => (area(candidate) > area(winner) ? candidate : winner));
  return area(best) > 0 ? best : null;
}
