import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTemplates } from '../../scripts/lib/check.mjs';
import { createProject, html, template, validData, withData } from './helpers.mjs';

async function issuesFor(t, overrides, slug = 'demo') {
  const rootDir = await createProject(t, { [slug]: template(overrides) });
  const { issues } = await checkTemplates(rootDir);
  return issues.map(({ file, line, message }) => `${file}${line ? `:${line}` : ''} ${message}`);
}

const body = (content) => ({ 'site/index.html': html({ body: content }) });
const css = (content) => ({ 'site/css/style.css': content });
const asset = (changes) => withData({ assets: [{ ...validData.assets[0], ...changes }] });

test('合格的模板沒有問題', async (t) => {
  assert.deepEqual(await issuesFor(t, {}), []);
});

test('沒有 templates 資料夾時回傳空結果', async (t) => {
  const { templates, issues } = await checkTemplates(await createProject(t, {}));
  assert.deepEqual({ templates, issues }, { templates: [], issues: [] });
});

// [說明, 覆寫的檔案, 預期訊息]。每項都只能產生一個問題，避免誤報。
const singleIssueCases = [
  // 資料
  ['缺少必填欄位', withData({ summary: undefined }), /template\.json summary：必填欄位，目前沒有填/],
  ['欄位只有空白', withData({ name: '  ' }), /name：不能是空白/],
  ['型別錯誤', withData({ name: 123 }), /name：要填文字，目前是 123/],
  ['未知欄位', withData({ sumary: 'x' }), /不認識的欄位：sumary/],
  ['日期格式錯誤', withData({ publishedAt: '2027/1/5' }), /publishedAt：日期要寫成 YYYY-MM-DD，目前是 "2027\/1\/5"/],
  ['不存在的日期', withData({ publishedAt: '2027-02-30' }), /publishedAt：沒有 2027-02-30 這一天/],
  ['說明超過 60 字', withData({ summary: '字'.repeat(61) }), /summary：最多 60 字/],
  ['沒有區塊', withData({ sections: [] }), /sections：至少要有 1 項/],
  ['授權不在清單', asset({ license: 'CC-BY-NC-4.0' }), /assets\[0\]\.license：只能填 CC0-1\.0、/],
  ['來源不是網址', asset({ source: '網路' }), /assets\[0\]\.source：要填 https:\/\/ 開頭的網址/],
  ['JSON 語法錯誤', { 'template.json': '{ "name": ' }, /JSON 格式錯誤/],
  ['JSON 不是物件', { 'template.json': '[]' }, /要填物件/],
  // 檔案
  ['缺 template.json', { 'template.json': null }, /demo\/template\.json 缺少必備檔案/],
  ['缺 cover.webp', { 'cover.webp': null }, /demo\/cover\.webp 缺少必備檔案/],
  ['檔名有大寫', { 'site/images/Extra.txt': 'x' }, /images\/Extra\.txt 檔名只能用小寫英文/],
  ['中文檔名', { 'site/說明.txt': 'x' }, /說明\.txt 檔名只能用小寫英文/],
  ['保留檔名', { 'site/license.txt': 'x' }, /license\.txt 這個檔名保留給打包腳本/],
  ['不允許的檔案類型', { 'site/main.js': 'x' }, /main\.js 不支援 \.js 檔/],
  ['縮圖過大', { 'cover.webp': Buffer.alloc(200 * 1024 + 1) }, /cover\.webp 超過 200 KB/],
  // 離線：HTML
  ['引用不存在的檔案', body('<img src="images/none.jpg" alt="">'), /index\.html:8 找不到 images\/none\.jpg$/],
  ['大小寫不符', body('<img src="images/Hero.jpg" alt="">'), /:8 找不到 images\/Hero\.jpg，實際檔名是 images\/hero\.jpg（大小寫不同）/],
  ['絕對路徑', body('<img src="/images/hero.jpg" alt="">'), /:8 \/images\/hero\.jpg 是絕對路徑/],
  ['連結使用絕對路徑', body('<a href="/menu.html">菜單</a>'), /\/menu\.html 是絕對路徑/],
  ['外部圖片', body('<img src="https://example.com/a.jpg" alt="">'), /https:\/\/example\.com\/a\.jpg 是外部資源/],
  ['省略協定的外部圖片', body('<img src="//example.com/a.jpg" alt="">'), /是外部資源/],
  ['srcset 裡的外部圖片', body('<img src="images/hero.jpg" srcset="images/hero.jpg 1x, https://example.com/a.jpg 2x" alt="">'), /example\.com\/a\.jpg 是外部資源/],
  ['外部樣式表', { 'site/index.html': html({ head: '<meta charset="utf-8"><link rel="stylesheet" href="https://example.com/a.css">' }) }, /是外部資源/],
  ['地圖嵌入', body('<iframe src="https://www.google.com/maps/embed"></iframe>'), /不能使用 <iframe>/],
  ['物件嵌入', body('<object data="images/hero.jpg"></object>'), /不能使用 <object>/],
  ['noscript 裡的外部圖片', body('<noscript><img src="https://example.com/a.jpg" alt=""></noscript>'), /是外部資源/],
  ['預先載入的外部圖片', body('<link rel="preload" as="image" imagesrcset="https://example.com/a.jpg 1x">'), /是外部資源/],
  ['反斜線路徑', body('<img src="images\\hero.jpg" alt="">'), /路徑要用 \/，不能用 \\/],
  ['跳出 site 資料夾', body('<img src="../cover.webp" alt="">'), /\.\.\/cover\.webp 超出 site 資料夾/],
  ['空的 src', body('<img src="" alt="">'), /路徑是空的/],
  ['無法解析的路徑', body('<img src="images/%E0%A4%A.jpg" alt="">'), /路徑格式錯誤/],
  ['script 標籤', body('<script>alert(1)</script>'), /:8 不能使用 <script>/],
  ['表單', body('<form><input name="a"></form>'), /不能使用 <form>/],
  ['base 標籤', { 'site/index.html': html({ head: '<meta charset="utf-8"><base target="_blank">' }) }, /不能使用 <base>/],
  ['行內事件', body('<p onclick="x()">a</p>'), /不能使用 onclick/],
  ['javascript 連結', body('<a href="javascript:void(0)">a</a>'), /不能使用 javascript: 連結/],
  ['行內樣式的外部圖片', body('<p style="background:url(https://example.com/a.jpg)">a</p>'), /是外部資源/],
  ['style 標籤的外部圖片', body('<style>p{background:url(https://example.com/a.jpg)}</style>'), /是外部資源/],
  // 離線：CSS
  ['CSS 引用不存在的檔案', css('p {}\np { background: url(../images/none.jpg); }'), /style\.css:2 找不到 \.\.\/images\/none\.jpg/],
  ['CSS 匯入外部字型', css('@import "https://fonts.example.com/a.css";'), /style\.css:1 https:\/\/fonts\.example\.com\/a\.css 是外部資源/],
  ['CSS image-set 的外部圖片', css('p { background: image-set("https://example.com/a.png" 1x, "../images/hero.jpg" 2x); }'), /example\.com\/a\.png 是外部資源/],
  // 標示
  ['沒有【修改】標示', { 'site/index.html': html().replace('【修改】', '') }, /index\.html 找不到任何「【修改】」註解/],
  ['【修改】不在註解裡', { 'site/index.html': html({ body: '<p>【修改】</p>' }).replace('<!-- 【修改】店名 -->', '') }, /找不到任何「【修改】」註解/],
  ['缺 charset', { 'site/index.html': html({ head: '' }) }, /缺少 <meta charset="utf-8">/],
  ['lang 錯誤', { 'site/index.html': html({ lang: 'en' }) }, /<html> 要寫 lang="zh-Hant-TW"/],
  // 授權
  ['圖片沒有登記', { 'site/images/dish-1.jpg': 'x' }, /images\/dish-1\.jpg 沒有登記來源與授權/],
  ['登記的檔案不存在', asset({ files: ['images/hero.jpg', 'images/none.jpg'] }), /assets\[0\]\.files：找不到 images\/none\.jpg/],
  ['重複登記', withData({ assets: [validData.assets[0], validData.assets[0]] }), /images\/hero\.jpg 重複登記/],
  ['素材類型不符', asset({ type: 'font' }), /images\/hero\.jpg 不是字型檔/],
];

