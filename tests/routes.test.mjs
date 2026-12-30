// 驗證部署後的路由行為。預設在本機啟動 wrangler dev；
// 設定 BASE_URL 時改測線上網址，例如 BASE_URL=https://banmo.example.workers.dev
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';

const START_TIMEOUT_MS = 40_000;
const POLL_INTERVAL_MS = 250;
const slugs = readdirSync('templates');

let baseUrl = process.env.BASE_URL?.replace(/\/$/, '');
let server;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    process.kill(-child.pid, 'SIGTERM');
  }
}

async function waitUntilReady(url, child, readLog) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`wrangler dev 提前結束：\n${readLog()}`);
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }
  throw new Error(`wrangler dev 未在時間內啟動：\n${readLog()}`);
}

before(async () => {
  if (baseUrl) return;
  const port = await findFreePort();
  const args = ['node_modules/wrangler/bin/wrangler.js', 'dev', '--ip', '127.0.0.1', '--port', String(port)];
  let log = '';
  server = spawn(process.execPath, args, {
    detached: process.platform !== 'win32',
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (chunk) => { log += chunk; });
  server.stderr.on('data', (chunk) => { log += chunk; });
  baseUrl = `http://127.0.0.1:${port}`;
  await waitUntilReady(baseUrl, server, () => log);
});

after(() => stopServer(server));

test('首頁回傳 200 與繁體中文頁面', async () => {
  const response = await fetch(`${baseUrl}/`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<html[^>]+lang="zh-Hant-TW"/);
  assert.match(html, /工地有板模，網站有版模。/);
  assert.match(html, /href="https:\/\/github\.com\/MrPippi\/banmo"/);
});

test('分享用的標題和圖片都有填，圖片打得開', async () => {
  const html = await (await fetch(`${baseUrl}/`)).text();
  const read = (name) => html.match(new RegExp(`<meta property="og:${name}" content="([^"]+)"`))?.[1];
  assert.match(read('title') ?? '', /版模/);
  assert.match(read('image') ?? '', /^https:\/\//);
  const image = await fetch(`${baseUrl}${new URL(read('image')).pathname}`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
});

for (const slug of slugs) {
  const { name } = JSON.parse(readFileSync(`templates/${slug}/template.json`, 'utf8'));

  test(`${slug}：首頁有列出，詳情頁、預覽、縮圖和 ZIP 都打得開`, async () => {
    const home = await (await fetch(`${baseUrl}/`)).text();
    assert.ok(home.includes(`href="/templates/${slug}/"`));

    const detail = await fetch(`${baseUrl}/templates/${slug}/`);
    const html = await detail.text();
    assert.equal(detail.status, 200);
    assert.ok(html.includes(name));
    assert.ok(html.includes(`href="https://github.com/MrPippi/banmo/tree/main/templates/${slug}"`));

    const types = {
      [`/preview/${slug}/index.html`]: /^text\/html/,
      [`/covers/${slug}.webp`]: /^image\/webp/,
      [`/downloads/banmo-${slug}.zip`]: /^application\/(zip|x-zip-compressed)/,
    };
    for (const [path, type] of Object.entries(types)) {
      const response = await fetch(`${baseUrl}${path}`);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get('content-type'), type, path);
    }
  });
}

for (const path of ['/no-such-page', '/templates/no-such-template/', '/a/b/c.html']) {
  test(`不存在的網址 ${path} 回傳 404 狀態與自訂頁`, async () => {
    const response = await fetch(`${baseUrl}${path}`);
    const html = await response.text();
    assert.equal(response.status, 404);
    assert.match(html, /找不到這個頁面/);
    assert.match(html, /href="\/"/);
  });
}

test('套用安全標頭，且 _headers 不會公開', async () => {
  const home = await fetch(`${baseUrl}/`);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(home.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal((await fetch(`${baseUrl}/_headers`)).status, 404);
  const preview = await fetch(`${baseUrl}/preview/${slugs[0]}/index.html`);
  assert.equal(preview.headers.get('content-security-policy'), "script-src 'none'");
});
