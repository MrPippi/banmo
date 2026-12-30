import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { checkAssets, checkFileName } from './check-files.mjs';
import { checkHtml } from './check-html.mjs';
import { checkSvg } from './check-svg.mjs';
import { COVER_FILE, COVER_MAX_BYTES, DATA_FILE, REQUIRED_SITE_FILES, SITE_DIR } from './constants.mjs';
import { checkReference, findCssReferences } from './references.mjs';
import { assetsSchema, describeSchemaIssue, templateSchema } from './schema.mjs';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** 不存在時回傳 fallback，其他錯誤照常拋出。 */
async function ifExists(promise, fallback) {
  try {
    return await promise;
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function listFiles(dir) {
  const entries = await ifExists(readdir(dir, { recursive: true, withFileTypes: true }), []);
  return entries
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
}

function parseData(source) {
  if (source === null) return { problems: ['缺少必備檔案'] };
  let raw;
  try {
    raw = JSON.parse(source);
  } catch (error) {
    return { problems: [`JSON 格式錯誤：${error.message}`] };
  }
  const result = templateSchema.safeParse(raw);
  return {
    data: result.data,
    // 其他欄位有錯時，仍然檢查素材登記，才能一次列出所有問題
    assets: assetsSchema.safeParse(raw?.assets).data,
    problems: result.success ? [] : result.error.issues.map((issue) => describeSchemaIssue(issue, raw)),
  };
}

async function checkCover(file) {
  const info = await ifExists(stat(file), null);
  if (!info) return ['缺少必備檔案'];
  return info.size > COVER_MAX_BYTES ? [`超過 ${COVER_MAX_BYTES / 1024} KB，請壓縮圖片`] : [];
}

async function checkContent(siteDir, file, siteFiles) {
  const context = { fromFile: file, siteFiles };
  if (file.endsWith('.html')) return checkHtml(await readFile(path.join(siteDir, file), 'utf8'), context);
  if (file.toLowerCase().endsWith('.svg')) return checkSvg(await readFile(path.join(siteDir, file), 'utf8'));
  if (!file.endsWith('.css')) return [];
  return findCssReferences(await readFile(path.join(siteDir, file), 'utf8')).flatMap(({ value, line }) => {
    const message = checkReference(value, { ...context, kind: 'resource' });
    return message ? [{ line, message }] : [];
  });
}

async function checkTemplate(templatesDir, slug) {
  const dir = path.join(templatesDir, slug);
  const siteDir = path.join(dir, SITE_DIR);
  const at = (file, problems) =>
    problems.map((problem) => ({
      file: ['templates', slug, file].filter(Boolean).join('/'),
      ...(typeof problem === 'string' ? { message: problem } : problem),
    }));

  const siteFiles = await listFiles(siteDir);
  const { data, assets, problems } = parseData(await ifExists(readFile(path.join(dir, DATA_FILE), 'utf8'), null));
  const { dataProblems, unregistered } = assets ? checkAssets(assets, siteFiles) : { dataProblems: [], unregistered: [] };
  const contentIssues = await Promise.all(
    siteFiles.map(async (file) => at(`${SITE_DIR}/${file}`, await checkContent(siteDir, file, siteFiles))),
  );

  const issues = [
    ...at('', SLUG.test(slug) ? [] : ['資料夾名稱只能用小寫英文、數字和連字號']),
    ...at(DATA_FILE, [...problems, ...dataProblems]),
    ...at(COVER_FILE, await checkCover(path.join(dir, COVER_FILE))),
    ...REQUIRED_SITE_FILES.filter((file) => !siteFiles.includes(file)).flatMap((file) =>
      at(`${SITE_DIR}/${file}`, ['缺少必備檔案']),
    ),
    ...siteFiles.flatMap((file) => at(`${SITE_DIR}/${file}`, [checkFileName(file)].filter(Boolean))),
    ...unregistered.flatMap((file) =>
      at(`${SITE_DIR}/${file}`, [`沒有登記來源與授權，請加到 ${DATA_FILE} 的 assets`]),
    ),
    ...contentIssues.flat(),
  ];
  return { template: { slug, dir, data, siteFiles }, issues };
}

/** 檢查 templates/ 底下所有模板，一次回傳全部問題。 */
export async function checkTemplates(rootDir) {
  const templatesDir = path.join(rootDir, 'templates');
  const entries = await ifExists(readdir(templatesDir, { withFileTypes: true }), []);
  const slugs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const results = await Promise.all(slugs.map((slug) => checkTemplate(templatesDir, slug)));
  return {
    templates: results.map(({ template }) => template),
    issues: results.flatMap(({ issues }) => issues),
  };
}