for (const [name, overrides, expected] of singleIssueCases) {
  test(`檢查：${name}`, async (t) => {
    const issues = await issuesFor(t, overrides);
    assert.equal(issues.length, 1, `應該只有 1 個問題：\n${issues.join('\n')}`);
    assert.match(issues[0], expected);
  });
}

test('缺少 index.html 或 style.css 會指出檔案', async (t) => {
  const issues = await issuesFor(t, { 'site/index.html': null, 'site/css/style.css': null });
  assert.ok(issues.some((issue) => /site\/index\.html 缺少必備檔案/.test(issue)));
  assert.ok(issues.some((issue) => /site\/css\/style\.css 缺少必備檔案/.test(issue)));
});

test('資料夾名稱不合規會被擋下', async (t) => {
  const issues = await issuesFor(t, {}, 'My_Template');
  assert.equal(issues.length, 1);
  assert.match(issues[0], /templates\/My_Template 資料夾名稱只能用小寫英文、數字和連字號/);
});

test('允許的寫法不會誤報', async (t) => {
  const content = `
    <a href="https://maps.google.com/">地圖</a> <a href="tel:0212345678">電話</a>
    <a href="mailto:a@example.com">信箱</a> <a href="#menu">菜單</a> <a href="index.html#top">回頂端</a>
    <img src="images/hero.jpg?v=2" alt=""> <img src="./images/hero.jpg" alt="">
    <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="">
    <svg><defs><path id="p"/></defs><use href="#p"/></svg>`;
  const issues = await issuesFor(t, {
    'site/index.html': html({
      head: '<meta charset="UTF-8"><link rel="canonical" href="https://example.com/">',
      body: content,
    }),
    ...css('/* url(https://example.com/a.jpg) */ p { mask: url(#m); background: url(data:image/gif;base64,R0lG); }\np { background: image-set(url(../images/hero.jpg) type("image/jpeg") 1x); }'),
  });
  assert.deepEqual(issues, []);
});

