// 檢查 templates/ 並產生預覽、縮圖和 ZIP。加上 --check 只檢查、不產生檔案。
import path from 'node:path';
import { run } from './lib/run.mjs';

try {
  process.exitCode = await run({
    rootDir: path.resolve(import.meta.dirname, '..'),
    args: process.argv.slice(2),
  });
} catch (error) {
  console.error('✖ 打包過程發生未預期的錯誤');
  console.error(error);
  process.exitCode = 1;
}
