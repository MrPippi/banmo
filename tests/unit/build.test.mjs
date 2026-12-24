import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { run } from '../../scripts/lib/run.mjs';
import { createProject, template, withData } from './helpers.mjs';

const exists = (file) => access(file).then(() => true, () => false);

async function runIn(rootDir, args = []) {
  const lines = [];
  const code = await run({ rootDir, args, log: (line) => lines.push(line) });
  return { code, output: lines.join('\n') };
}

async function readTree(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name));
  return Object.fromEntries(
    await Promise.all(files.map(async (file) => [path.relative(dir, file).replaceAll('\\', '/'), await readFile(file)])),
  );
}

test('ZIP 與預覽逐檔相同，並包在一層資料夾內', async (t) => {
  const rootDir = await createProject(t, { demo: template() });
  const { code } = await runIn(rootDir);
  assert.equal(code, 0);

  const preview = await readTree(path.join(rootDir, 'public/preview/demo'));
  const zip = unzipSync(await readFile(path.join(rootDir, 'public/downloads/banmo-demo.zip')));
  assert.deepEqual(Object.keys(preview).sort(), [
    'CREDITS.txt', 'LICENSE.txt', 'README.txt', 'css/style.css', 'images/hero.jpg', 'index.html',
  ]);
  assert.deepEqual(Object.keys(zip).sort(), Object.keys(preview).map((file) => `banmo-demo/${file}`).sort());
  for (const [file, content] of Object.entries(preview)) {
    assert.deepEqual(Buffer.from(zip[`banmo-demo/${file}`]), content, file);
  }
});

test('預覽的模板檔案與原始檔相同，縮圖另外複製', async (t) => {
  const rootDir = await createProject(t, { demo: template() });
  await runIn(rootDir);
  const source = await readTree(path.join(rootDir, 'templates/demo/site'));
  const preview = await readTree(path.join(rootDir, 'public/preview/demo'));
  for (const [file, content] of Object.entries(source)) assert.deepEqual(preview[file], content, file);
  assert.equal(await readFile(path.join(rootDir, 'public/covers/demo.webp'), 'utf8'), 'cover');
});

test('相同內容重複打包會產生相同的 ZIP', async (t) => {
  const rootDir = await createProject(t, { demo: template() });
  const zipFile = path.join(rootDir, 'public/downloads/banmo-demo.zip');
  await runIn(rootDir);
  const first = await readFile(zipFile);
  await new Promise((resolve) => setTimeout(resolve, 2100)); // ZIP 時間精度為 2 秒
  await runIn(rootDir);
  assert.deepEqual(await readFile(zipFile), first);
});

test('CREDITS.txt 列出作者、來源與授權', async (t) => {
  const assets = [
    { files: ['images/hero.jpg'], type: 'image', author: '王小明', source: 'https://example.com/p/1', license: 'CC-BY-4.0' },
  ];
  const rootDir = await createProject(t, { demo: template(withData({ assets })) });
  await runIn(rootDir);
  const credits = await readFile(path.join(rootDir, 'public/preview/demo/CREDITS.txt'), 'utf8');
  for (const text of ['images/hero.jpg', '王小明', 'https://example.com/p/1', 'CC-BY-4.0', 'creativecommons.org/licenses/by/4.0']) {
    assert.ok(credits.includes(text), text);
  }
});

test('有問題時回傳 1、列出原因，而且不產生檔案', async (t) => {
  const rootDir = await createProject(t, { bad: template(withData({ summary: undefined })), good: template() });
  const { code, output } = await runIn(rootDir);
  assert.equal(code, 1);
  assert.match(output, /✖ 模板檢查失敗：1 款模板，共 1 個問題/);
  assert.match(output, /templates\/bad\/template\.json\n {2}- summary：必填欄位，目前沒有填/);
  assert.equal(await exists(path.join(rootDir, 'public')), false);
});

test('行號會顯示在問題前面', async (t) => {
  const rootDir = await createProject(t, { demo: template({ 'site/css/style.css': '\np { background: url(/a.jpg); }' }) });
  assert.match((await runIn(rootDir)).output, /style\.css\n {2}- 第 2 行：\/a\.jpg 是絕對路徑/);
});

test('--check 只檢查，不產生檔案', async (t) => {
  const rootDir = await createProject(t, { demo: template() });
  const { code, output } = await runIn(rootDir, ['--check']);
  assert.equal(code, 0);
  assert.match(output, /1 款模板檢查通過/);
  assert.equal(await exists(path.join(rootDir, 'public')), false);
});

test('重新打包會清掉已刪除模板的檔案，但保留外殼檔案', async (t) => {
  const rootDir = await createProject(t, { demo: template() });
  await mkdir(path.join(rootDir, 'public/preview/old'), { recursive: true });
  await writeFile(path.join(rootDir, 'public/preview/old/index.html'), 'old');
  await writeFile(path.join(rootDir, 'public/robots.txt'), 'keep');
  await runIn(rootDir);
  assert.equal(await exists(path.join(rootDir, 'public/preview/old')), false);
  assert.equal(await readFile(path.join(rootDir, 'public/robots.txt'), 'utf8'), 'keep');
});

test('ZIP 超過 10 MB 會失敗，而且不留下任何產物', async (t) => {
  const rootDir = await createProject(t, { demo: template({ 'site/images/hero.jpg': randomBytes(10 * 1024 * 1024 + 1) }) });
  const { code, output } = await runIn(rootDir);
  assert.equal(code, 1);
  assert.match(output, /templates\/demo\n {2}- ZIP 是 10\.\d MB，超過上限 10 MB/);
  assert.equal(await exists(path.join(rootDir, 'public/downloads/banmo-demo.zip')), false);
});

test('沒有模板時可以正常建置', async (t) => {
  const { code, output } = await runIn(await createProject(t, {}));
  assert.equal(code, 0);
  assert.match(output, /目前沒有模板/);
});