test('一次列出所有模板的全部問題', async (t) => {
  const rootDir = await createProject(t, {
    one: template(withData({ name: undefined, summary: undefined })),
    two: template({ 'cover.webp': null }),
    three: template(),
  });
  const { templates, issues } = await checkTemplates(rootDir);
  assert.equal(templates.length, 3);
  assert.equal(issues.length, 3);
});

const svg = (content, prolog = '') => ({
  'site/images/icon.svg': `${prolog}<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">${content}</svg>`,
  ...withData({ assets: [...validData.assets, { ...validData.assets[0], files: ['images/icon.svg'] }] }),
});

const unsafeSvg = [
  ['script', svg('<script>alert(1)</script>')],
  ['大寫與命名空間前綴的 script', svg('<x:SCRIPT xmlns:x="http://www.w3.org/2000/svg">alert(1)</x:SCRIPT>')],
  ['藏在 title／style 裡的 script', svg('<title><style><script>alert(1)</script></style></title>')],
  ['事件屬性', svg('<rect width="1" height="1" onload="alert(1)"/>')],
  ['屬性值含 > 之後的事件屬性', svg('<rect data-a="x>y" onclick="alert(1)"/>')],
  ['foreignObject', svg('<foreignObject><p>x</p></foreignObject>')],
  ['javascript: 連結', svg('<a href="&#106;ava\tscript:alert(1)"><rect/></a>')],
  ['DOCTYPE 實體', svg('<g>&x;</g>', '<!DOCTYPE svg [<!ENTITY x "<script/>">]>')],
  ['XSLT 樣式表', svg('<rect/>', '<?xml-stylesheet type="text/xsl" href="a.txt"?>')],
  ['UTF-16 編碼', { ...svg(''), 'site/images/icon.svg': Buffer.from('<svg><script/></svg>', 'utf16le') }],
  ['meta refresh', body('<meta http-equiv="Refresh" content="0; url=https://evil.example">')],
];

for (const [name, overrides] of unsafeSvg) {
  test(`擋下可執行或跳轉的內容：${name}`, async (t) => {
    assert.ok((await issuesFor(t, overrides)).length > 0);
  });
}

test('一般的 SVG 圖示沒有問題', async (t) => {
  const icon = svg(
    '<!-- <script> 只是註解 --><style><![CDATA[rect{fill:red}]]></style><defs><g id="a"><rect x="0" y="0" width="1" height="1"/></g></defs><use href="#a"/><text font-family="serif">on = 1</text>',
    '<?xml version="1.0" encoding="UTF-8"?>\n',
  );
  assert.deepEqual(await issuesFor(t, icon), []);
});
